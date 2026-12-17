"""Grad-CAM explainability generator for DenseNet121 chest X-ray predictions."""

from typing import Optional

import cv2
import numpy as np
import torch
import torch.nn.functional as F

from app.ml.model import ChestXRayClassifier


class GradCAMGenerator:
    """Computes Grad-CAM spatial attention overlays for a target pathology class."""

    def __init__(self, classifier: ChestXRayClassifier) -> None:
        self.classifier = classifier

    def generate_heatmap_array(self, clahe_gray_224: np.ndarray, label: str) -> np.ndarray:
        """Compute normalized [0, 1] Grad-CAM spatial heatmap of shape (224, 224)."""
        activations: Optional[torch.Tensor] = None
        gradients: Optional[torch.Tensor] = None

        def forward_hook(_module, _inp, output):
            nonlocal activations
            activations = output

        def backward_hook(_module, _grad_in, grad_out):
            nonlocal gradients
            gradients = grad_out[0]

        target_layer = self.classifier.target_conv_layer
        h_fwd = target_layer.register_forward_hook(forward_hook)
        h_bwd = target_layer.register_full_backward_hook(backward_hook)

        try:
            self.classifier.model.zero_grad(set_to_none=True)
            tensor = self.classifier.prepare_tensor(clahe_gray_224)
            tensor.requires_grad_(True)

            out, _ = self.classifier.forward_logits_or_probs(tensor)
            target = self.classifier.target_score_for_gradcam(out, label)
            target.backward()

            if activations is None or gradients is None:
                return np.zeros((224, 224), dtype=np.float32)

            weights = gradients.mean(dim=(2, 3), keepdim=True)
            cam = (weights * activations).sum(dim=1, keepdim=True)
            cam = F.relu(cam)
            cam = F.interpolate(cam, size=(224, 224), mode="bilinear", align_corners=False)
            cam_np = cam.squeeze().detach().cpu().numpy().astype(np.float32)

            max_val = float(np.max(cam_np))
            min_val = float(np.min(cam_np))
            if max_val - min_val > 1e-8:
                cam_np = (cam_np - min_val) / (max_val - min_val)
            else:
                cam_np = np.zeros((224, 224), dtype=np.float32)
            return cam_np
        finally:
            h_fwd.remove()
            h_bwd.remove()
            self.classifier.model.zero_grad(set_to_none=True)

    def render_overlay_png(
        self,
        clahe_gray_224: np.ndarray,
        label: str,
        alpha: float = 0.45,
    ) -> bytes:
        """Render a colorized Grad-CAM overlay blended onto the CLAHE chest X-ray as PNG bytes."""
        cam = self.generate_heatmap_array(clahe_gray_224, label)
        cam_uint8 = np.clip(cam * 255.0, 0, 255).astype(np.uint8)
        heatmap_bgr = cv2.applyColorMap(cam_uint8, cv2.COLORMAP_JET)
        base_bgr = cv2.cvtColor(clahe_gray_224, cv2.COLOR_GRAY2BGR)
        blended = cv2.addWeighted(base_bgr, 1.0 - alpha, heatmap_bgr, alpha, 0.0)

        success, buf = cv2.imencode(".png", blended)
        if not success:
            raise RuntimeError("Failed to encode Grad-CAM overlay PNG")
        return buf.tobytes()
