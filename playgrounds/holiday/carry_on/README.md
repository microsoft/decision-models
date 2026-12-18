# Carry-on Only

Describe a trip, and MD1 looks at every photo in the closet. Only the image is
sent: garment names never reach the model. Upload your own photos too.

- **MD1** ([questions.py](questions.py), [routes.py](routes.py)): one multimodal
  call per photo with three questions: *packable* (Noul), *usefulness for this
  trip* (Score 0–4), and *what kind of item* (Choice).
- **Code** ([policy.ts](policy.ts)): fills a 20-unit bag with the most useful
  items, caps duplicates by trip length, always packs a basic top and bottom, and
  lets one bulky coat, pair of shoes, and hat be worn on the plane.
- **UI** ([carry-on.tsx](carry-on.tsx)): a wardrobe with garments on hangers and a
  suitcase. Presets are in [catalog.json](catalog.json); photos are in
  [`apps/web/public/holiday/closet`](../../../apps/web/public/holiday/closet/).

Requires an image-capable MD1 deployment.
Tests: [policy.test.ts](policy.test.ts), [test_routes.py](test_routes.py).
