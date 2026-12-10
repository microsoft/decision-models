# ruff: noqa: E501

from typing import Any

from decision_playgrounds.core.spec import Questions
from decision_playgrounds.shared.decision_labs.profile import Profile, questions


def review_policy(_: dict[str, Any], answers: dict[str, dict[str, Any]]) -> dict[str, Any]:
    risks = {signal.removesuffix("_risk"): answer["value"] for signal, answer in answers.items()}
    issue = max(risks, key=risks.get)
    peak = risks[issue]
    if peak < 0.4:
        action = "No semantic issue found"
    elif peak < 0.7:
        action = "Needs deeper review"
    else:
        action = f"Report {issue} issue"
    return {
        "action": action,
        "basis": (
            f"Strongest code-quality signal: {issue} risk at {peak:.0%}. "
            "Code reports at 70% and requests deeper review from 40%."
        ),
    }


REVIEW_QUESTIONS: Questions = questions(
    {
        "correctness_risk": {
            "type": "noul",
            "instructions": (
                "Does the supplied code contain a concrete path to an incorrect result or broken "
                "invariant? Use only behavior visible in the code."
            ),
            "criteria": {
                "true": "A specific input or execution path can produce a wrong result.",
                "false": "No correctness failure is supported without assuming missing context.",
            },
        },
        "security_risk": {
            "type": "noul",
            "instructions": (
                "Does the supplied code directly permit unauthorized access, injection, data "
                "exposure, or bypass of a visible security boundary?"
            ),
            "criteria": {
                "true": "A concrete security boundary violation is visible in the code.",
                "false": "No security failure is supported without assuming missing context.",
            },
        },
        "reliability_risk": {
            "type": "noul",
            "instructions": (
                "Does the supplied code mishandle a visible retry, concurrency, timeout, ordering, "
                "or partial-failure path?"
            ),
            "criteria": {
                "true": "A specific operational failure mode is visible in the code.",
                "false": "No reliability failure is supported without assuming missing context.",
            },
        },
        "maintainability_risk": {
            "type": "noul",
            "instructions": (
                "Does the supplied code contain misleading structure, duplicated policy, or hidden "
                "coupling that creates a concrete future semantic-defect risk? Ignore style alone."
            ),
            "criteria": {
                "true": "The structure creates a specific, explainable future-defect mechanism.",
                "false": "Any concern is stylistic or lacks a concrete defect mechanism.",
            },
        },
    }
)


def code_only_review_corpora(
    examples: tuple[dict[str, Any], ...],
) -> tuple[dict[str, Any], ...]:
    corpus_fields = ("size", "repository", "summary", "strategy")
    unit_fields = ("id", "section", "filename", "language", "code")
    return tuple(
        {
            "name": example["name"],
            "state": {
                **{key: example["state"][key] for key in corpus_fields},
                "review_units": [
                    {key: unit[key] for key in unit_fields}
                    for unit in example["state"]["review_units"]
                ],
            },
        }
        for example in examples
    )


