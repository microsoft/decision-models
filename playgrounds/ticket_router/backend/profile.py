# ruff: noqa: E501

from typing import Any

from decision_playgrounds.core.spec import Questions
from decision_playgrounds.shared.decision_labs.profile import Profile, choice, questions


def ticket_policy(_: dict[str, Any], answers: dict[str, dict[str, Any]]) -> dict[str, Any]:
    queue, confidence = choice(answers["queue"])
    escalation = answers["needs_human"]["value"]
    action = "Human triage" if confidence < 0.65 or escalation >= 0.5 else f"Route to {queue}"
    return {
        "action": action,
        "basis": (
            f"Queue confidence {confidence:.0%}; human-escalation probability {escalation:.0%}."
        ),
    }


TICKET_QUESTIONS: Questions = questions(
    {
        "queue": {
            "type": "choice",
            "instructions": (
                "Route this support ticket by the primary work needed next. Use the message, "
                "customer context, and product status. Choose one queue."
            ),
            "criteria": {
                "billing": "Payments, invoices, refunds, charges, or subscription billing.",
                "technical": "A product malfunction, error, outage, integration, or how-to issue.",
                "account": "Identity, access, ownership, profile, or account administration.",
            },
        },
        "urgency": {
            "type": "score",
            "instructions": "Rate operational urgency from the evidence available now.",
            "criteria": [
                "Routine: no active material impact.",
                "Elevated: meaningful impact with a workaround or narrow scope.",
                "Urgent: active severe impact, broad scope, or no viable workaround.",
            ],
        },
        "needs_human": {
            "type": "noul",
            "instructions": (
                "Does this ticket require human triage because the correct queue is materially "
                "ambiguous, the request crosses queues, or consequential evidence is missing?"
            ),
            "criteria": {
                "true": "Human judgment is needed before routing.",
                "false": "The primary queue is sufficiently clear for automatic routing.",
            },
        },
    }
)


PROFILE = Profile(
    id="ticket-router",
    title="Ticket router",
    description="Route support work, score urgency, and escalate uncertain tickets.",
    corpus_title="Ticket corpus",
    source_url="https://madewithjev.com/jev-use-cases",
    questions=TICKET_QUESTIONS,
    examples=(
        {
            "name": "Duplicate charge",
            "state": {
                "message": "I was charged twice for order A-104. Please refund the duplicate.",
                "customer": {"plan": "business"},
                "status": {"payments": "operational"},
            },
        },
        {
            "name": "Production outage",
            "state": {
                "message": "Every API request has returned 500 for 20 minutes; no workaround.",
                "customer": {"plan": "enterprise"},
                "status": {"api": "degraded"},
            },
        },
        {
            "name": "Mixed request",
            "state": {
                "message": "I cannot sign in, and I also need an invoice corrected.",
                "customer": {"plan": "starter"},
                "status": {},
            },
        },
    ),
    policy=ticket_policy,
)
