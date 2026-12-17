# Leftover Remix

What's in the fridge × what you could cook. Add or remove fridge items and dish
ideas, set how much time and energy you have, and click **Ask MD1**.

- **MD1** ([questions.py](questions.py), [routes.py](routes.py)): one call per
  fridge item with one Noul question per dish: *could a home cook use this item in
  this dish, directly or as a sensible substitute?*
- **Code** ([policy.ts](policy.ts)): searches every subset of dishes that fits the
  time, effort, and dish-count limits; a bipartite match gives each dish distinct
  ingredients so no item is used twice; the plan that uses the most food, weighted
  by how soon it expires, wins.
- **UI** ([leftover-remix.tsx](leftover-remix.tsx)): the fridge, dish cards, and an
  optional matrix of every MD1 pairing. Presets are in [catalog.json](catalog.json).

Tests: [policy.test.ts](policy.test.ts), [test_routes.py](test_routes.py).
