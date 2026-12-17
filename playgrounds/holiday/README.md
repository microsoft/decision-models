# Holiday Playground

Four small, seasonal demos of **Microsoft-Decision-1**. Open `/demos/holiday`
after starting the repository with `make dev`.

Every demo follows the same pattern: MD1 answers many small, typed questions
(one request per item, so answers stream in), and ordinary application code turns
the answers into a plan. Sliders and toggles re-plan instantly without new model
calls. Nothing is pre-recorded; each answer comes from an **Ask MD1** click, and
the bottom bar shows the question, a live counter, and the measured latency.

| Demo | Folder | MD1 decides | Code decides |
| --- | --- | --- | --- |
| Leftover Remix | [leftover_remix/](leftover_remix/) | Can this fridge item go in that dish? (Noul) | The best set of dishes for your time and effort |
| Carry-on Only | [carry_on/](carry_on/) | From the photo alone: packable? useful for this trip? what kind of item? | What fits in one carry-on |
| Cozy Night Picker | [cozy_night/](cozy_night/) | How much would each person enjoy each activity? (Score) | The activity nobody hates |
| Potluck Visualizer | [potluck/](potluck/) | Which course is each dish? Is it vegetarian? | What the table still needs |

## Source

Each demo folder is self-contained: its MD1 questions and route (`questions.py`,
`routes.py`), its planner (`policy.ts`), its UI, preset data (`catalog.json`), and
tests. Shared pieces live here:

- [frontend/](frontend/): hub (`page.tsx`), demo page (`demo-page.tsx`), navbar,
  Ask MD1 bar, answer cache (`client.ts`), transitions, and `holiday.css`.
- [backend/router.py](backend/router.py): mounts each demo's route under
  `/api/holiday`; [backend/common.py](backend/common.py) runs bounded,
  concurrent System One calls and validates answers.
- Closet photos are generated product shots in
  [`apps/web/public/holiday/closet`](../../apps/web/public/holiday/closet/).

Carry-on Only needs an image-capable MD1 deployment; the other three are text-only.
Add `?share=1` to any page for a chrome-free layout suited to screen recording.

Run just this playground's tests:

```bash
uv run pytest playgrounds/holiday
cd apps/web && npm test -- ../../playgrounds/holiday
```
