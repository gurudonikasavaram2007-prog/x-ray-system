"""Standalone Grad-CAM CLI utility for chest X-ray explainability visualization."""

import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.ml.gradcam import GradCAMGenerator  # noqa: E402
from app.ml.labels import summarize_primary_finding  # noqa: E402
from app.ml.model import ChestXRayClassifier  # noqa: E402
from app.ml.preprocess import preprocess_xray  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate Grad-CAM overlay for a chest X-ray")
    parser.add_argument("--image", required=True, help="Path to DICOM/PNG/JPG chest X-ray")
    parser.add_argument("--label", default="", help="Target pathology label (optional)")
    parser.add_argument("--output", default="gradcam_overlay.png", help="Output PNG path")
    parser.add_argument("--backend", default="auto", choices=["auto", "torchxrayvision", "fallback"])
    parser.add_argument("--weights", default="", help="Optional fine-tuned weights path")
    args = parser.parse_args()

    img_path = Path(args.image)
    pre = preprocess_xray(img_path.read_bytes(), filename=img_path.name)
    classifier = ChestXRayClassifier(backend=args.backend, weights_path=args.weights)
    predictions = classifier.predict(pre.clahe_gray_224)
    primary, conf = summarize_primary_finding(predictions)

    target_label = args.label or primary
    overlay = GradCAMGenerator(classifier).render_overlay_png(pre.clahe_gray_224, label=target_label)
    Path(args.output).write_bytes(overlay)
    print(f"Primary finding: {primary} ({conf:.2%}) | Saved Grad-CAM ({target_label}) to {args.output}")


if __name__ == "__main__":
    main()
