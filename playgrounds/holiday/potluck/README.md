# Potluck Visualizer

Six desserts, zero mains? Guests describe what they're bringing in their own
words; MD1 classifies each dish and the dashboard makes the gaps obvious. The
simplest example of a **classifier**.

- **MD1** ([questions.py](questions.py), [routes.py](routes.py)): one call per
  dish with a Choice question (main, side, salad/veg, dessert, drink, snack) and a
  Noul question (vegetarian?).
- **Code** ([policy.ts](policy.ts)): compares course counts with targets scaled
  to the headcount, flags what's missing and what overflows, and scores balance.
- **UI** ([potluck.tsx](potluck.tsx)): the guest list and the spread. Presets are in
  [catalog.json](catalog.json).

Tests: [policy.test.ts](policy.test.ts), [potluck.test.tsx](potluck.test.tsx),
[test_routes.py](test_routes.py).
