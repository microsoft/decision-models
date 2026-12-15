---
name: tdd-md1
description: >
  Turn an app plan, spec, or requirements text (any free-form blob, such as the
  plan a coding agent writes before building) into an executable test suite in
  which every behavior is checked by the cheapest reliable checker: code first,
  Microsoft-Decision-1 (MD1) for visual, subjective, or unstructured judgments,
  and a large LLM only when unavoidable. Use when starting test-driven development
  of a web app, game, dashboard, or any UI whose plan includes look, feel,
  clarity, tone, imagery, charts, or free-text data that code assertions cannot
  decide. Includes a TypeScript kit for MD1 checks over Playwright
  screenshots, calibration against positive and negative fixtures, and
  MD1-driven journeys.
---

# TDD with MD1

Test-driven development lets a coding agent iterate quickly because a failing
test says exactly what is wrong. That only works for requirements a test can
check. Code decides "the score increments" but not "the score is readable over
the scene", "the chart makes the trend obvious", or "this merchant string is a
grocery purchase". Those requirements are usually left untested, or checked by a
large model that is slow, costly, and inconsistent between runs.

MD1 answers typed questions (yes/no, choice, score) over text, JSON state, and
up to eight images in under a second, deterministically. A calibrated MD1 check
behaves like an assertion: same screen, same answer. Use it for the judgments
code cannot make, so everything the plan promises gets a fast, repeatable
red/green signal.

**Input:** a plan or spec as written: prose, bullets, half-structured notes. Do
not ask for numbered requirements, and do not force the plan into one test per
sentence. **Output:** a test suite that, taken as a whole, checks the plan. When
the suite is green, a reviewer reading the plan should find nothing it promised
that is obviously missing or broken.

Rules that apply everywhere in this skill:

- **Code owns everything it can compute.** MD1 owns interpretation only.
- **An MD1 check is not trusted until it is calibrated** on fixtures that conform
  and fixtures that violate the requirement.
- **Tests are frozen before implementation.** Never weaken a question, threshold,
  or fixture to get green.

## 0. Setup

Copy `kit/` from this skill into the project as `tests/md1/kit/` (do not
rewrite it). It needs Node 20+ and `@playwright/test` for capture helpers.

Environment (keep credentials out of the repo):

```text
MD1_ENDPOINT=https://<resource>.services.ai.azure.com/providers/microsoft/v1/systemone
MD1_DEPLOYMENT=<deployment name>
MD1_API_KEY=<key>            # optional; otherwise `az login` is used for an Entra token
```

Check the live contract before writing questions:
[Deploy and use Microsoft-Decision-1](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision).
Live calls send evidence to your Foundry resource and may incur charges. Obtain
approval before smoke tests, calibration, or journeys that call the model.
After approval, smoke-test once with a trivial `ask()` and record the returned
model name. Never include credentials or private data in evidence or logs.

When using this repository's local configuration, set `MD1_DEPLOYMENT` to your
`FOUNDRY_DEPLOYMENT`. `MD1_ENDPOINT` is the full System One URL: append
`/systemone` if `FOUNDRY_ENDPOINT` ends in `/providers/microsoft`. The kit runs
in Node, not the browser; it does not automatically load the site's `.env.local`.
Keep credentials server-side and add `.md1/` to your project's ignore file.

