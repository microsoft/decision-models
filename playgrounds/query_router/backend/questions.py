from typing import Any

REQUIREMENT_CRITERIA = {
    "editFileInPlace": "The user's own stored file must itself end up changed.",
    "verifyAndFix": (
        "Correctness depends on how the output renders or computes, and the user expects it "
        "checked and corrected before delivery."
    ),
    "extendedExecution": (
        "Working files, intermediate results, or execution checkpoints must persist so the task "
        "can resume in a later turn or session without rebuilding completed work."
    ),
    "recurringOrTriggered": (
        "The work must start again later on its own, on a repeating schedule or when some future "
        "event occurs, without the user asking again."
    ),
    "exhaustiveSweep": (
        "The user points at a container of unknown size and the work must continue until it is "
        "exhausted."
    ),
    "multiDeliverable": "Two or more distinct finished outputs are required together.",
    "signedInBrowser": "A website must be used while signed in as the user.",
    "authorSkill": "A reusable skill or plugin must be created, edited, packaged, or shared.",
    "none": "None of the above.",
}

REQUIREMENT_INSTRUCTIONS = (
    "Identify which operation below the user's required outcome depends on. Classify the task, not "
    "the current availability of a harness; the routing code checks capability support. Ask one "
    "question: does the outcome the user asked for depend on it? Not whether a system might use "
    "it. Not whether it would be a good idea. If the user did not ask for it, it is not a "
    "requirement. "
    "When several requirements apply, select the first applicable entry in the ordered list below. "
    "This is a fixed tie-break, not a severity ranking: editFileInPlace > verifyAndFix > "
    "extendedExecution > recurringOrTriggered > exhaustiveSweep > multiDeliverable > "
    "signedInBrowser > authorSkill. Do not emit a list or invent a combined requirement. Never "
    "choose a requirement merely because the request involves: creating a document, deck, "
    "spreadsheet or PDF; editing an attached file; writing or running code; searching mail, chats, "
    "files, meetings or the web; drafting, summarizing or translating; generating images; "
    "research, however deep or however many sources; sending mail, posting, or creating events; "
    "building or publishing an agent; booking a meeting or setting a reminder; or a task being "
    "long, hard, important, or covering many topics."
)

BREADTH_INSTRUCTIONS = (
    "Count the evidence that must be retrieved beyond the information already provided in the "
    "conversation. Compute places x things, then return ONE integer label: 0 through 9 for an "
    "exact breadth in that range, or 10 for any breadth of 10 or more. Label 10 is the overflow "
    "bucket; never return a label above 10. This is an estimate of "
    "evidence breadth, not a literal tool-call count. Do not choose a harness or apply a routing "
    "threshold. Breadth never changes complexity. Rate complexity from part 2 alone: a single "
    "lookup is still simple when the task is simple, such as translating a linked page or finding "
    "one figure, and a task that needs no retrieval can still be complex. places: the number of "
    "DISTINCT source classes needed: mail, Teams chats, calendar, files, meeting transcripts, web "
    "(public or signed-in websites), and the org directory. Count each class once. OneDrive and "
    "SharePoint documents are both files; eight documents are not eight places. Count explicitly "
    "requested sources and sources necessarily implied by the request or context. Do not assume "
    "every available source is needed just because a task is meeting prep, onboarding, or another "
    "broad category. things: distinct questions or categories of evidence that must be retrieved "
    "or extracted from those sources. Do not count source names, output headings, writing steps, "
    "or paraphrases as additional targets. When the user explicitly requires M categories for "
    "EACH of N items, count N x M targets. An AGGREGATE question across a set does not multiply: "
    "asking what recurs across 4 meetings is one question per category, not one per meeting. Do "
    "not guess the number of documents or records in an unknown-size collection; count its "
    "requested evidence categories once. Exhaustiveness is represented by exhaustiveSweep, not "
    "by an invented size. Return 0 only when no external evidence is needed: all required facts "
    "are already provided, or the answer can be composed from general knowledge. An attachment "
    "does NOT force zero: if comparison with current web data or another stored source is "
    "required, count the evidence still to be retrieved. A writing request does NOT force zero: "
    "if a memo "
    "needs facts from a policy, email or other source, count those facts, not the memo's headings. "
    "Merely opening a target file to apply a specified edit does not add evidence targets. Count "
    "any separate factual lookup needed to determine the edit. Never return zero just because a "
    "harness requirement has already been found. For work that will run later on a schedule or "
    "trigger, count only what this turn must retrieve to set it up, not what each future run will "
    "retrieve. Worked counts: - Write a memo with rationale, scope, timeline and next steps, using "
    "only the supplied facts -> places 0, things 0 -> breadth 0. - Retrieve the current booking "
    "policy from SharePoint and write a memo -> places 1 (files), things 1 (the policy) -> breadth "
    "1. - Compare the attached sales figures with the latest GDP growth rate online -> places 1 "
    "(web), things 1 (the current rate) -> breadth 1. - Search calendar and files for attendees, "
    "agenda, pre-reads and prior actions -> places 2 (calendar, files), things 4 -> breadth 8. - "
    "Retrieve the last 8 reports, comparing 4 metric areas in each -> places 1 (files), things 8 x "
    "4 = 32 -> breadth 32 -> label 10. - Across the last 4 meetings, what risks kept recurring "
    "and what is "
    "still unresolved -> places 1 (transcripts), things 2 -> breadth 2. An aggregate question does "
    "not multiply by the number of items scanned. - Read every file in a folder and extract "
    "commitments; the file count is unknown -> places 1 (files), things 1 (commitments) -> breadth "
    "1; harness_requirement is exhaustiveSweep, not none. - Search calendar, mail, chats, files "
    "and transcripts for handoffs, decisions and meetings to move -> places 5, things 3 -> breadth "
    "15 -> label 10. MULTI-TURN: count only what still has to be retrieved for THIS turn. "
    "Evidence already "
    "gathered earlier in the conversation counts as already provided, so it does not count again. "
    "A follow-up that reworks, filters, reformats or asks about material already retrieved is "
    "breadth 0, however wide the earlier turn was. A follow-up that opens a new question needing "
    "new sources is counted normally."
)

BREADTH_CRITERIA = {
    "0": "0: no external evidence must be retrieved.",
    **{
        str(value): f"{value}: places multiplied by things equals exactly {value}."
        for value in range(1, 10)
    },
    "10": "10 or more: places multiplied by things is at least 10.",
}

DEFAULT_QUESTIONS: dict[str, dict[str, Any]] = {
    "requirement": {
        "type": "choice",
        "instructions": REQUIREMENT_INSTRUCTIONS,
        "criteria": REQUIREMENT_CRITERIA,
    },
    "breadth": {
        "type": "choice",
        "instructions": BREADTH_INSTRUCTIONS,
        "criteria": BREADTH_CRITERIA,
    },
}
