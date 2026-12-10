# Multimodal

Open `/demos/image-classifier` after the [local setup](../../README.md#local-playgrounds).
Your Foundry deployment must support **image input** on System One; configuring
a text-only deployment is insufficient. Upload PNG, JPEG, or WebP images, or use:

- Fashion-MNIST garment classification (MIT; attribution and license included
  with the [mini corpus](../../apps/web/public/datasets/fashion-mnist)).
- Slide quality: six [original synthetic slides](../../apps/web/public/datasets/powerpoint-slides/README.md),
  each with three authored layout variants. The hosted user-provided slide deck
  is deliberately not redistributed; fixture pixels differ, not the editor UI.
- Food Profiler: qualitative food and diet evidence, with explicit uncertainty.
  The six Nutrition5k examples are CC BY 4.0, attributed to Thames et al.,
  *Nutrition5k*, CVPR 2021, Google Research.
  [Upstream](https://github.com/google-research-datasets/Nutrition5k),
  [license](https://creativecommons.org/licenses/by/4.0/),
  [sample provenance and hashes](../../apps/api/src/decision_playgrounds/playgrounds/macro_predictor/data/benchmarks.json).
  Cropped sample PNGs and generated thumbnails are derived from that dataset.
  This is not medical advice, allergy certification, or measured nutrition.
- Bounding boxes: the editor and original fictional illustrations are included,
  but live localization requires an unavailable private preview API. Calls
  return `501 preview_unavailable`; there is no fabricated result or private
  endpoint configuration.

[UI](../../apps/web/src/components/image-classifier),
[classification API](../../apps/api/src/decision_playgrounds/playgrounds/image_classifier),
[Food Profiler](../../apps/api/src/decision_playgrounds/playgrounds/macro_predictor).
Images are bounded and decoded server-side before attaching Foundry assets.
See [contributing](../../CONTRIBUTING.md) and
[Hillclimb MD1](../../.github/skills/hillclimb-md1/SKILL.md).