See the [Software Factory source](https://github.com/microsoft/decision-models/tree/main/playgrounds/software_factory)
for published example builds and their recorded test evidence. The showcase
runs offline; the experiment runner used to produce those builds is not needed.

The kit writes to `.md1/` (gitignore it): `cache/` (content-addressed answers),
`calls.jsonl` (every call with latency, cache hit, model), `results.jsonl`
(every check outcome), `journeys/`. Calibration reports go to
`tests/md1/calibration/` and **are committed**.

## 1. Read the plan as a reviewer

Read the whole plan, then write down (in your head or a scratch file, not a
deliverable) what a reviewer would try, look at, and point to when deciding
whether the finished app delivers it:

- **Behaviors and rules:** what happens when the user does X, and what the
  system must never do.
- **Outcomes that need judgment:** how screens should read, look, and feel, and
  what messy data should turn into.
- **Goals a user pursues:** the end-to-end things someone sits down to do.
- **Cross-cutting qualities:** mobile, performance, offline, determinism, and
  test hooks the plan names.

Group these by area of the app (screens, systems, data), not by sentence. A
single test often covers several promises, and a single promise may need a code
test and an MD1 check together. Turn vague promises ("feels like a finished
game", "readability is the whole game") into the specific things that would make
a reviewer say no, and test those. Where the plan is silent, do not invent
requirements. Where it leaves a choice open (three.js or canvas), test the
outcome, not the choice.

**Resolve ambiguous lines the way a user would.** List the plan sentences whose
reading changes what a test accepts, such as "an idle player loses", "loads
quickly", "a new user can set it up", or "readable on a phone". For each, take
the stricter reading a real user would expect. For example, "idle" means the
user does nothing at all, and "a new user" means someone who has not read the
code. Record the reading in `tests/COVERAGE.md`. Never pick the looser reading
because it is easier to test or easier to build.

### Turn subjective bars into signals, through research

When the plan sets a subjective bar, such as "fun", "easy to read",
"trustworthy", "effortless", or "feels finished", that bar is the most important
thing the suite checks, and the easiest to leave untested. Never write "this
can't be tested". Translate the bar for this app:

1. **Research what the bar means for this kind of app.** Look up established
   practice for the domain and the quality. Sources include design and HCI
   research, game design, information visualization, writing and typography
   guides, platform guidelines, and accessibility standards. Use web search or
   documentation tools if you have them; otherwise use sources you can name.
   Prefer principles that recur across independent sources over intuition or the
   plan's wording. Write a short research note in `tests/COVERAGE.md`: each
   principle, its source, why it applies here, and its legitimate exceptions.
2. **Derive observable signals.** For each principle, describe a version that
   meets it next to a close version that does not. Keep a signal only if that
   difference can be observed.
3. **Place each signal by the span of evidence it needs:**

   | Span | The quality shows in | Test it as |
   |---|---|---|
   | Instant | One state or screen | A regular check: code where computable, MD1 for perception |
   | Moment | A few seconds of change: an impact, a transition, a highlight | A frame-sequence check |
   | Story | A user's path over time: choices and their consequences, pressure that builds and resolves, getting oriented, recovering from a mistake | A story: a journey that records its trajectory. Code asserts the shape of the arc; MD1 judges the key moments along it |
   | Population | Many runs, inputs, users or strategies | A code sweep across seeds, datasets, or scripted users |

   Some qualities exist only in a story: tension, a growing sense of mastery,
   wanting one more try, or a report that builds understanding step by step.
   None of these can be seen in any single screen. Do not squeeze them into a
   screenshot question; write the story.
4. **Check the spread against these examples from different domains:**

   | Bar | Instant | Moment | Story | Population |
   |---|---|---|---|---|
   | A fun game | Threats and goals readable at a glance | Actions get immediate, proportional feedback | Pressure builds and resolves; a failure teaches something and the next attempt goes better; choices change the outcome | Several strategies are viable and none dominates |
   | An easy-to-read report or diagram | Few line crossings (code); clear hierarchy | A highlight reveals exactly the connected parts | A reader following a walkthrough stays oriented at every step | Holds at phone and desktop sizes and in print |
   | A trustworthy dashboard | Figures match the data (code); labels are unambiguous | Filters update everything consistently | A user can trace a headline number back to its rows | Empty, skewed, and messy datasets |
   | Effortless onboarding | Each screen's next step is obvious | Errors appear where the mistake is | A first-time user finishes without dead ends or backtracking | Different inputs and devices |

   "Fun" or "easy to read" is never one question. The set of signals is the test.
5. **Ask four questions of every subjective bar,** including bars the plan only
   implies. "Fun" implies a difficulty that suits its players, mechanics with
   depth, and a look worth playing. "Clear" implies that readers actually
   understand. Answer each question in `tests/COVERAGE.md`: name the test that
   covers it, or say why it does not apply.

   | Question | If yes, add (section 7a) |
   |---|---|
   | Does it depend on **who** is using it (newcomer vs expert, executive vs analyst)? | Users as profiles: code players per profile with target ranges, MD1 quizzes on what each profile must see, and key-moment tests |
   | Does it depend on **how it compares** with what already exists (distinctive, eye-catching, better than the generic version)? | Pairwise comparison with references you build |
   | Is it about whether people **understand** something (relationships, data, prose, rules)? | A quiz on facts code knows |
   | Is it spread across **a whole run or a large body of content** (depth of mechanics, variety, coverage)? | A summary code writes from what the app did, judged by MD1 |

   One line per question is enough, for example:

   ```md
   **Fun** — who: yes, code profiles newcomer/strategist plus key moments (`profiles.spec.ts`, `moments.spec.ts`);
   compares: yes, art and title vs a built generic reference (`look.spec.ts`);
   understood: yes, quiz on what each tower counters (`rules-quiz.spec.ts`);
   whole run: yes, mechanics summary judged ok→great (`depth.spec.ts`).
   **Clear report** — who: yes, skimmer vs engineer finding answers (`readers.spec.ts`);
   compares: no, the plan sets no visual-distinctiveness bar;
   understood: yes, quiz on sampled relationships and on each section's prose (`quiz.spec.ts`);
   whole run: yes, outline summary judged for coverage and flow (`outline.spec.ts`).
   ```

   Most "fun", "polished", "clear", and "easy" bars answer yes to at least two
   of these. A suite with none of these patterns for such a bar is checking
   that the app works, not that it is good.
6. **Separate ok from great, not just broken from ok.** For each bar, describe
   two versions that both meet the plan's letter: an **ok** one (generic,
   functional, the first thing anyone would build) and a **great** one (what an
   expert in the domain would ship). Name the differences a reviewer would point
   to. Those differences are the signals that matter most, because the builder
   gets the ok version almost for free. A suite that only separates broken from
   ok stops pushing as soon as the app works.
7. **Make the fixtures teach the signal.** A strong positive shows what an expert
   reference does. A near miss is the same thing with exactly that signal
   removed: the feedback effect off, the hierarchy flattened, a walkthrough step
   that highlights the wrong part. For a story, the near miss is the same path
   with the arc broken, for example pressure that stays flat or a failure that
   explains nothing.
   For the bars above, the main near miss is the ok version.
8. **Write the chain down** in `tests/COVERAGE.md`: bar, then research, then
   signals, then the tests at each span. Anything left untested names its
   principle and why it cannot be observed.

## 2. Pick the cheapest checker for each thing to test

Pick the cheapest tier that fully decides it. Most UI behaviors are hybrids:
code asserts the hard parts and MD1 judges only the perceptual part.

| Tier | Checker | Use for | Cost |
|---|---|---|---|
| T0 | Code: unit, DOM/role queries, computed styles, contrast ratio, geometry (bounding boxes, overlap, overflow), a11y, state hooks, performance budgets | Anything computable | ms |
| T1 | MD1 check over screenshot(s) + compact state | Legibility in context, visual hierarchy, clarity of a screen's purpose, feedback visibility, chart readability, image content, tone of copy, categorizing free text | ~1 s, cached |
| T2 | MD1 journey or story: MD1 chooses the next action from a code-defined set; code verifies the outcome, and for a story also the arc, with MD1 checks on key moments | "A first-time user can …", playing a game toward a goal, multi-step flows where the path should not be scripted, qualities that only show over time (tension, staying oriented, recovering from mistakes) | seconds |
| T1 | MD1 quiz (`quiz`) or pairwise comparison (`compare`), section 7a | **Required** for bars about understanding (relationships, data, prose, rules): accuracy on facts code knows. **Required** for bars about how the app compares (distinctive, eye-catching, better than generic): wins against references you build in both orders | ~1 s per question, cached |
| T2 | Key-moment tests and code profiles with MD1 quizzes; code-written summaries judged by MD1, section 7a | **Required** for bars that depend on who is using the app (difficulty, learnability) or that span a whole run (depth of mechanics, variety) | seconds; profiles over seeds `@slow` |
| T3 | Large LLM | Only when the thing under test is open-ended generated text that must be checked for faithfulness, or when exploration cannot be expressed as a bounded action set | slow; milestones only |

Write the justification for every T3 test. If you cannot write one, it is T1 or T2.

**Every core user goal gets a T2 journey.** If the app is interactive (a game, a
multi-step flow, a form), list its core goals ("collect an orb", "find the
category that grew most") and give each one an MD1 journey. Unit tests and
hook-driven checks show that the pieces work. A journey shows that a user who can
only see the screen can actually reach the goal. This is often the check that
catches unreadable or misleading UI.

Things that look subjective but are code: contrast ratios, minimum font size,
elements overlapping, text overflowing its box, a palette's pairwise color
distance, frame rate, layout at a breakpoint. Do these in T0, and use T1 only for
the residual judgment ("the score is easy to read *over the moving scene*").

**Test each thing at the level where it can break.** Visual and interaction
qualities can fail in three different places. Choose the cheapest level that
can see the failure, and write the level and the reason next to each check in
`tests/COVERAGE.md`:

| Where it can break | Level | How |
|---|---|---|
| In its own design or code: an icon, illustration, character, chart style, a component's look | **Isolated** | Render it alone (shipped asset file, or a gallery hook that draws one item on a plain background). No app state, fastest. |
| When the app composes it: state variants, overlays, layering, clipping, scaling, neighbours, long or empty data | **In context** | Put the app straight into the state (hook, URL, fixture), locate the element from state or the DOM (never by searching pixels), crop around it, and check it. A few seconds. |
| On the way there: reaching it, discovering it, doing steps in order, feedback in time | **Interaction** | A short key moment or journey through the real interface; long paths driven by code. Only when the path is the point. |

Isolated checks do not prove the composed result. An item that is correct on its
own can be clipped, covered, recoloured or scaled wrong by the app that places it.
In one benchmark, an enemy's frozen state looked whole when drawn alone, while
the game clipped its legs off; only an in-context crop caught it (perfect
separation over 28 crops, about 3 s per capture). So, after the isolated checks:
- **List the variants the app composes.** From the plan and the app's state
  types: each state or status (selected, disabled, error, loading, empty,
  hovered, frozen, burning, highlighted), each overlay (tooltip, modal, badge,
  effect), and each size (phone, desktop, zoomed).
- **Check each variant once in context:** create it directly through a hook,
  crop around the element found from state, and ask one focused question with
  options for the ways composition breaks: "drawn whole, as without the
  variant", "partly missing or cut off", "covered or hidden by something else".
  Examples: a frozen enemy, a tooltip near a card edge, a highlighted series
  among the others, a form field in its error state, an icon in dark mode.
- Keep these fast: one loaded page for all variants, the app stepped inside the
  page in one call, and the questions batched (calibrated as batched).

## 3. Organize the suite by area, and keep a short coverage note

Lay the suite out by area of the app (`tests/e2e/build-menu.spec.ts`,
`tests/e2e/waves.spec.ts`, `tests/md1/checks.ts`, …), with test titles that say
what a reviewer would check. Tag MD1 tests `[MD1]` in their titles.

Write `tests/COVERAGE.md`: a few short paragraphs, not a matrix. Say what the
suite covers, which parts rely on MD1 and why, and what it deliberately does not
check (and why). If the project asks for structured traceability, add it, but
the plan as a whole maps to the suite as a whole.

## 4. Write the code tests (T0)

Write unit tests for pure logic and Playwright tests for rendered behavior. Give
the app deterministic test hooks where needed (seeded randomness, fixed clock,
a way to step a simulation, a way to read state). Assert computed facts directly
instead of asking MD1 about them.

**Go through the UI where the plan does.** Use the hooks the plan names, and
only as the plan describes them. Reach states the way a user would wherever the
plan leaves it open: press Start, open the menu, pick the tower. Do not assume
hooks bypass start screens or menus, and do not add hook semantics the plan
does not state. If the suite needs extra hooks, keep them few, name them in
`tests/COVERAGE.md`, and make every test fail clearly when one is missing.

**Test across a population, not one run.** A single scripted user, seed, or
dataset can be tuned for. Where the plan promises something about behavior in
general (balance, robustness, "works with real data"), write a small set of
scripted users or inputs. Use typical ones, extreme ones, and one for each core
option, plus one that does nothing. Run them across at least 3 seeds or
datasets, reading only the plan's hooks. Assert what the plan promises about the
whole population: which succeed, which fail, how close they come, and that no
single approach dominates. Tag these `@slow`.

## 5. Write MD1 checks (T1)

Define each check once in `tests/md1/checks.ts` with `defineCheck`:

```ts
import { defineCheck } from "./kit";

export const hudLegible = defineCheck({
  id: "hud-legible",
  requirements: ["hud"], // plan areas this check covers
  version: 1,
  question: {
    type: "noul",
    instructions:
      "The screenshot shows a 3D game during play. Look at the score and timer overlay. Can a player read both values at a glance without straining?",
    criteria: {
      true: "Both values are clearly legible: large enough, high contrast against what is behind them, not covered.",
      false: "A value is missing, tiny, low-contrast, blends into the scene, or is covered.",
    },
  },
  pass: { noulAtLeast: 0.7 },
});
```

Use it in a Playwright test:

```ts
import { assertMd1, stableScreenshot } from "./md1/kit";
import { hudLegible } from "./md1/checks";

test("[MD1] HUD is legible during play", async ({ page }) => {
  await page.goto("/?test=1&seed=7");
  await page.evaluate(() => window.__game.step(120));
  await assertMd1(hudLegible, { images: [await stableScreenshot(page)], state: { screen: "gameplay" } });
});
```

Question design:

- **One property per question.** Do not ask "is the page good". Ask about one
  observable property a reviewer would check.
- **Tell MD1 where to look** ("the score overlay in the top-left") and what the
  image shows. Put code-derived facts in `state` (screen name, data values,
  expected trend) so MD1 judges perception, not arithmetic.
- **Criteria are failure mechanisms.** For a choice, each option is a distinct
  way it can go right or wrong (`clear`, `too_small`, `low_contrast`, `covered`),
  not a vague grade. Cover the ways a reviewer would actually fail the screen,
  including blurry, washed out, cramped, too small, and covered.
- **Option and yes/no descriptions are the feedback.** When a check fails, the
  kit's error quotes the description MD1 chose, the description a pass needs,
  and other likely readings. Write every description so the implementer knows
  what is wrong, where, and what good looks like.
  - Weak: `false: "The HUD is not legible."`
  - Strong: `false: "Score or lives text is small (under about 14 px), low
    contrast against the scene behind it, or covered by game objects."` paired
    with `true: "Score and lives sit on a solid panel in large, high-contrast
    text, clear of the action."`

  A yes/no `false` lists the concrete failure signs. A `true` describes the
  concrete target. Prefer a choice when a check can fail in several ways, so
  the error names which one.
- **Prefer noul for a single crisp property, choice for anything that can fail
  several ways (which also gives sharper feedback), score for ordinal quality.**
- **Images:** at most 8 per call, each side 280–1568 px. Use fixed viewports such
  as 1280×800 desktop and 390×844 mobile. For motion or feedback, send an ordered
  frame sequence (`frameSequence`) and say so in the instructions.
- **Crop with code for anything small.** MD1 sees a whole viewport downscaled,
  so labels, health bars, icons, key swatches, and touch controls shrink until
  they vanish. A check about small things gets an image of just that region.
  Compute the region in code from what the test already knows:
  - DOM boxes (`locator.boundingBox()`);
  - state hooks (entity positions through a tile-to-pixel mapping);
  - the app's own geometry hooks (for example a diagram's component boxes).

  Then capture it with `regionShot(page, rect)` (`unionRect` for several
  boxes). The crop is taken at native resolution and padded to at least 320 px
  per side. Use the whole viewport only for whole-screen judgments: layout, a
  finished look, or whether something fits. Several crops of one moment can go
  in one call. Calibrate on crops taken the same way.
- **Free-text data:** for categorization of messy strings, MD1 can be the
  categorizer under test, or the oracle that labels a gold sample. When MD1 is
  the oracle, put the row in `state`, ask a choice over the categories, and
  compare with the app's output in code.
- **Batch checks that share evidence.** When several checks look at the same
  screenshot and state, assert them together with `assertMd1All([a, b, c], input)`:
  one MD1 call answers all of them, and the error lists every failing check.
  Batching can change a check's answer, so calibrate each batched check in the
  exact batch it is asserted in: `calibrate(check, fixtures, { batch: [a, b, c] })`.
  If a check only calibrates alone, assert it alone.
- **Decompose holistic requirements.** "Looks polished", "feels like a finished
  game", and "trustworthy" are not one question. List the concrete ways a screen
  fails them and make each a check: placeholder or untextured geometry,
  debug-looking UI, default browser styling, clipped or overlapping elements,
  washed-out or clashing palette, empty or unbalanced space. A single holistic
  question may remain as a backstop, but it must calibrate as cleanly as the
  others.
- **Layout holds at every size and in the fullest state.** A screen that looks
  fine when it is nearly empty can overflow when it is full. For every screen
  and panel whose content varies (lists, previews, selections, numbers, names):
  - Let code find the **fullest state**: the wave or list with the most items,
    the highest upgrade selected, the largest numbers, the longest names. Test
    there, not only in the first or easiest state.
  - Run `layoutAudit(page)` from the kit at each size in a viewport matrix: a
    phone in portrait (390×844), a small laptop (1280×720), the plan's desktop
    size, and a large desktop (1920×1080). It reports clipped text, children that
    spill out of their container, controls off-screen or overlapping, and
    horizontal scrolling, each with the element and the overflow in pixels.
  - For panels drawn on a canvas, which the audit cannot see, crop each panel in
    its fullest state and ask MD1 a choice: `clean`, `cramped`, `clipped or
    overflowing`, `overlapping other UI`.
  - Pair it with every check that pushes for a richer or more distinctive
    look. Richness tends to add frames, larger type, and more content, and only
    layout checks push back.
- **The main content makes good use of the screen, at every size.** Nothing
  overflowing is not the same as working well on a phone. A landscape map
  shrunk into a strip across an upright phone overflows nothing, yet its tiles,
  pieces and labels are too small to tap or read. For the screen's main content
  (a game board, a chart, a diagram, a map, an editor), at each size in the
  matrix:
  - Code measures the size of what the user touches or reads: tile, cell or row
    size through the app's own geometry hook, and the smallest label. Require a
    fingertip on a phone: at least about 30 px for tap targets inside the
    content, and 44 px for controls. Code also measures the content's share of
    the space left over by fixed bars and panels.
  - MD1 judges the whole screenshot with a choice whose options name the ways
    it fails: `fills` (laid out for this screen shape, large enough to use),
    `strip` (laid out for another shape, so it is small with empty space or
    panels around it), and `cramped` (squeezed or partly cut off). Calibrate it
    with a strip twin and a shrunk twin of the content. Code geometry hooks do
    not see CSS scaling, so the screenshot check is the backstop.
  - Gate on both. In a benchmark of 12 Bastion builds, tile size (35–42 px vs
    20–26 px) and this question (`fills` ≥ 0.90 vs ≤ 0.03) each separated the
    four builds that fit the board to a portrait phone from the eight strips.
    The blind judges did not. A 20 px floor let a strip build pass.
  - **Pannable or zoomable content gets no exception.** Even when the plan
    says the content can be panned or zoomed, `fills` means laid out again for
    this screen's shape (a wide diagram redrawn top to bottom for a tall
    phone, a board resized to fill it), not the desktop layout at readable
    size behind a sideways scroll. Add a `scroller` option for that failure.
    In one run, a phone check that passed "readable, the rest reached by
    panning" let a wide sideways-scrolling diagram through, and blind judges
    preferred, in both orders, the other lane's diagram redrawn to fit.
