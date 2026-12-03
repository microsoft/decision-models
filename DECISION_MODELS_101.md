# Decision Models 101

## What is a decision model?

A decision model makes a focused judgment about an input and returns a structured, numeric answer instead of generated text. You give it a **state** (the thing to judge: text, JSON, or an image) and one or more **questions**. It returns an answer and probabilities for each question.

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

### 3. Change labels dynamically, with no retraining

Labels are defined in each request, not built into the model. To add a category, rename an option, or change a scale, update `criteria` in your request. You don't need to collect new training data, retrain, or redeploy.

This means you can:

- Route to a list of teams, tools, or agents that changes at runtime.
- Use different label sets for different customers or tenants with one deployment.
- Try a new taxonomy right away and compare results.

Clear option descriptions improve results, especially for borderline cases.

## How decision models compare

| | Code / rules logic | Traditional ML classifiers | Language models | Decision models |
| --- | --- | --- | --- | --- |
| **Output** | Whatever the code returns | Fixed label set and scores | Free-form generated text | Typed answer from options you provide, with probabilities |
| **Handles nuance and unstructured input** | ❌ Brittle; misses phrasing it wasn't written for | ⚠️ Within the domain it was trained on | ✅ Yes | ✅ Yes |
| **Hallucination risk** | ✅ None | ✅ None; predicts only known labels | ❌ Can invent answers, labels, or formats | ✅ Can't answer outside your options |
| **Changing labels** | ⚠️ Rewrite and redeploy code | ❌ Collect data, retrain, and redeploy | ✅ Edit the prompt | ✅ Edit `criteria` in the request |
| **Training data needed** | None | ❌ Labeled dataset per task | None | None; use labeled examples for validation |
| **Multiple decisions at once** | ⚠️ Separate logic for each | ❌ Usually one model per task | ⚠️ Possible, but output must be parsed and checked | ✅ Many named questions in one request |
| **Confidence scores** | ❌ Not available | ✅ Yes | ⚠️ Not built in; self-reported confidence isn't reliable | ✅ Probability for every option or level |
| **Output parsing** | ✅ Not needed | ✅ Not needed | ❌ Needs parsing, validation, and retries | ✅ Not needed; consistent response shape |
| **Explains its reasoning** | ✅ Logic is fully inspectable | ⚠️ Limited | ✅ Can write a rationale | ❌ Returns decisions, not rationale |
| **Best for** | Exact, well-defined conditions | Stable, high-volume tasks with lots of labeled data | Generating, summarizing, and open-ended reasoning | Classification, routing, scoring, ranking, and gates |

These approaches work well together. For example, use rules for exact checks, a decision model to route or gate requests, and a language model only when you need generated text.

## Learn more

- [Deploy and use Microsoft-Decision-1.1 in Microsoft Foundry](https://learn.microsoft.com/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision)
- [Links](./LINKS.md)
- [Demos](./DEMOS.md)

[Back to home](./README.md)
