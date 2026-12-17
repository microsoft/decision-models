# Microsoft Decision Models
Home for Microsoft Decision Models

Welcome to the developer home for Microsoft decision models!  This site does not contain the models themselves, but it contains a lot of resources to help you use them effectively.  

## Local playgrounds

Run interactive playgrounds on your computer using **Next.js/React/TypeScript
and Python/FastAPI**, with your own Microsoft Foundry deployment. No site
account, GitHub OAuth application, or hosted credits are required.

Requirements: Node.js 22.18+ (CI uses Node 26), Python 3.12+, `uv`, and Azure CLI.
The commands below use `make` on macOS/Linux.

```bash
git clone https://github.com/microsoft/decision-models.git
cd decision-models
make setup
```

Edit the generated, ignored root `.env.local`:

```dotenv
FOUNDRY_ENDPOINT=https://YOUR-RESOURCE.services.ai.azure.com/providers/microsoft
FOUNDRY_DEPLOYMENT=YOUR-DEPLOYMENT-NAME
```

Use the deployment name from your Foundry resource; it may differ from the
underlying model name. Then:

```bash
az login
make doctor
make dev
```

Open **http://127.0.0.1:3005** to browse **Community Resources**. Each playground card
links to the interactive workspace and its source code:

- [Query router](playgrounds/query_router/)
- [Ticket router](playgrounds/ticket_router/)
- [Firewall](playgrounds/firewall/)
- [Code reviewer](playgrounds/code_reviewer/)
- [Product Onboarding](playgrounds/product_onboarding/)
- [SQL Search](playgrounds/sql_search/)
- [Computer use](playgrounds/computer_use/)
- [Multimodal](playgrounds/image_classifier/), including Food Profiler
- [Software Factory](playgrounds/software_factory/): three apps built in two
  lanes, with runnable sandboxed builds and recorded test evidence
- [Holiday Playground](playgrounds/holiday/): four winter mini demos (Leftover
  Remix, Carry-on Only, Cozy Night Picker, Potluck Visualizer), each in its own folder

Each linked folder contains its actual `frontend/` and, where needed, `backend/` implementation,
domain tests, guide, and manifest. Shared UI and Foundry infrastructure stay in
`apps/`; Next.js routes are thin re-exports. See [the source layout](docs/architecture.md).

Editors and default questions
work before model configuration; live calls require Azure credentials and
**Cognitive Services User** access on your Foundry resource. Calls send your
inputs to that resource and may incur charges. `doctor` checks configuration
and Azure credentials without making a billable model call; deployment access
is verified only by a real run.

Software Factory is a static showcase and works without Azure configuration.
Its published builds and results are included; the experimental harness is not.

Multimodal classification and Food Profiler require an image-capable MD1
deployment. No generative model deployment is required. The slide corpus uses original
synthetic fixtures instead of the hosted user-provided presentation.

