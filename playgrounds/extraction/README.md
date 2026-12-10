# Extraction (editor preview)

Open `/demos/extraction` after the [local setup](../../README.md#local-playgrounds).
Explore typed field definitions, fictional receipts, reference dates, and
text/image evidence inputs without model access.

**Live typed-field extraction is not available in this public implementation.**
The hosted playground uses a private preview API, not the publicly supported
Foundry System One contract. Configuring a Foundry endpoint does not enable it.
Run returns `501 preview_unavailable` with an explanation, never sample answers.
No private endpoint or credentials are included.

- [UI](../../apps/web/src/components/extraction)
- [Typed request/response validation](../../apps/api/src/decision_playgrounds/playgrounds/extraction)
- [Fictional corpus](../../apps/web/src/lib/extraction-corpus.ts)

A future public extraction integration should preserve field types, evidence
validation, dates, image limits, and explicit errors. Do not silently substitute
unvalidated generated JSON or turn absence into success.
See [contributing](../../CONTRIBUTING.md).
