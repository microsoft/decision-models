# Using and contributing agent skills

Skills are reusable instructions for coding agents, published in
`.github/skills/<name>/SKILL.md` and listed in the site's Agent skills section.
They are source files, not a hosted agent service or executable plugin system.

[Decision-Driven Development](../.github/skills/tdd-md1/SKILL.md) is a complete
example with supporting TypeScript/Playwright code. Copy its `kit/` as well as
`SKILL.md`; configure the kit's `MD1_*` environment separately from the site's
Foundry settings. [Software Factory](../playgrounds/software_factory/README.md)
shows its published outcomes without running live model calls or an experiment
harness.

## Use a skill

1. Read the complete `SKILL.md` and any linked supporting files. Check its
   prerequisites, expected behavior, and validation steps.
2. Use an agent that discovers skills in this repository, or copy the complete
   skill folder into your agent's supported skills directory in another
   workspace. Preserve relative links and include any required supporting files.
   For an agent supporting `.github/skills`, the destination is
   `.github/skills/<name>/SKILL.md`.
3. Ask the agent to use the skill for a specific task and review its changes and
   validation evidence. Browsing or copying instructions needs no Foundry
   account; workflows making live model calls require your own configuration,
   permissions, and approval for charges.

## Contribute a skill

1. Choose a focused, reusable workflow related to decision models. Check
   [existing skills](../.github/skills) before adding a duplicate; improve an
   existing skill when the objective is the same.
2. Create `.github/skills/<name>/SKILL.md`. Use a lowercase, hyphen-separated name
   matching the folder, with frontmatter followed by self-contained instructions:

   ```markdown
   ---
   name: evaluate-routing
   description: "Evaluate a decision-model router against labeled examples and report accuracy, abstentions, and routing costs."
   ---

   # Evaluate routing

   Use this skill when checking a router before changing its questions or policy.
   Prerequisites: the router source and redistributable labeled cases.

   1. Define the expected routing outcomes independently of model predictions.
   2. Run the existing offline evaluation with deterministic fixtures.
   3. Report disagreements and the effect on application outcomes.

   Example: compare expected and observed queues for billing and support cases,
   including ambiguous inputs that should be escalated.

   Validation: rerun the same cases after a change and retain only measured
   improvements. Live model evaluation is separate and requires authorization.
   ```

3. State when to use the skill, required tools and inputs, ordered steps, a
   concrete example, expected outputs, and how to verify the result. Distinguish
   deterministic checks from live or billable operations. Prefer existing tools
   and shared adapters over new dependencies.
4. Keep required files in the skill folder where practical. Verify every
   relative link; document repository-specific prerequisites rather than
   implying the skill is independent of files it references. Do not include
   credentials, private endpoints, customer data, or undistributable fixtures.
5. Add an entry to `apps/web/src/lib/skills.ts` with the folder's `id`, a readable
   `title`, and a concise catalog `description`. The site builds the source link
   from the ID; no page, API route, or Python registration is needed.
6. Exercise the instructions on a representative task and record what was
   actually verified. From `apps/web`, run
   `npm test -- src/app/page.test.tsx src/lib/demos.test.ts`, then
   `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
   Check the card and links in both themes and on a narrow screen. Documentation
   edits that do not change a catalog entry do not require a web build.
7. Open a pull request containing the complete skill folder, catalog entry, and
   any directly related documentation. Explain the intended use, validation
   evidence, dependencies, and limitations. Skills are reviewed as repository
   contributions, not uploaded through the local site.
