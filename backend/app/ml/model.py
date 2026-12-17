"""DenseNet121 chest X-ray multi-label classifier with pretrained & offline fallback support."""

from functools import lru_cache
from pathlib import Path
from typing import Dict, Tuple

import numpy as np
import torch
import torch.nn as nn
from torchvision import models

from app.core.config import PATHOLOGY_LABELS, get_settings
from app.core.logging import logger
from app.ml.labels import ABNORMALITY_LABELS, map_xrv_probabilities
from app.ml.preprocess import to_torchvision_tensor, to_xrv_tensor


def _disable_inplace_relu(module: nn.Module) -> None:
    """Disable inplace ReLU flags so Grad-CAM backward hooks never fail on DenseNet."""
    for child in module.modules():
        if isinstance(child, nn.ReLU):
            child.inplace = False


def build_densenet121_classifier(num_classes: int = len(PATHOLOGY_LABELS), pretrained: bool = False) -> nn.Module:
    """Construct a torchvision DenseNet121 with a multi-label classification head."""
    weights = models.DenseNet121_Weights.DEFAULT if pretrained else None
    net = models.densenet121(weights=weights)
    in_features = net.classifier.in_features
    net.classifier = nn.Linear(in_features, num_classes)
    _disable_inplace_relu(net)
    return net


class ChestXRayClassifier:
    """Unified inference wrapper supporting torchxrayvision, fine-tuned DenseNet121, and offline fallback."""

    def __init__(self, backend: str = "auto", weights_path: str = "") -> None:
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.backend_name = "densenet121-offline-fallback"
        self.input_mode = "torchvision"  # "xrv" or "torchvision"
        self.xrv_pathologies: list[str] = []
        self.model = self._load_model(backend=backend, weights_path=weights_path)
        self.model.to(self.device)
        self.model.eval()

    def _load_model(self, backend: str, weights_path: str) -> nn.Module:
        # 1. Explicit fine-tuned checkpoint takes precedence when present
        if weights_path:
            ckpt_path = Path(weights_path)
            if ckpt_path.is_file():
                net = build_densenet121_classifier(num_classes=len(PATHOLOGY_LABELS), pretrained=False)
                state = torch.load(ckpt_path, map_location="cpu", weights_only=True)
                if isinstance(state, dict) and "state_dict" in state:
                    state = state["state_dict"]
                net.load_state_dict(state)
                self.backend_name = f"densenet121-finetuned:{ckpt_path.name}"
                self.input_mode = "torchvision"
                logger.info("Loaded fine-tuned DenseNet121 checkpoint: %s", ckpt_path.name)
                return net

        # 2. Try torchxrayvision pretrained CXR weights when requested or auto
        if backend in {"auto", "torchxrayvision"}:
            try:
                import torchxrayvision as xrv  # type: ignore

                net = xrv.models.DenseNet(weights="densenet121-res224-all")
                _disable_inplace_relu(net)
                self.xrv_pathologies = list(net.pathologies)
                self.backend_name = "torchxrayvision:densenet121-res224-all"
                self.input_mode = "xrv"
                logger.info("Loaded torchxrayvision DenseNet121 pretrained chest X-ray weights")
                return net
            except Exception as exc:
                logger.warning("torchxrayvision unavailable (%s); using DenseNet121 fallback", exc)
                if backend == "torchxrayvision":
                    raise RuntimeError(f"Requested torchxrayvision backend failed: {exc}") from exc

        # 3. Offline deterministic DenseNet121 architecture fallback (no network download)
        torch.manual_seed(42)
        net = build_densenet121_classifier(num_classes=len(PATHOLOGY_LABELS), pretrained=False)
        self.backend_name = "densenet121-offline-fallback"
        self.input_mode = "torchvision"
        return net

    @property
    def target_conv_layer(self) -> nn.Module:
        """Return the last convolutional block for Grad-CAM."""
        return self.model.features.denseblock4

    def prepare_tensor(self, clahe_gray_224: np.ndarray) -> torch.Tensor:
        """Prepare model-specific tensor on target device."""
        if self.input_mode == "xrv":
            return to_xrv_tensor(clahe_gray_224).to(self.device)
        return to_torchvision_tensor(clahe_gray_224).to(self.device)

    def forward_logits_or_probs(self, tensor: torch.Tensor) -> Tuple[torch.Tensor, bool]:
        """Run forward pass and return (output_tensor, is_already_probability)."""
        out = self.model(tensor)
        if self.input_mode == "xrv":
            # torchxrayvision outputs calibrated probabilities in [0, 1]
            return out, True
        return out, False

    def predict(self, clahe_gray_224: np.ndarray) -> Dict[str, float]:
        """Predict probabilities for all 9 canonical pathologies."""
        tensor = self.prepare_tensor(clahe_gray_224)
        with torch.no_grad():
            out, is_prob = self.forward_logits_or_probs(tensor)
            values = out.squeeze(0).detach().cpu().numpy()

        if self.input_mode == "xrv":
            raw_map = {
                name: float(np.clip(values[idx], 0.0, 1.0))
                for idx, name in enumerate(self.xrv_pathologies)
                if idx < len(values)
            }
            return map_xrv_probabilities(raw_map)

        probs = 1.0 / (1.0 + np.exp(-values))
        scores = {
            label: round(float(np.clip(probs[idx], 0.0, 1.0)), 4)
            for idx, label in enumerate(PATHOLOGY_LABELS)
        }
        max_abn = max((scores[lbl] for lbl in ABNORMALITY_LABELS), default=0.0)
        scores["No Finding"] = round(max(0.0, min(1.0, 1.0 - max_abn)), 4)
        return scores

    def target_score_for_gradcam(self, out: torch.Tensor, label: str) -> torch.Tensor:
        """Extract scalar differentiable target tensor for a canonical pathology label."""
        if self.input_mode == "xrv":
            if label == "No Finding":
                # Minimize abnormality activations -> negate max abnormality score
                abn_indices = [
                    i for i, p in enumerate(self.xrv_pathologies) if p in {"Pneumonia", "Cardiomegaly", "Effusion", "Atelectasis", "Edema", "Consolidation", "Pneumothorax", "Nodule", "Mass"}
                ]
                if abn_indices:
                    return -out[0, abn_indices].max()
                return -out[0].max()

            from app.ml.labels import XRV_TO_CANONICAL

            sources = XRV_TO_CANONICAL.get(label, [label])
            matched = [self.xrv_pathologies.index(s) for s in sources if s in self.xrv_pathologies]
            if matched:
                return out[0, matched].max()
            return out[0, 0]

        idx = PATHOLOGY_LABELS.index(label) if label in PATHOLOGY_LABELS else 0
        return out[0, idx]


@lru_cache
def get_classifier() -> ChestXRayClassifier:
    """Return cached singleton ChestXRayClassifier configured from environment."""
    settings = get_settings()
    return ChestXRayClassifier(
        backend=settings.model_backend,
        weights_path=settings.model_weights_path,
    )
