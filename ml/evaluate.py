"""Evaluation script reporting per-class AUROC and F1 scores on a test chest X-ray CSV."""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import torch
from torch.utils.data import DataLoader

from train import LABELS, ChestXRayCSVDataset, build_model, compute_metrics


def evaluate(args: argparse.Namespace) -> None:
    """Evaluate saved DenseNet121 checkpoint against a test manifest CSV."""
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ds = ChestXRayCSVDataset(Path(args.test_csv), Path(args.image_root), augment=False)
    loader = DataLoader(ds, batch_size=args.batch_size, shuffle=False, num_workers=0)

    model = build_model(pretrained=False)
    if args.weights:
        state = torch.load(args.weights, map_location="cpu", weights_only=True)
        model.load_state_dict(state)
    model.to(device)
    model.eval()

    all_targets, all_probs = [], []
    with torch.no_grad():
        for images, targets in loader:
            logits = model(images.to(device))
            all_probs.append(torch.sigmoid(logits).cpu().numpy())
            all_targets.append(targets.numpy())

    metrics = compute_metrics(np.vstack(all_targets), np.vstack(all_probs), threshold=args.threshold)
    print(f"\nEvaluation Summary ({len(ds)} studies):")
    print(f"{'Pathology':<20} {'AUROC':>10} {'F1':>10}")
    print("-" * 42)
    for label in LABELS:
        row = metrics["per_class"][label]
        auc_str = f"{row['auroc']:.4f}" if row["auroc"] is not None else "N/A"
        print(f"{label:<20} {auc_str:>10} {row['f1']:>10.4f}")
    print("-" * 42)
    print(f"Macro AUROC: {metrics['macro_auroc']} | Macro F1: {metrics['macro_f1']}")

    if args.output_json:
        Path(args.output_json).write_text(json.dumps(metrics, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Evaluate MedVision AI DenseNet121 model")
    parser.add_argument("--test-csv", required=True)
    parser.add_argument("--image-root", default=".")
    parser.add_argument("--weights", default="")
    parser.add_argument("--threshold", type=float, default=0.5)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--output-json", default="")
    evaluate(parser.parse_args())