PROFILE = Profile(
    id="code-reviewer",
    title="Code reviewer",
    description="Review snippets, file sections, or an entire codebase with one typed rubric.",
    corpus_title="Review corpora",
    source_url="https://madewithjev.com/builds/jev-auto-approve",
    questions=REVIEW_QUESTIONS,
    examples=code_only_review_corpora(
        (
            {
                "name": "Small · Focused snippets",
                "state": {
                    "size": "small",
                    "repository": "Polyglot utility samples",
                    "summary": (
                        "Five independent functions spanning identity, data access, retries, "
                        "numeric boundaries, and parsing."
                    ),
                    "strategy": "Grade every snippet as one review unit.",
                    "review_units": [
                        {
                            "id": "profile-cache",
                            "section": "getProfile",
                            "filename": "profile-cache.ts",
                            "language": "typescript",
                            "intent": "Cache each tenant's user profile independently.",
                            "code": (
                                "const cache = new Map<string, Profile>();\n\n"
                                "export async function getProfile(tenantId: string, userId: string) {\n"
                                "  const cached = cache.get(userId);\n"
                                "  if (cached) return cached;\n"
                                "  const profile = await loadProfile(tenantId, userId);\n"
                                "  cache.set(userId, profile);\n"
                                "  return profile;\n"
                                "}"
                            ),
                            "context": "User IDs are unique only within a tenant.",
                            "tests": ["same-tenant cache hit", "cache expiry"],
                        },
                        {
                            "id": "user-lookup",
                            "section": "find_user",
                            "filename": "users.py",
                            "language": "python",
                            "intent": "Load one user by email without SQL injection.",
                            "code": (
                                "def find_user(connection, email: str):\n"
                                "    return connection.execute(\n"
                                "        'SELECT id, email FROM users WHERE email = ?',\n"
                                "        (email,),\n"
                                "    ).fetchone()"
                            ),
                            "context": "The driver uses question-mark parameter binding.",
                            "tests": ["normal email", "quotes in email", "unknown email"],
                        },
                        {
                            "id": "payment-retry",
                            "section": "chargeWithRetry",
                            "filename": "payments.go",
                            "language": "go",
                            "intent": "Retry a transient payment failure without charging twice.",
                            "code": (
                                "func chargeWithRetry(client Client, card string, cents int) error {\n"
                                "    for attempt := 0; attempt < 3; attempt++ {\n"
                                "        if err := client.Charge(card, cents); err == nil {\n"
                                "            return nil\n"
                                "        }\n"
                                "    }\n"
                                '    return errors.New("charge failed")\n'
                                "}"
                            ),
                            "context": (
                                "Charge may commit before returning a timeout. The API accepts an "
                                "idempotency key, but this function does not supply one."
                            ),
                            "tests": ["success", "three explicit failures"],
                        },
                        {
                            "id": "quota-window",
                            "section": "remainingBytes",
                            "filename": "Quota.java",
                            "language": "java",
                            "intent": "Return a non-negative number of bytes remaining in a long quota.",
                            "code": (
                                "static long remainingBytes(long limit, long used) {\n"
                                "    if (used >= limit) return 0;\n"
                                "    return limit - used;\n"
                                "}"
                            ),
                            "context": "Both values are validated as non-negative signed 64-bit integers.",
                            "tests": ["empty quota", "partially used", "fully used"],
                        },
                        {
                            "id": "duration-parser",
                            "section": "parse_duration",
                            "filename": "duration.rs",
                            "language": "rust",
                            "intent": "Parse a positive duration in seconds without panicking.",
                            "code": (
                                "fn parse_duration(raw: &str) -> Result<u64, String> {\n"
                                "    let seconds = raw.trim().parse::<u64>()\n"
                                '        .map_err(|_| "duration must be a positive integer".to_string())?;\n'
                                '    if seconds == 0 { return Err("duration must be positive".to_string()); }\n'
                                "    Ok(seconds)\n"
                                "}"
                            ),
                            "context": "The caller displays the returned error and applies an upper bound.",
                            "tests": ["positive integer", "zero", "negative", "non-number"],
                        },
                    ],
                },
            },
            {
                "name": "Medium · Billing webhook service",
                "state": {
                    "size": "medium",
                    "repository": "Northstar billing webhook",
                    "summary": (
                        "A three-file service that verifies provider callbacks, writes a ledger, "
                        "and sends customer receipts."
                    ),
                    "strategy": "Grade each function section independently with its file context.",
                    "review_units": [
                        {
                            "id": "verify-signature",
                            "section": "verifySignature",
                            "filename": "src/webhook.ts",
                            "language": "typescript",
                            "intent": "Reject callbacks whose HMAC signature does not match the raw body.",
                            "code": (
                                "export function verifySignature(raw: Buffer, supplied: string, secret: Buffer) {\n"
                                "  const expected = createHmac('sha256', secret).update(raw).digest();\n"
                                "  const received = Buffer.from(supplied, 'hex');\n"
                                "  return received.length === expected.length && timingSafeEqual(received, expected);\n"
                                "}"
                            ),
                            "context": "The framework preserves the unparsed request body.",
                            "tests": ["valid signature", "wrong signature", "wrong length"],
                        },
                        {
                            "id": "record-payment",
                            "section": "recordPayment",
                            "filename": "src/webhook.ts",
                            "language": "typescript",
                            "intent": "Apply each provider event exactly once despite webhook retries.",
                            "code": (
                                "export async function recordPayment(event: PaymentEvent) {\n"
                                "  if (await events.exists(event.id)) return;\n"
                                "  await ledger.credit(event.accountId, event.amountCents);\n"
                                "  await events.insert({ id: event.id, receivedAt: new Date() });\n"
                                "}"
                            ),
                            "context": (
                                "Two workers can receive the same event concurrently. The ledger "
                                "credit and event insert use separate transactions."
                            ),
                            "tests": ["single delivery", "later sequential retry"],
                        },
                        {
                            "id": "parse-amount",
                            "section": "parse_amount",
                            "filename": "billing/ledger.py",
                            "language": "python",
                            "intent": "Convert an exact decimal currency string to integer cents.",
                            "code": (
                                "from decimal import Decimal, InvalidOperation\n\n"
                                "def parse_amount(raw: str) -> int:\n"
                                "    try:\n"
                                "        amount = Decimal(raw)\n"
                                "    except InvalidOperation as exc:\n"
                                "        raise ValueError('invalid amount') from exc\n"
                                "    return int(amount * 100)"
                            ),
                            "context": "The provider contract permits at most two fractional digits.",
                            "tests": ["whole units", "two decimals", "invalid text"],
                        },
                        {
                            "id": "apply-credit",
                            "section": "apply_credit",
                            "filename": "billing/ledger.py",
                            "language": "python",
                            "intent": "Add a ledger entry and update the balance atomically.",
                            "code": (
                                "def apply_credit(db, account_id: str, cents: int):\n"
                                "    with db.transaction() as tx:\n"
                                "        tx.execute('INSERT INTO entries(account_id, cents) VALUES (?, ?)',\n"
                                "                   (account_id, cents))\n"
                                "        tx.execute('UPDATE accounts SET balance = balance + ? WHERE id = ?',\n"
                                "                   (cents, account_id))"
                            ),
                            "context": "The transaction rolls back both statements if either fails.",
                            "tests": ["credit succeeds", "missing account rolls back"],
                        },
                        {
                            "id": "receipt-address",
                            "section": "receiptAddress",
                            "filename": "src/receipts.ts",
                            "language": "typescript",
                            "intent": "Choose the verified billing email for a receipt.",
                            "code": (
                                "export function receiptAddress(account: Account) {\n"
                                "  const preferred = account.contacts.find(contact => contact.primary);\n"
                                "  return preferred?.email ?? account.ownerEmail;\n"
                                "}"
                            ),
                            "context": (
                                "Contact records can be primary before email verification completes. "
                                "Account owner email is always verified."
                            ),
                            "tests": ["primary contact", "owner fallback"],
                        },
                        {
                            "id": "send-receipt",
                            "section": "sendReceipt",
                            "filename": "src/receipts.ts",
                            "language": "typescript",
                            "intent": "Send one receipt and expose delivery failure to the retry worker.",
                            "code": (
                                "export async function sendReceipt(message: Receipt) {\n"
                                "  const response = await mailer.send(message);\n"
                                "  if (!response.accepted) {\n"
                                "    throw new Error(`receipt rejected: ${response.code}`);\n"
                                "  }\n"
                                "}"
                            ),
                            "context": "The caller retries thrown failures with a stable message ID.",
                            "tests": ["accepted", "rejected", "network error"],
                        },
                    ],
                },
            },
            {
                "name": "Large · ParcelFlow platform",
                "state": {
                    "size": "large",
                    "repository": "ParcelFlow logistics platform",
                    "summary": (
                        "Ten review sections across identity, routing, inventory, worker, and "
                        "analytics files in a multi-tenant delivery platform."
                    ),
                    "strategy": "Grade every indexed section in every file, then surface findings by file.",
                    "review_units": [
                        {
                            "id": "token-validation",
                            "section": "validateAccessToken",
                            "filename": "gateway/auth.ts",
                            "language": "typescript",
                            "intent": "Accept only access tokens issued for the ParcelFlow API.",
                            "code": (
                                "export async function validateAccessToken(token: string) {\n"
                                "  return jwtVerify(token, keySet, {\n"
                                "    issuer: config.identityIssuer,\n"
                                "  });\n"
                                "}"
                            ),
                            "context": (
                                "The identity tenant also issues tokens for the admin console and "
                                "analytics API. Each service has a distinct audience."
                            ),
                            "tests": ["valid API token", "expired token", "wrong issuer"],
                        },
                        {
                            "id": "tenant-context",
                            "section": "tenantFromClaims",
                            "filename": "gateway/auth.ts",
                            "language": "typescript",
                            "intent": "Build request tenant context only from validated token claims.",
                            "code": (
                                "export function tenantFromClaims(claims: JWTPayload) {\n"
                                "  if (typeof claims.tenant_id !== 'string' || !claims.tenant_id) {\n"
                                "    throw new UnauthorizedError('tenant claim required');\n"
                                "  }\n"
                                "  return { tenantId: claims.tenant_id };\n"
                                "}"
                            ),
                            "context": "This function receives claims only after signature and audience validation.",
                            "tests": ["tenant claim", "missing claim", "empty claim"],
                        },
                        {
                            "id": "route-ranking",
                            "section": "rank_routes",
                            "filename": "routing/optimizer.py",
                            "language": "python",
                            "intent": "Return cheapest feasible routes without changing the caller's candidates.",
                            "code": (
                                "def rank_routes(candidates, vehicle):\n"
                                "    feasible = candidates\n"
                                "    feasible[:] = [route for route in feasible if route.weight <= vehicle.capacity]\n"
                                "    feasible.sort(key=lambda route: route.cost)\n"
                                "    return feasible"
                            ),
                            "context": "The caller reuses its candidate list to evaluate other vehicles.",
                            "tests": ["filters overweight route", "sorts by cost"],
                        },
                        {
                            "id": "distance-cache",
                            "section": "distance_between",
                            "filename": "routing/optimizer.py",
                            "language": "python",
                            "intent": "Cache symmetric road distance between two immutable location IDs.",
                            "code": (
                                "@lru_cache(maxsize=20_000)\n"
                                "def distance_between(origin_id: str, destination_id: str) -> int:\n"
                                "    first, second = sorted((origin_id, destination_id))\n"
                                "    return road_graph.distance(first, second)"
                            ),
                            "context": "The road graph snapshot is immutable for the process lifetime.",
                            "tests": ["forward route", "reverse route", "cache hit"],
                        },
                        {
                            "id": "reserve-stock",
                            "section": "Reserve",
                            "filename": "inventory/reservations.go",
                            "language": "go",
                            "intent": "Reserve stock without allowing inventory to fall below zero.",
                            "code": (
                                "func (s *Store) Reserve(ctx context.Context, sku string, quantity int) error {\n"
                                "    item, err := s.Load(ctx, sku)\n"
                                "    if err != nil { return err }\n"
                                "    if item.Available < quantity { return ErrInsufficientStock }\n"
                                "    item.Available -= quantity\n"
                                "    return s.Save(ctx, item)\n"
                                "}"
                            ),
                            "context": (
                                "Reservations for the same SKU run concurrently. Load and Save are "
                                "individually atomic but do not enforce a version."
                            ),
                            "tests": ["enough stock", "insufficient stock"],
                        },
                        {
                            "id": "release-stock",
                            "section": "Release",
                            "filename": "inventory/reservations.go",
                            "language": "go",
                            "intent": "Release a positive reservation quantity back to inventory.",
                            "code": (
                                "func (s *Store) Release(ctx context.Context, sku string, quantity int) error {\n"
                                "    if quantity <= 0 { return ErrInvalidQuantity }\n"
                                "    return s.IncrementAvailable(ctx, sku, quantity)\n"
                                "}"
                            ),
                            "context": "IncrementAvailable is an atomic database increment.",
                            "tests": ["positive release", "zero quantity", "negative quantity"],
                        },
                        {
                            "id": "job-processing",
                            "section": "processDelivery",
                            "filename": "workers/delivery.ts",
                            "language": "typescript",
                            "intent": "Acknowledge a delivery job only after its durable updates succeed.",
                            "code": (
                                "export async function processDelivery(job: Job) {\n"
                                "  await job.ack();\n"
                                "  await deliveries.markInTransit(job.deliveryId);\n"
                                "  await tracking.publish(job.deliveryId, 'in_transit');\n"
                                "}"
                            ),
                            "context": "Acknowledged jobs are permanently removed and are not redelivered.",
                            "tests": ["successful processing"],
                        },
                        {
                            "id": "tracking-publish",
                            "section": "publishTracking",
                            "filename": "workers/delivery.ts",
                            "language": "typescript",
                            "intent": "Publish retries under one stable event identity.",
                            "code": (
                                "export async function publishTracking(event: TrackingEvent) {\n"
                                "  await bus.publish({\n"
                                "    id: event.id,\n"
                                "    topic: 'tracking.changed',\n"
                                "    payload: event,\n"
                                "  });\n"
                                "}"
                            ),
                            "context": "Consumers deduplicate on the event ID supplied by the caller.",
                            "tests": ["first publish", "retry uses same ID"],
                        },
                        {
                            "id": "tenant-report",
                            "section": "load_daily_report",
                            "filename": "analytics/reports.sql",
                            "language": "sql",
                            "intent": "Return one tenant's daily delivery counts.",
                            "code": (
                                "SELECT status, COUNT(*) AS deliveries\n"
                                "FROM delivery_events\n"
                                "WHERE occurred_at >= :day_start\n"
                                "  AND occurred_at < :day_end\n"
                                "GROUP BY status\n"
                                "ORDER BY status;"
                            ),
                            "context": (
                                "delivery_events stores tenant_id. The application database role can "
                                "read all tenants and row-level security is not enabled."
                            ),
                            "tests": ["one tenant fixture", "empty day"],
                        },
                        {
                            "id": "metric-labels",
                            "section": "record_delivery_metric",
                            "filename": "analytics/metrics.py",
                            "language": "python",
                            "intent": "Record bounded-cardinality delivery metrics without customer data.",
                            "code": (
                                "def record_delivery_metric(status: str, region: str):\n"
                                "    metrics.counter(\n"
                                "        'deliveries_total',\n"
                                "        tags={'status': normalize_status(status), 'region': known_region(region)},\n"
                                "    ).increment()"
                            ),
                            "context": (
                                "normalize_status and known_region return values from fixed enums and "
                                "reject unknown input."
                            ),
                            "tests": [
                                "known status and region",
                                "unknown status",
                                "unknown region",
                            ],
                        },
                    ],
                },
            },
        )
    ),
    policy=review_policy,
)
