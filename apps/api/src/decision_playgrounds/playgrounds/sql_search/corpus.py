import hashlib
import json

CORPUS_VERSION = "synthetic-tickets-v1"

# Authored scenarios, not independent benchmark observations.
SCENARIOS = [
    ("Two receipts", "I paid once but received two receipts and two settled charges.", "Payments"),
    (
        "Pending authorization",
        "One charge settled; the other is only pending. Is that normal?",
        "Payments",
    ),
    ("No duplicate", "I checked my statement. I was not charged twice after all.", "Payments"),
    (
        "Refund delay",
        "The duplicate payment was refunded, but the refund has not arrived.",
        "Payments",
    ),
    (
        "Separate purchases",
        "There are two charges because I placed two separate orders.",
        "Payments",
    ),
    (
        "Cancellation warning",
        "If these outages continue, I will cancel my subscription.",
        "Platform",
    ),
    ("Renewal", "We considered leaving last month, but the fix worked and we renewed.", "Platform"),
    (
        "Quoted cancellation",
        "Your help page says 'cancel your subscription'. I want to upgrade.",
        "Platform",
    ),
    ("Incident", "Every API request returns HTTP 500. Our checkout is unavailable.", "Platform"),
    (
        "Recovered incident",
        "The API was down yesterday. It works now; please share the incident report.",
        "Platform",
    ),
    (
        "Sign-in loop",
        "Signing in sends me back to the login page. I cannot access my account.",
        "Identity",
    ),
    (
        "Password reset",
        "How can I reset my password? I still have access to my account.",
        "Identity",
    ),
    (
        "Security concern",
        "An unfamiliar device signed in and changed my recovery email.",
        "Identity",
    ),
    (
        "Expected device",
        "The unfamiliar device was my new laptop. There is no unauthorized access.",
        "Identity",
    ),
    (
        "Service account",
        "Our service account token expires before the scheduled job finishes.",
        "Identity",
    ),
    (
        "Missing records",
        "Yesterday's imported records disappeared. We have no backup.",
        "Analytics",
    ),
    (
        "Empty filter",
        "The report looked empty because I selected the wrong date range.",
        "Analytics",
    ),
    (
        "Slow dashboard",
        "The dashboard takes five minutes to load for our weekly review.",
        "Analytics",
    ),
    ("Export request", "Can I export the dashboard to CSV? Nothing is broken.", "Analytics"),
    ("Incorrect total", "The dashboard total does not agree with our source ledger.", "Analytics"),
    (
        "Invite failure",
        "The invitation link is expired even when I open it immediately.",
        "Collaboration",
    ),
    (
        "Feature request",
        "Please add threaded comments. The existing comments work.",
        "Collaboration",
    ),
    (
        "Lost comments",
        "Comments vanished after saving. Other teammates see the same problem.",
        "Collaboration",
    ),
    (
        "Happy customer",
        "Thanks for fixing invitations. Our team is happy with the service.",
        "Collaboration",
    ),
    (
        "Unclear renewal",
        "We are reviewing our options for next year. Can you share your roadmap?",
        "Collaboration",
    ),
    (
        "Charge dispute",
        "Reverse this duplicate charge or I will dispute it with my bank.",
        "Payments",
    ),
    (
        "Trial cancellation",
        "I only signed up for the trial and want to cancel before billing starts.",
        "Payments",
    ),
    (
        "Documentation",
        "The example says requests may fail. Ours are working; please clarify.",
        "Platform",
    ),
    (
        "Conditional loss",
        "Could a failed import delete existing records? We have not run it yet.",
        "Analytics",
    ),
    (
        "Resolved login",
        "I could not log in earlier, but resetting my password fixed it.",
        "Identity",
    ),
]

PRODUCTS = [
    {"name": "Payments", "team": "Billing"},
    {"name": "Platform", "team": "Engineering"},
    {"name": "Identity", "team": "Security"},
    {"name": "Analytics", "team": "Data"},
    {"name": "Collaboration", "team": "Support"},
]

TICKETS = [
    {
        "id": group * len(SCENARIOS) + index + 1,
        "subject": subject,
        "body": f"Example workspace {group + 1}. {body}",
        "product": product,
        "status": ("open", "pending", "closed")[group % 3],
        "created_at": f"2026-09-{index + 1:02d}",
    }
    for group in range(5)
    for index, (subject, body, product) in enumerate(SCENARIOS)
]

CORPUS_HASH = hashlib.sha256(
    json.dumps(TICKETS, sort_keys=True, separators=(",", ":")).encode()
).hexdigest()

EXAMPLES = [
    {
        "title": "Explore the corpus (no model calls)",
        "sql": "SELECT id, subject, product, status FROM tickets ORDER BY id LIMIT 20;",
    },
    {
        "title": "Filter by meaning",
        "sql": (
            "SELECT id, subject, body FROM tickets\n"
            "WHERE product = 'Payments'\n"
            "  AND md1(body, 'The customer reports a duplicate charge.', 0.8)\n"
            "ORDER BY id LIMIT 20;"
        ),
    },
    {
        "title": "Rank by probability",
        "sql": (
            "SELECT id, subject,\n"
            "  md1_prob(body, 'The customer explicitly threatens to cancel "
            "their subscription.') AS probability\n"
            "FROM tickets ORDER BY probability DESC, id LIMIT 10;"
        ),
    },
    {
        "title": "Combine SQL joins and semantic decisions",
        "sql": (
            "SELECT p.team, count(*) AS tickets_at_risk\n"
            "FROM tickets t JOIN products p ON t.product = p.name\n"
            "WHERE t.status = 'open'\n"
            "  AND md1(t.body, 'The customer reports an ongoing problem.', 0.8)\n"
            "GROUP BY p.team ORDER BY tickets_at_risk DESC, p.team;"
        ),
    },
]
