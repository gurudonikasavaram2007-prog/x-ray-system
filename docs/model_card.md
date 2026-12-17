# Model Card — MedVision AI DenseNet121 Chest X-Ray Classifier

## Model Details
- **Architecture**: DenseNet121 (121-layer Densely Connected Convolutional Network)
- **Task**: Multi-label thoracic pathology classification (9 target classes)
- **Target Classes**:
  1. Pneumonia
  2. Cardiomegaly
  3. Pleural Effusion
  4. Atelectasis
  5. Edema
  6. Consolidation
  7. Pneumothorax
  8. Nodule/Mass
  9. No Finding
- **Input Specification**: `224×224` grayscale radiograph preprocessed with CLAHE (`clipLimit=2.0`, `tileGridSize=(8,8)`).
- **Pretrained Inference Fallback**: `torchxrayvision` (`densenet121-res224-all`, trained across NIH ChestX-ray14, CheXpert, MIMIC-CXR, PadChest) mapped to the 9 canonical labels, with offline architectural fallback when running without downloaded weights.
- **Fine-Tuning Pipeline**: `ml/train.py` supports fine-tuning `torchvision.models.densenet121` on CSV manifests (`BCEWithLogitsLoss`, `AdamW`, `CosineAnnealingLR`).

## Explainability
- **Method**: Grad-CAM over `features.denseblock4`.
- **Output**: Normalized `[0, 1]` spatial attention map rendered with `COLORMAP_JET` blended onto the CLAHE-enhanced radiograph.

## Intended Use & Limitations
- **Intended Use**: Decision support for qualified radiologists and clinicians reviewing adult frontal (PA/AP) chest radiographs.
- **Clinical Disclaimer**: *AI-assisted decision support only. Not a substitute for professional medical judgment.*
- **Limitations**:
  - Performance depends on image quality, projection (PA vs. AP/portable), and population distribution shifts.
  - Grad-CAM highlights salient spatial regions associated with model logits, which should not be interpreted as pixel-accurate segmentation.
  - When running in offline fallback mode (`densenet121-offline-fallback`) without pretrained or fine-tuned weights, predictions are uncalibrated architectural outputs for integration/testing only.