- **Split hard checks, and let code compose the verdict.** A signal that is
  hard to calibrate as one question (small details, geometry, "are these N
  things distinct", "looks finished") is usually several signals, most of which
  code can decide. Never drop it; walk this ladder and stop at the first rung
  that fully decides each part:
  1. **Code measures.** Sizes, font px, overlap, overflow, fit in the viewport,
     touch-target size, contrast, the number of distinct stroke styles or
     colors, element counts, and simple pixel statistics of the screenshot
     (contrast, sharpness, colorfulness). Write these as plain code assertions.
  2. **Isolated assets.** When the thing to judge is an asset (a sprite, icon,
     chart, key swatch, character, tile), judge the asset by itself instead of
     finding it in a screenshot. Use the image file when the app ships one. If
     the app draws it in code, have the test require a hook that renders each
     asset alone on a plain background (for example `?gallery` or
     `window.__game.renderSprite(kind, { health: 0.5 })`), and assert in code
     that the gallery shows exactly the kinds the state uses. MD1 then compares
     assets side by side ("can each of these be told apart at a glance?"), which
     is deterministic and needs no crop. Show one sample per kind, each alone,
     and write the question for the sheet, not for the screen. A crowd of five
     runners and one walker reads as "they all look alike", even when the kinds
     differ clearly. Then check each variant the app composes it into (states,
     overlays, sizes) in context, as section 2 describes.
  3. **Code crops.** When the quality only exists in context (the enemy stands
     out against the road, the label is legible over the lines), crop the
     region with `regionShot` as above.
  4. **Code supplies facts.** Put what code measured in `state` (`"3 enemy
     kinds on screen"`, `"smallest label 9 px"`) so MD1 judges perception, not
     counting.
  5. **MD1 judges one mechanism per question,** with options that are the
     reviewer's failure modes plus a clean pass option.
  6. **Pairwise for "distinct" and "better".** Comparing two crops or assets is
     easier than rating one.
  7. **Code composes the gate.** The item passes only when its code assertions
     and MD1 checks all pass. Keep one holistic tier check only as a backstop.

  Use full screenshots for whole-screen judgments and for journeys and stories,
  where the point is what the user sees. Crop them only when you cannot use the
  asset directly. Code measures are cheap but easy to satisfy in a bad way, so
  pair each one with the MD1 check for the perceptual part it cannot see. For
  example, pair a minimum font size with "labels are legible over the lines".
- **Check more than one state.** A property that should hold everywhere (the
  player is visible, the HUD is legible, orbs stand out) must be checked in at
  least two different states: another seed, another viewpoint, mid-game and
  late-game, or another filter. Otherwise the implementation can satisfy the
  check by arranging one view.
- **Check motion, not just stills (3D, canvas, animation).** Send an ordered frame
  sequence (`frameSequence`) for properties that only show in motion: the camera
  turning near scenery without clipping into it or hiding the player, smooth
  rather than snapping movement, and feedback that appears and fades.
- **Characters and complex animation should look alive.** This applies to
  animation that carries the experience: game characters and creatures,
  mascots, animated illustrations, anything where several parts move together
  (legs, wings, a body that bobs or squashes). Simple motion (spinners, fades,
  slide transitions, chart tweens) needs at most one code check that it runs;
  give it no animation suite and no MD1 calls. For each complex animated thing,
  check that it animates, not just that it changes position. A character that
  slides along as a still picture meets "enemies walk the road" but looks
  unfinished. Split the check:
  1. **Isolate it.** Get frames of the element on its own at chosen animation
     times. Use its asset files when it ships them. Otherwise have the suite
     require a hook that draws one element alone at time *t* (for example
     `renderSprite(kind, { t })` or `?gallery&t=`), and check in code that it
     covers every kind the state uses. Crops of the running screen mix in
     backgrounds, neighbours and effects, so use them only when isolation is
     impossible.
  2. **Code decides only that it is not frozen.** Over one cycle, measure the
     change between consecutive frames. Set the floor from a frozen twin (one
     frame repeated), which must fail. Do not require parts to move relative to
     the body, do not fail a smooth whole-body bob or sway, and never reward the
     amount of limb motion. In a benchmark against a person's ratings, the
     walk cycles they liked bobbed the whole body with small, tucked leg steps,
     and the ones they called clip art swung long legs wide. A suite that
     required "parts move, not just the whole picture" pushed its builder
     straight to the wide swing.
  3. **MD1 checks the frames only for broken motion.** Show the cycle as one
     grid of frames and ask whether anything breaks: parts detach, vanish or
     jump between frames; legs slide sideways or apart instead of stepping;
     the pose flickers. Word the question in code by how the thing moves (walks
     on legs, flies by flapping, squashes like a blob). Do not ask MD1 whether
     separate frames differ (it called clearly animated sprites static), and do
     not gate on walk-cycle polish: neither MD1 nor code separated polished walk
     cycles from clip-art ones on unseen builds. The character's polish comes
     from the art bar on its stills (see "Art and assets" below).
  4. **Check it in context.** A short frame sequence cropped from play shows
     the motion is visible at play size, not hidden by other parts or effects.
- **Set a ceiling as well as a floor: tier checks.** For the plan's headline
  bar, add a few checks that place a key screen or moment on a ladder of
  described tiers and pass only at the top. Good candidates are the main screen,
  a peak moment, an end or summary screen, or the central diagram or chart.
  These keep the build improving after the basic checks are green. Write every
  tier as a concrete description, not a grade. Calibrate with a strong reference
  fixture that reaches the top tier, which proves the bar is reachable:

  ```ts
  export const mainScreenTier = defineCheck({
    id: "main-screen-tier",
    requirements: ["finished-look"],
    version: 1,
    question: {
      type: "choice",
      instructions:
        "The screenshot shows the app's main screen in normal use. Which description fits it best?",
      criteria: {
        default: "Unstyled or default-looking: browser defaults, placeholder shapes, or debug text.",
        functional: "Styled but generic: consistent, yet nothing guides the eye and nothing feels designed for this app.",
        polished: "Deliberate hierarchy, palette and spacing; a few rough spots (crowding, a weak element, inconsistent details).",
        finished: "Looks like a shipped product: clear hierarchy, cohesive visual identity, no rough spots.",
      },
    },
    pass: { choiceIn: ["finished"], minProbability: 0.7 },
  });
  ```

  **Name concrete, buildable features in the top tier.** A top option that
  describes an abstract quality ("a cohesive visual identity") is met by the
  cheapest thing that looks tidy. One that names features a designer of this
  kind of app would add is met by building them. In two runs of one plan, one
  title check's top option read "themed art or the battlefield behind, a
  crafted title, large themed buttons", and the builder ran a live game scene
  behind the menu; the other read "a cohesive themed visual identity", and the
  builder made a static card. Research what finished examples of this kind of
  screen contain, and write two or three of those features into the top
  option, joined by "or" where any one would do. Examples: a dashboard header
  with "a headline insight sentence and a highlighted key figure"; an empty
  state with "an illustration and a single next action"; a report cover with
  "a key diagram or figure, not only a title". Keep the lower tiers describing
  how things fall short. Apply it to the pass option of every check about how
  a screen looks or reads, not only tier checks (a phone layout, a print view,
  a summary panel). This rule is for what a screen contains. It does not
  apply to how well art is drawn (next bullet): listed features can be added
  without the art getting better.

- **Art and assets: a high bar to climb, judged as an overall impression.**
  Cover every kind of drawn object the user looks at, not only the main
  characters: each character or creature kind, each building, structure,
  vehicle, item or prop the user places or uses, each illustration, the
  icons, a mascot, a cover image. Where an object has variants that look
  different (upgrade levels, sizes, factions), check each variant. For each,
  add a check on an isolated still of that one item, on a plain background,
  asked on its own (not batched with other questions, and not as a whole
  sheet). Use these
  options, in this wording, adapted only for the kind of art:
  - **finished**: "Looks like a finished indie game sprite (or illustration):
    cohesive style, deliberate shapes, shading and detail."
  - **plain**: "Clean and readable, but simple; a competent prototype."
  - **clipart**: "Looks like generic clip art or a stick-figure doodle: basic
    primitive shapes, odd proportions, no sense of a designed character."

  Pass only when **finished** reaches about 0.9. Do not list features (outlines,
  shading, eyes, armour plates) in the options: in one run, first-draft sprites
  built from flat shapes with outlines scored 0.96 on a feature-list option and
  0.50–0.67 on the wording above. Judge each item alone, because a sheet lets
  strong items carry weak ones, and batching moved this probability by up to
  0.3. In a benchmark, climbing four sprites to 0.9 on this wording (from
  0.13–0.56 to 0.91–0.97) took real redesigns; a reworded question nobody
  climbed rose with them, and a person preferred every climbed sprite blind.
  - **Calibrate with a reference that reaches the bar.** If your best
    reference scores below about 0.9, improve the reference until it passes.
    Never lower the bar to fit it: the bar exists to be climbed.
  - Pair it with the in-context check for each variant of the item (section
    2) and, for characters, the motion checks above, so a redesign cannot break
    a state or the animation.
  - Distinctness ("can the kinds be told apart") stays a separate sheet check.

## 6. Calibrate every MD1 check before trusting it

This step makes an MD1 test as dependable as a code test. Without it the check
may pass anything.

For each check, build fixtures under `tests/md1/fixtures/<check-id>/`:

- **Positives:** at least 2 screens that conform. Small static HTML pages or
  canvas sketches rendered with Playwright are fine; they do not need the real app.
- **Negatives:** at least 2 screens that violate the requirement in different
  ways.
- **Mutants:** at least 1 near-miss of a positive that breaks exactly the
  property under test (same layout, lower contrast; same chart, legend removed;
  same scene, feedback effect removed). Mutants prove the check sees the
  property, not the overall look.

Keep fixtures cheap: build one conforming base page per check and derive
negatives and mutants from it by changing one thing each (CSS overrides, removed
elements, swapped data). Start with 2 positives, 2 negatives, and 1 mutant, and
add more only when a calibration miss shows you need them. `calibrate()` runs
fixtures concurrently. Calibrate independent checks in parallel too, for example
one Playwright test per check.

Run `calibrate(check, fixtures)` (in a `tests/md1/calibrate.spec.ts` or a
script). It writes `tests/md1/calibration/<id>.json`. A check is calibrated when
every fixture lands on the correct side of the threshold with margin ≥ 0.1 and
the check sets a high bar (below). The bar applies to yes/no and choice rules;
prefer those over score rules for pass/fail checks.

If it is not calibrated, change **one** thing and rerun: the instructions'
focus, the criteria (map them to mechanisms), the state you provide, the
capture (crop, viewport, frame count), or the threshold (only when the
positives and negatives are cleanly separated and the threshold sits between
them).

**Set the bar high.** A check can separate its fixtures and still let a mediocre
build pass, if its threshold is low or its "good" fixtures only just pass.
`calibrate()` therefore also checks the bar. It requires:
- a threshold of at least 0.7 on the passing side;
- every passing fixture scoring at least 0.85.

It reports any shortfall under `bar.issues` and marks the check uncalibrated.
- **Strong positives:** a passing fixture should be a clearly strong example, the
  kind an expert would point to. If one you believe is strong scores below 0.85,
  either it is not strong (improve the fixture) or the question is wrong
  (rewrite or decompose it).
- **Never lower the bar to admit a weak positive.** Pass
  `lowerBarReason` only when the property is real but MD1 cannot see it more
  strongly, for example a fine detail even after cropping. Then also cover it
  with a code check, and say so in the reason.
- **Low separation is a signal, not a setting:** a check that only separates
  its fixtures near 0.5 is not discriminating, and the build will pass it without
  meeting the requirement.

**Never give up coverage to calibrate.** If a check for a context the plan
names (phone, print, a crowded state) will not calibrate, do not narrow it
("judge the text, not the diagram") or drop it. Restate the property in a more
observable form, crop to it, or split it. If it still fails, cover it with a code
check, keep the failed report as a documented limit, and say so in
`tests/COVERAGE.md`.

Use the hillclimb-md1 method if you have it: diagnose the miss, change
one dimension, keep only changes that hold on all fixtures. Never delete a
fixture to make calibration pass. If you cannot separate them after a few
attempts, the requirement probably needs a better observable restatement or
more code ownership.

**When MD1 cannot see the property.** Small details such as 7 px text or
1 px misalignment vanish when a whole viewport is downscaled. Crop first, as in
section 5: capture only the region under test, computed in code
(`regionShot`, or `stableScreenshot(locator)` for one element), so the detail is
large in the image. If MD1 still cannot
separate the fixtures, move that property to a code check (for example a computed
font-size minimum). Keep the fixture and record it in the calibration file as a
known limit. Do not delete it.

Once calibrated, freeze the check: its `version`, question, rule, and fixtures
do not change during implementation.

## 7. MD1 journeys (T2)

Use `md1Journey` when the requirement is about whether someone can achieve a
goal, especially in canvas/WebGL apps where there is no DOM to script against.

- Code defines the legal actions (key presses, clicks on known controls) with
  plain-language descriptions.
- MD1 sees the screenshot and compact state and chooses the next action.
- Code decides success through state hooks (`done()`); the model never declares
  success.
- Bound steps; record every step. A journey that fails reports where it stalled.
- Describe actions the way a player sees them, never as raw screen coordinates.
  MD1 is poor at mapping "click at x=612, y=344" onto a picture. When a goal
  needs a spatial target (a map tile, a spot on a canvas), have the test mark
  the candidates itself. Inject a temporary overlay with numbered markers before
  the screenshot and remove it after, then offer actions such as "click marker
  3". Mix good and bad candidates. The markers belong to the test, not the app.
- A journey has to be winnable on an app that simply meets the plan. Before
  freezing, check that it succeeds against a plain prototype with no extra
  hints. If it only succeeds when the app coaches the player, fix the action
  design. Build the prototype outside `tests/` and delete it before freezing:
  the implementer must not inherit a working app.
- **Achievable is not the same as good.** The plain prototype must *complete*
  every journey and key moment, which proves no test aid is needed. It must
  still *fail* the quality checks (readability, finished look, animation, use
  of the screen, comparisons), or the suite has stopped pushing past "works".
  Record both counts in `tests/COVERAGE.md`.

```ts
// Test-side markers for a spatial choice; the app never draws these.
async function markSpots(page: Page, spots: { x: number; y: number }[]) {
  await page.evaluate((pts) => {
    const layer = Object.assign(document.createElement("div"), { id: "__journey-marks" });
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:99999";
    pts.forEach((p, i) => {
      const m = document.createElement("div");
      m.textContent = String(i + 1);
      m.style.cssText = `position:absolute;left:${p.x - 11}px;top:${p.y - 11}px;width:22px;height:22px;border-radius:50%;background:#fff;color:#000;font:700 13px sans-serif;display:grid;place-items:center;outline:2px solid #000`;
      layer.appendChild(m);
    });
    document.body.appendChild(layer);
  }, spots);
}
const unmark = (page: Page) => page.evaluate(() => document.getElementById("__journey-marks")?.remove());
// observe: mark, screenshot, unmark. Actions: { marker_3: { description: "Click marker 3", run: … } }
```

```ts
const result = await md1Journey({
  id: "collect-orb",
  goal: "Steer the player to the nearest glowing orb and collect it.",
  observe: async () => ({ image: await page.screenshot(), state: await page.evaluate(() => window.__game.summary()) }),
  done: () => page.evaluate(() => window.__game.state().score > 0),
  actions: {
    forward: { description: "Move forward for a moment", run: () => hold(page, "ArrowUp") },
    left: { description: "Turn left", run: () => hold(page, "ArrowLeft") },
    right: { description: "Turn right", run: () => hold(page, "ArrowRight") },
  },
  maxSteps: 20,
});
expect(result.success, JSON.stringify(result.steps)).toBe(true);
```

### Stories: test qualities that only exist over time

A story is a journey that also judges the path, not just the destination. Use
one for every signal placed at the story span in section 1. Examples are
pressure that builds and resolves in a game, a reader staying oriented through a
report's walkthrough, or a user recovering from a mistake in a form.

- Drive long paths (a whole run, a long session) with a scripted sequence or a
  code player, never with an MD1 agent. Use `md1Journey` only for short paths
  (about 10 steps or fewer) where what the user sees decides the next step.
  Pass `keepFrames: true` to keep a screenshot for every step.
- `result.trace` holds the observed state before each step plus the final
  state. Put the facts the arc depends on in `observe()`'s state, for example
  health, score, progress, the section in view, or the error shown.
- Code asserts the shape of the arc on the trace: the measure dips and
  recovers, progress never goes backward, or the error disappears after the fix.
- MD1 judges the key moments: pick frames by code (the lowest point, the turn,
  the end) and run calibrated checks on them, or on a short ordered sequence of
  them.
- Calibrate the moment checks like any other check, with near misses taken from
  a broken arc: the same moment with the feedback removed, or a walkthrough step
  that highlights the wrong part.

```ts
const story = await md1Journey({ ...options, keepFrames: true });
expect(story.success, JSON.stringify(story.steps)).toBe(true);
// Arc, in code: the user came close to failing and then recovered.
const health = story.trace.map((s) => (s as { health: number }).health);
const low = health.indexOf(Math.min(...health));
expect(Math.min(...health)).toBeLessThan(health[0] * 0.5);
expect(health.at(-1)!).toBeGreaterThan(health[low]);
// Moments, by MD1: the closest call and the recovery are both legible and felt.
await assertMd1(closeCallFelt, { images: [story.frames![low], story.frames!.at(-1)!], state: { moment: "close call, then recovery" } });
```

## 7a. Judge who it is for, how it compares, and whether it is understood

Some bars are not about any one screen: "hard enough for different players",
"looks distinctive", "the mechanics are interesting", "easy to use across
screens", "the explanation is clear". Four patterns turn these into checks.
Section 1, step 5, decides which ones each bar needs. Each still follows the split-and-compose
rule: code measures and decides what it can, and MD1 judges only perception or
reading.

**MD1 perceives and judges; it does not strategize.** MD1 is fast and
consistent at reading a screen and choosing among described options. It is not
good at long-horizon play: winning a whole game, or finishing a long flow by
trial and error. Never make an MD1 agent play a full game or a long session as a
test. In one Bastion run, MD1 "players" lost all 48 of their games, could not
tell a newcomer from a strategist, flipped between builds with no game change,
and used 95% of the build's MD1 calls.

**Users as profiles (code players, MD1 reads for them).** When a quality depends
on who is using the app (difficulty, learnability, how fast someone finds an
answer), define 2–4 user profiles from the plan's audience and research on it.
Examples: a first-time player and a seasoned strategist; a new user and a
returning one; an executive scanning a dashboard and an analyst digging into it.
- **Play skill is code.** Write each profile as a scripted player or user with
  explicit settings, such as which counters it knows, whether it upgrades, how
  often it makes a mistake, how greedy it is, and how far it reads before
  acting. Run each profile over 3 or more seeds or datasets and assert a target
  band for each one. A band has a floor and a ceiling: "too easy for experts"
  fails just like "impossible for novices". The expert profile must do clearly
  better than the novice.
- **Keep scripted runs to what the plan promises, and run them in the page.**
  Use scripted players only for outcomes the plan states (difficulty bands,
  "no single strategy wins", "skill matters"), not to reach screens or moments,
  which hooks do directly. Run each whole game or session inside the page in one
  `page.evaluate` call that steps the app and returns a summary, so a run takes
  about 2 s. A test runner that steps the app with a browser round trip every
  few frames made one suite's full run take five minutes.
- **What the profile can see is MD1.** For each thing a profile relies on, add a
  quiz or check that the screen actually shows it to that user. For example, a
  newcomer can tell from the screen which tower hits flyers, or which enemy is
  shielded. Code players read state, so without this the profile assumes
  knowledge that the screen might not give.
- Calibrate the bands on a deliberately too-easy and a too-hard version (a
  setting or fixture build made outside `tests/`, then deleted). Outcomes must
  move the expected way.

**Key moments (short MD1 interaction tests).** For "can a user handle this
moment", let code set up the moment through hooks. MD1 then makes 1–3 decisions
from the screen, chosen from described actions, and code checks the outcome.
Examples:
- a flying wave is coming: does MD1 pick a tower that can hit flyers, and place it where they pass?
- an armoured enemy nears the goal: does MD1 use the ability that breaks armour?
- the user must find and use Upgrade or Export;
- an error appears: does MD1 find the field it points to?

Each one is a few calls, deterministic, and runs in the fast loop.

**Split each key moment into readability and decision.** A single still frame
that must prove both "the app makes the situation readable" and "the user picks
the right response" pushes the builder to draw the answer into the app. In one
Bastion run, a test asked MD1 to build "under the bats' flight path" from one
still frame, and the builder added a dashed flight line the plan never asked
for. Write two checks instead, and pass the moment only when both pass:
- **Readability, on the app.** The plan's readability promises are tested on
  what the app draws: isolated assets (the flyer looks like a flyer, and its
  kind can be told apart), a short in-context frame sequence chosen by code
  from state ("can you tell which way these are heading?"), and code motion
  checks. A muddled twin, with the flyers indistinct or hidden, must fail.
- **Decision, with test-drawn markers.** Code computes from state what a user
  would learn by watching for a moment (the route, the target, the field in
  error), and the test draws it as its own overlay before the screenshot and
  removes it after. It also places numbered candidates, mixing right and wrong
  ones. MD1 chooses the response (which tower, which marker, which field), and
  code checks the outcome. The overlay is the same for every build, so drawing
  hints in the app earns nothing.

Test markers may show candidates and what a user would observe over time, never
the answer itself. Calibrate the decision half on a plain prototype with no
extra drawing (it must pass), and the readability half with a clear version and
a muddled one of the same moment: the right affordance present versus hidden,
mislabelled, or off-screen.

Make each key moment robust, so the builder improves the app rather than
tuning it to one setup:
- **Vary the setup.** Run the moment on 3 setups: different seeds, positions,
  or data. For example, the group of enemies at the gate, mid-road, and near the
  goal; or the error on the first field and on the last. Choose positions in
  code from state (the largest group, a tile beside the road), never as fixed
  coordinates. Pass when at least 2 of 3 succeed. Report every setup's result,
  so a failure says which case is hard.
- **Prove it is not brittle before freezing.** It must pass on a plain
  prototype and on a variation of that prototype: reshuffled map, other data, or
  moved panels. A test that fails on one layout of a correct app is testing
  that layout.
- **Find moments from state, not from balance.** Captures and key moments
  search the state for the moment they need (the first frame where a frozen
  enemy takes a cannon hit, the first leak), and never rely on numbers that only
  hold at today's balance. Otherwise the builder tunes damage or timing to make
  the test's moment happen. Every capture of a moment, not only key moments,
  uses 3 setups and passes on 2 of 3. In one run, a capture of one moment on
  one seed cost the builder 40 minutes, during which it changed three mechanics
  to make that moment appear.
- **Handle the real interface.** Simulated users treat disabled buttons,
  confirmations and empty states as things to observe and work around, as a
  person would. Never let a test hang or fail because the app correctly
  disables something; that pushes the builder to remove the cue.
- **Look for conflicts.** If making one check pass is likely to make another
  fail (for example, a journey that needs enemies visible at the gate and a
  check that the gate art looks finished), change one of them now. In one
  Bastion run, a builder spent 55 of 111 minutes, and 20 test runs, trading
  such a pair back and forth.

**Quizzes (MD1 as the reader).** When the quality is understanding ("the
diagram makes relationships clear", "the chart shows the trend", "the prose
explains why", "the tutorial teaches what frost does"), quiz MD1 on facts that
code already knows (from the data, the graph, or the state).
- `quiz(items)` asks multiple-choice questions over the evidence (a crop, a
  screen, or a section's text in `state`) and scores them against the known
  answers. `assertQuiz(result, items, minAccuracy)` fails with every misread
  question, what MD1 read, and what is true, which is precise feedback.
- Sample questions so they cover both the whole and the parts. Whole: "Which zone
  holds most services?", "What is the overall trend?". Parts: one question per
  sampled relationship, value, or term. Make distractors plausible: real
  neighbouring items and real categories.
- Add a control: the same questions without the evidence (a blank image, or the
  text removed) must score near chance. Otherwise MD1 is answering from general
  knowledge.
- Calibrate the minimum accuracy on a clear fixture and a muddled near miss,
  such as tangled lines, a vague paragraph, or unlabeled axes.

**Summaries code writes, MD1 judges.** When the quality is spread across a whole
run or a large body of content (depth of mechanics, variety across levels,
coverage of an explanation, insight in a dashboard), have code condense the
evidence into a short, structured text and ask MD1 about that text.
- Build the summary from what the app actually does: event logs, population
  sweeps, the document outline, the computed insights. Never build it from the
  plan, or the check passes whatever was built. For a game, for example: which
  strategies won and lost, how often each interaction or combo happened, how
  many real decisions came up per wave, and how much skill changed the outcome.
- Ask a choice whose options describe the ladder from ok to great in concrete
  terms. For example: "units differ only in numbers" → "some counters" →
  "interacting decisions with real trade-offs".
- Calibrate with hand-written summaries of an ok version and a great version of
  this kind of app. Code assertions on the same numbers (no dominant strategy,
  combos happen, skill matters) stay as separate gates.

**Pairwise comparison with references you build.** Appeal, distinctiveness and
"eye-catching" drift when rated on an absolute scale. MD1 is steadier when it
compares two things.
- Build the references yourself under `tests/md1/fixtures/`:
  - a **generic** version made from the genre's clichés (stock palette, default
    fonts, the template layout everyone uses);
  - a **plain functional** version.
  - Never use screenshots or assets of real products. They may be copyrighted,
    and the build would be pushed to copy them.
- `compare({ candidate, reference, instructions, better, worse })` asks in both
  orders. The candidate wins only if both orders prefer it. A split counts as a
  tie, which fails.
- Compare like with like: the isolated asset sheet against a generic sheet, the
  title screen against a generic title screen, a map overview against a stock map.
- For "eye-catching", also compare at thumbnail size (about 320 px wide, as in a
  store listing or link preview). Strong designs still read there.
- Calibrate: a strong reference must beat the generic one, and the generic one
  must not beat the plain one by luck.

## 8. Prove the suite is red

Against the empty scaffold, every behavior test must fail. A test that passes
before anything is built is not testing the requirement; fix it. MD1 checks
should fail on the empty app for the right reason (read the diagnostic).

## 9. Make the build loop fast

The point of MD1 checks is that the implementer can run them on every
iteration. Before freezing, make sure the suite supports a fast hill climb:

- Batch checks that share a screenshot (`assertMd1All`).
- Tag MD1 tests in their titles (for example `[MD1]`) and group them by screen,
  so the implementer can run one area with a Playwright `--grep` filter.
- Tag slow tests `@slow` (long simulations, balance playthroughs, real-time
  frame-rate checks) and say in `tests/COVERAGE.md` that the fast loop is
  `npm run tdd -- --grep-invert @slow`. The full suite still has to pass.
- Rely on the cache: unchanged screens cost nothing, so a full run after a
  small change is cheap.
- Avoid fixed sleeps. Wait on state hooks instead.
- **Set a budget, measure it, and enforce it at freeze.** The fast loop
  (`--grep-invert @slow`) should finish in about 2 minutes, and the full suite
  in about 1 minute of test time per worker. No single fast test should need
  more than about 20 MD1 calls. Before freezing, run both on the plain
  prototype and write the measured times and MD1 calls per run in
  `tests/COVERAGE.md`. If either is over budget, fix the slow tests now (run
  games in the page, share pages, batch questions) or tag them `@slow`;
  never freeze an over-budget suite. Anything `@slow` runs at milestones: when
  the fast loop is green, and before finishing.
- **Never lower the bar of a check that owns a quality.** If an MD1 check is the
  only thing standing for a quality (art, animation, a finished screen) and it
  is hard to calibrate, fix the evidence or the options. Do not drop its pass
  bar to make the plain prototype's score look like a pass: one suite set an
  animation check's bar at 0.3, and it stopped pushing the build.
- **Run in parallel.** Write tests so they can run on many workers at once:
  every test starts its own page and run, and shares no state with others.
  Split populations into one test per profile or per seed rather than one test
  that loops over all of them, so workers spread the load. Cache each
  population result by build hash, so an unchanged build costs nothing.
- **Fail fast.** On a broken build, every test waiting out a 90 s timeout makes a
  full run take minutes. Set a short action timeout (about 10 s), and wait on
  state hooks rather than fixed sleeps, so a missing screen fails in seconds.

## 10. Freeze, then implement

Commit tests, checks, fixtures, and calibration reports together. From now on:

- Do not edit tests, checks, thresholds, or fixtures. If you believe a test is
  wrong, write the reason in `test-dispute.md` and keep implementing.
- Run T0 on every change. Run T1/T2 on each iteration; the cache makes unchanged
  screens free. Run T3 at milestones only.
- Read MD1 failure diagnostics: they list the probability of each criterion,
  which tells you *how* the screen fails (too small vs low contrast vs covered).
- Fix the app, not the check. Green means the calibrated judgment now agrees.
- Do not add anything to the app only because a check needs it: no hint
  markers, "best spot" labels, tutorials, or text the plan doesn't ask for.
  The same goes for layout, level or balance tweaks made only to suit a test's
  fixed seed or click points. In a game these can spoil the fun the plan asks
  for. If a check seems to need one, write it up in `test-dispute.md`.

Test artifacts seen in past runs, and the test design that caused each. Check
your suite against this list before freezing:

| Artifact in the app | Test design that caused it | Design instead |
|---|---|---|
| A "best spot" hint on the map | A journey picking spots by raw coordinates | Test-drawn numbered candidates |
| Upgrade and next-wave never disabled | A simulated user hung on disabled buttons | Treat disabled states as valid |
| The spawn gate moved and a banner shortened | A key moment with one fixed setup | Three setups chosen from state |
| A tower's damage lowered | A capture that needed one moment at today's balance | Search state for the moment |
| A dashed flight path drawn for flyers | A decision asked from one still frame | Split readability and decision; the test draws the route |
| Three mechanics changed (a slow effect, damage falloff, an ability's timing) | A capture of one moment on one seed | Three setups found from state; pass on 2 of 3 |

## 11. Report

At the end, summarize by area of the plan: what is covered, by which kind of
test, pass/fail, and for MD1 checks the latest probability and calibration
status. Include total MD1 calls,
cache hits, and mean latency from `.md1/calls.jsonl`.

## Anti-patterns

- Asking MD1 something code can compute (counts, contrast ratios, overlap).
- One giant "does this match the requirements" question.
- Checks without negative fixtures or mutants.
- Lowering a threshold during implementation to go green, or calibrating
  against "good" fixtures that only just pass.
- Narrowing or dropping a check (for example "judge the text, not the
  diagram") because it was hard to calibrate.
- Writing "fun can't be tested" (or "readable", "finished") instead of
  translating the bar into signals.
- Reading an ambiguous plan line the loose way because it is easier to test.
- One scripted run standing in for a population, or a screenshot question
  standing in for a quality that only shows in a story.
- Checking a "holds everywhere" property in only one state or seed.
- Tests that only check that elements exist, when the requirement is about how
  they read or look.
- Calibrating subjective checks only against broken fixtures, so the ok version
  passes everything and the build stops improving once it works.
- Asking "is it beautiful / fun / clear?" on an absolute scale instead of
  comparing with built references, quizzing on known facts, or measuring
  profiles.
- Judging a summary written from the plan instead of from what the app did.
- Using a large LLM judge in the inner loop.
- Letting the model decide a journey succeeded.
- A key-moment test with one fixed setup, which the builder can satisfy by
  tuning the app to that seed or spot.
- A key moment that needs information the plan never puts on screen, which the
  builder then draws into the app. Split readability from decision, and let the
  test draw the observable facts.
- Checking that characters change position, but not that they animate, or
  building an animation suite for spinners and transitions.
- Rewarding the amount of limb motion, or failing a smooth whole-body bob:
  it pushes builders to wide, stiff leg swings that look like clip art.
- Art options that list features (outlines, shading, eyes), or art judged on a
  whole sheet or in a batch: first drafts tick the list and pass.
- Checking an item only in isolation when the app composes it into states,
  overlays or sizes, or only through long journeys that may never reach each
  variant.
- A top tier that names an abstract quality ("cohesive identity") instead of
  features a finished version would have.
- Using an absolute art rating as a fine classifier at a middling threshold,
  instead of a high bar the build has to climb, or lowering that bar because
  the reference art could not reach it.
- Treating "nothing overflows" as "works on a phone": check that the main
  content is large enough to use and fits the screen shape.
- An MD1 agent playing a whole game or a long session as a test. MD1 is not a
  strategist. Use code players for outcomes and MD1 for what the screen shows.
- Journey actions given as raw pixel coordinates, which pushes the implementer
  to add on-screen coaching so MD1 can find its way.
- Changing the app to please a check instead of to meet the plan (hint markers,
  hand-placed scenery, a first wave made easy for one seed).
