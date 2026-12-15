import { describe, expect, it } from "vitest";
import {
  decisionLabProfileSchema,
  decisionLabSpecFields,
  decisionLabSpecQuestions,
  validateDecisionLabSpec,
} from "./decision-labs";

const profile = decisionLabProfileSchema.parse({
  id: "ticket-router",
  title: "Ticket router",
  description: "Route tickets.",
  corpus_title: "Ticket corpus",
  source_url: "https://example.com",
  examples: [{ name: "Ticket", state: { message: "Help" } }],
  questions: {
    queue: {
      type: "choice",
      instructions: "Choose the primary team that must act on this ticket.",
      criteria: {
        billing: "Billing must act.",
        technical: "Technical support must act.",
      },
    },
    escalate: {
      type: "noul",
      instructions: "Does this ticket require a person to route it?",
      criteria: {
        true: "A person must route it.",
        false: "Automatic routing is appropriate.",
      },
    },
  },
});

describe("decision lab editable specification", () => {
  it("round-trips edited descriptions without changing the contract", () => {
    const defaults = decisionLabSpecFields(profile);
    const edited = defaults.map(field => field.id === "queue"
      ? { ...field, instructions: "Choose the team responsible for the next action." }
      : field);

    expect(validateDecisionLabSpec(edited, defaults)).toBeNull();
    expect(decisionLabSpecQuestions(edited).queue.instructions).toBe(
      "Choose the team responsible for the next action.",
    );
  });

  it("rejects application-bound option changes", () => {
    const defaults = decisionLabSpecFields(profile);
    const edited = defaults.map(field => field.id === "queue"
      ? {
          ...field,
          options: field.options.map((option, index) => index === 0
            ? { ...option, label: "sales" }
            : option),
        }
      : field);

    expect(validateDecisionLabSpec(edited, defaults)).toContain(
      "option labels are bound",
    );
  });
});
