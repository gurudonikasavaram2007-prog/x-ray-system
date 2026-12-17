"""Training script for DenseNet121 multi-label chest X-ray classification (NIH/CheXpert/MIMIC-CXR CSV)."""

import argparse
import csv
import json
from pathlib import Path
from typing import Dict, List

import cv2
import numpy as np
import torch
import torch.nn as nn
from sklearn.metrics import f1_score, roc_auc_score
from torch.utils.data import DataLoader, Dataset
from torchvision import models

LABELS: List[str] = [
    "Pneumonia",
    "Cardiomegaly",
    "Pleural Effusion",
    "Atelectasis",
    "Edema",
    "Consolidation",
    "Pneumothorax",
    "Nodule/Mass",
    "No Finding",
]


class ChestXRayCSVDataset(Dataset):
    """Multi-label dataset reading image paths and 9 binary labels from a CSV manifest."""

    def __init__(self, csv_path: Path, image_root: Path, augment: bool = False) -> None:
        self.rows: List[Dict[str, str]] = []
        with csv_path.open("r", encoding="utf-8") as handle:
            reader = csv.DictReader(handle)
            for row in reader:
                self.rows.append(row)
        self.image_root = image_root
        self.augment = augment
        self.clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, idx: int):
        row = self.rows[idx]
        img_path = self.image_root / row["image_path"]
        img = cv2.imread(str(img_path), cv2.IMREAD_GRAYSCALE)
        if img is None:
            raise FileNotFoundError(f"Could not read training image: {img_path}")

        img = cv2.resize(img, (224, 224), interpolation=cv2.INTER_AREA)
        img = self.clahe.apply(img)

        if self.augment and np.random.rand() < 0.5:
            img = np.fliplr(img).copy()

        arr = img.astype(np.float32) / 255.0
        rgb = np.stack([arr, arr, arr], axis=0)
        mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)[:, None, None]
        std = np.array([0.229, 0.224, 0.225], dtype=np.float32)[:, None, None]
        tensor = torch.from_numpy((rgb - mean) / std)

        target = torch.tensor(
            [float(row.get(lbl, 0.0) or 0.0) for lbl in LABELS],
            dtype=torch.float32,
        )
        return tensor, target


def build_model(pretrained: bool = True) -> nn.Module:
    """Build DenseNet121 with a 9-class multi-label classification head."""
    weights = models.DenseNet121_Weights.DEFAULT if pretrained else None
    net = models.densenet121(weights=weights)
    net.classifier = nn.Linear(net.classifier.in_features, len(LABELS))
    return net


def compute_metrics(y_true: np.ndarray, y_prob: np.ndarray, threshold: float = 0.5) -> Dict[str, dict]:
    """Compute per-class AUROC and F1 scores plus macro averages."""
    per_class = {}
    aurocs = []
    f1s = []
    for i, label in enumerate(LABELS):
        yt = y_true[:, i]
        yp = y_prob[:, i]
        pred = (yp >= threshold).astype(int)
        f1 = float(f1_score(yt, pred, zero_division=0))
        f1s.append(f1)
        if len(np.unique(yt)) > 1:
            auc = float(roc_auc_score(yt, yp))
            aurocs.append(auc)
        else:
            auc = None
        per_class[label] = {"auroc": round(auc, 4) if auc is not None else None, "f1": round(f1, 4)}

    return {
        "per_class": per_class,
        "macro_auroc": round(float(np.mean(aurocs)), 4) if aurocs else None,
        "macro_f1": round(float(np.mean(f1s)), 4),
    }


def train(args: argparse.Namespace) -> None:
    """Run DenseNet121 multi-label training and save best checkpoint + metrics."""
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    train_ds = ChestXRayCSVDataset(Path(args.train_csv), Path(args.image_root), augment=True)
    val_ds = ChestXRayCSVDataset(Path(args.val_csv), Path(args.image_root), augment=False)

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, num_workers=0)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False, num_workers=0)

    model = build_model(pretrained=not args.no_pretrained).to(device)
    criterion = nn.BCEWithLogitsLoss()
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(1, args.epochs))

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    best_score = -1.0

    for epoch in range(1, args.epochs + 1):
        model.train()
        running_loss = 0.0
        for images, targets in train_loader:
            images, targets = images.to(device), targets.to(device)
            optimizer.zero_grad()
            logits = model(images)
            loss = criterion(logits, targets)
            loss.backward()
            optimizer.step()
            running_loss += float(loss.item()) * images.size(0)
        scheduler.step()

        model.eval()
        all_targets, all_probs = [], []
        with torch.no_grad():
            for images, targets in val_loader:
                logits = model(images.to(device))
                probs = torch.sigmoid(logits).cpu().numpy()
                all_probs.append(probs)
                all_targets.append(targets.numpy())

        y_true = np.vstack(all_targets)
        y_prob = np.vstack(all_probs)
        metrics = compute_metrics(y_true, y_prob)
        score = metrics["macro_auroc"] if metrics["macro_auroc"] is not None else metrics["macro_f1"]
        print(
            f"Epoch {epoch}/{args.epochs} | loss={running_loss / max(1, len(train_ds)):.4f} "
            f"| macro_auroc={metrics['macro_auroc']} | macro_f1={metrics['macro_f1']}"
        )

        if score >= best_score:
            best_score = score
            torch.save(model.state_dict(), out_dir / "densenet121_medvision.pt")
            (out_dir / "val_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train DenseNet121 multi-label CXR classifier")
    parser.add_argument("--train-csv", required=True, help="Path to training manifest CSV")
    parser.add_argument("--val-csv", required=True, help="Path to validation manifest CSV")
    parser.add_argument("--image-root", default=".", help="Root directory for CSV image_path values")
    parser.add_argument("--output-dir", default="./checkpoints", help="Directory for model weights & metrics")
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=1e-4)
    parser.add_argument("--no-pretrained", action="store_true")
    train(parser.parse_args())
