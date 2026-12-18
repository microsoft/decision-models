# Cozy Night Picker

Everyone says what they like; MD1 scores every activity for every person, and code
finds the one nobody hates. This is the **alignment** example: when someone ♥s or
✕s a few activities, their picks are added to their question and MD1 re-scores the
rest, so you can watch individual scores shift.

- **MD1** ([questions.py](questions.py), [routes.py](routes.py)): one call per
  activity with one Score question (0–4) per participant, including their picks.
- **Code** ([policy.ts](policy.ts)): filters by time and group size, then ranks by
  fairness (0.6 × the least-happy person + 0.4 × the average), flags who would
  rather not, and shows each person's own top pick.
- **UI** ([cozy-night.tsx](cozy-night.tsx)): people, a time slider, and activity
  tiles with every person's score. Presets are in [catalog.json](catalog.json).

Tests: [policy.test.ts](policy.test.ts), [cozy-night.test.tsx](cozy-night.test.tsx),
[test_routes.py](test_routes.py).