Backend inference uses the async Python
[TypeSafe SDK](https://github.com/typesafe-ai/typesafe-sdk-python) through the
shared Foundry adapter. Python remains available for DuckDB, image processing,
and playground-specific tools; credentials never enter the browser.

`make setup` installs locked dependencies and never overwrites `.env.local`.
`make dev` starts both loopback-only servers and stops them on Ctrl+C. If ports
are occupied, set `WEB_PORT` and `API_PORT` in `.env.local`; do not stop another
checkout's servers. Restart after changing configuration.

- Offline validation: `make check`.
- Production-mode local preview: `make build && make start` (no site auth).
- API documentation: **http://127.0.0.1:8000/docs**, using your configured API port.
- Missing/expired Azure login: rerun `az login` for the deployment's tenant.
- Access denied: verify Azure role assignments and resource network restrictions.
- Do not expose these unauthenticated local services over a network or tunnel.

Read [architecture](docs/architecture.md), [contribution instructions](CONTRIBUTING.md),
and [agent guidance](AGENTS.md).

## Agent skills

The Community Resources site also includes reusable workflows for coding agents:

- [Hillclimb MD1](.github/skills/hillclimb-md1/SKILL.md): improve decision-model
  questions and policy against expected application outcomes.
- [Add playground](.github/skills/add-playground/SKILL.md): build with the shared
  application layout, visual style, and Foundry adapter.
- [Decision-Driven Development](.github/skills/tdd-md1/SKILL.md): turn a plan
  into calibrated tests for code, visuals, meaning, and user journeys, with a
  portable TypeScript/Playwright kit. Its live checks require your own Foundry
  configuration and approval for billable calls.

Read a skill before using it, then copy its complete folder into your agent's
supported skills directory. Browsing and copying skills does not require Azure
credentials; live model calls do. See [using and contributing skills](docs/adding-a-skill.md)
to publish your own workflow in the collection.

## What is a decision model?

A decision model makes a focused judgment about an input and returns a structured, numeric answer instead of generated text. You give it a **state** (the thing to judge: text, JSON, or an image) and one or more **questions**. It returns an answer and probabilities for each question. Microsoft-Decision-1.1 supports text, JSON, and image input, including photos and screenshots.

Use decision models for classification, routing, ranking, grading, and yes/no gates. Examples include triaging support tickets, prioritizing incidents, filtering content, evaluating model output, and choosing which model, tool, or agent should handle a request.

## Question types

| Question | Type | Result |
| --- | --- | --- |
| Is this true? | `noul` | A probability from 0 through 1. |
| Which option is it? | `choice` | One selected option and a probability for each option. |
| How much? | `score` | A value on an ordered scale and a probability for each level. |

## Key benefits

### 1. Ask multiple questions in parallel in a single pass

One request can include several named questions about the same state. The model returns an answer for each one in a single response, so you don't need a separate call for each decision.

```json
{
  "state": "I was charged twice for my subscription and I'm furious. Fix this today or I'm cancelling.",
  "questions": {
    "team": {
      "type": "choice",
      "instructions": "Which team should handle this ticket?",
      "criteria": {
        "billing": "Charges, invoices, and refunds",
        "engineering": "Bugs, errors, and outages",
        "support": "How-to and account questions"
      }
    },
    "churn_risk": {
      "type": "noul",
      "instructions": "Is the customer threatening to cancel?"
    },
    "frustration": {
      "type": "score",
      "instructions": "How frustrated is the customer?",
      "criteria": ["Calm", "Mildly annoyed", "Frustrated", "Furious"]
    }
  }
}
```

The response returns `team`, `churn_risk`, and `frustration` together under `answers`, using your question names as keys.

### 2. No hallucinated answers

A decision model chooses only from the options you provide. It doesn't write free-form text, so it can't invent a label, misspell a category, or return a response your code can't parse. Every answer comes back in the same predictable shape.

The model can still choose the wrong option, so validate it on labeled examples. Each option has a probability, which you can use to set confidence thresholds. If the top probability is low, send the item to a person or another model.

You also might offer an "I don't know" option in your set so the model has a graceful choice when it doesn't have enough data.  

### 3. Change labels dynamically, with no retraining

Labels are defined in each request, not built into the model. To add a category, rename an option, or change a scale, update `criteria` in your request. You don't need to collect new training data, retrain, or redeploy.

This means you can:

- Route to a list of teams, tools, or agents that changes at runtime.
- Use different label sets for different customers or tenants with one deployment.
- Try a new taxonomy right away and compare results.

Clear option descriptions improve results, especially for borderline cases.

### 4. Make fast, cost-effective decisions at scale

Decision models are specialized for making decisions rather than generating prose. On the [Artificial Analysis Decision Index v2.1](https://artificialanalysis.ai/evaluations/artificial-analysis-decision-index), which scores model quality, calibration, and latency, Microsoft-Decision-1.1 scores 68, up six points from our first model and ahead of Jev 1.14, Google’s Gemini Decision 1, and OpenAI’s GPT-6 Luna Decisions. Microsoft-Decision-1.1 shines on latency and cost, with 123 ms time per task and $140 cost per 1M tasks, versus OpenAI's GPT-6 Luna Decisions (206 ms time per task and $339 cost per 1M tasks) and Gemini Decision 1 (211 ms time per task and $345 cost per 1M tasks) ([ref](https://aka.ms/decision-model-ga)).  Actual latency and cost depend on the workload and provider, so benchmark your own application.

For Microsoft Foundry, the GA announcement lists input prices of $0.042 per million tokens for Global Standard, $0.046 for US Data Zone, and $0.05 for EU and APAC Data Zone; output tokens are free. Check [current provider pricing](https://azure.microsoft.com/pricing/details/ai-foundry-models/microsoft/) before estimating costs.

### 5. Use confidence to decide when to act or escalate

The model provides probabilities for its choices, and is designed to report confidence and recognize uncertainty. Use thresholds that reflect the cost of mistakes: automate high-confidence decisions and send uncertain cases to a person or another model. For forced-choice questions, include an option such as `cannot tell` when the model should be able to abstain.

## How decision models compare

| | Code / rules logic | Traditional ML classifiers | Language models | Decision models |
| --- | --- | --- | --- | --- |
| **Output** | Whatever the code returns | Fixed label set and scores | Free-form generated text | Typed answer from options you provide, with probabilities |
| **Handles nuance and unstructured input** | ❌ Brittle; misses phrasing it wasn't written for | ⚠️ Within the domain it was trained on | ✅ Yes | ✅ Yes |
| **Hallucination risk** | ✅ None | ✅ Predicts from known labels | ❌ Can invent answers, labels, or formats | ✅ Output is constrained to your options, though the choice can still be wrong |
| **Changing labels** | ⚠️ Rewrite and redeploy code | ❌ Collect data, retrain, and redeploy | ✅ Edit the prompt | ✅ Edit `criteria` in the request |
| **Training data needed** | None | ❌ Labeled dataset per task | None | None; use labeled examples for validation |
| **Multiple decisions at once** | ⚠️ Separate logic for each | ❌ Usually one model per task | ⚠️ Possible, but output must be parsed and checked | ✅ Many named questions in one request |
| **Confidence scores** | ❌ Not built in | ✅ Often available | ⚠️ Not consistently calibrated by default | ✅ Probability for every option or level |
| **Latency** | ✅ Very low for simple checks | ✅ Usually low after training | ⚠️ Can be higher for generative responses | ✅ Designed for fast decision-making; benchmark your workload |
| **Cost** | ✅ Low at runtime | ⚠️ Training and hosting costs | ⚠️ Can be higher for decision-only tasks | ✅ Designed to be cost-effective for decisions; check provider pricing |
| **Output parsing** | ✅ Not needed | ✅ Not needed | ❌ Needs parsing, validation, and retries | ✅ Not needed; consistent response shape |
| **Explains its reasoning** | ✅ Logic is fully inspectable | ⚠️ Limited | ✅ Can write a rationale | ❌ Returns decisions, not rationale |
| **Best for** | Exact, well-defined conditions | Stable, high-volume tasks with lots of labeled data | Generating, summarizing, and open-ended reasoning | Classification, routing, scoring, ranking, and gates |

These approaches work well together. For example, use rules for exact checks, a decision model to route or gate requests, and a language model only when you need generated text.

## Tips, limitations, and responsible use

- **Evaluate on representative examples.** Test against labeled examples from your own workload before relying on decisions in production.
- **Write clear, neutral questions and options.** Include meaningful descriptions for choices. Wording and option order can affect results, so test variations and consider randomizing option order.
- **Set thresholds around the cost of mistakes.** Decide when to act, ask for another evaluation, or escalate to a person. Add a `cannot tell` option where appropriate.
- **Treat scores as decision signals, not certainty.** Probabilities and scores can be imperfect; validate them for your use case.
- **Account for bias and safety misses.** The model can reflect bias, miss subtle harmful content, or flag benign content. Avoid unnecessary sensitive attributes and monitor outcomes.
- **Keep human review for consequential decisions about people.** Don't use the model as the sole decision-maker for areas such as credit, employment, housing, healthcare, or legal matters.
- **Be transparent.** Tell affected users when AI contributes to a decision.

## Examples in practice

Microsoft reports using Decision-1.1 in Copilot to route requests, and making it available as a judge in Foundry Evaluations. The GA announcement also reports use by more than 4,000 customers across tasks such as support triage, model routing, and classification. These are examples of applications, not a substitute for evaluating performance on your own data.

## Learn more

- [Deploy and use Microsoft-Decision-1.1 in Microsoft Foundry](https://learn.microsoft.com/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision)
- [Microsoft-Decision-1.1 general availability announcement](https://aka.ms/decision-model-ga)


# Resources

- [Demos](./DEMOS.md)
- [Links](./LINKS.md)
- [Videos](./VIDEOS.md)
- [Contact Us](./CONTACT_US.md)

