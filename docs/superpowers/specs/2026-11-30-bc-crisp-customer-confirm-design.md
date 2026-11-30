# BC Workspace: Gemini issue detection with customer confirmation in Crisp

Date: 2026-11-30. App: `packages/twenty-apps/internal/bc-workspace`.

## Why

BC Workspace already turns VIP clients' Crisp messages into `bcIssue` + `bcTask`
(`on-crisp-message-created` -> `classify-message-job`), but on production it never
runs: it calls Twenty's `/rest/ai/generate-text`, which needs an AI provider and the
AI permission that prod does not have. The user wants:

1. A cheap, fast model to decide "is this something the BC must handle" (Google
   Gemini Decision 1), with Gemini configured inside the app itself.
2. The customer to confirm in the Crisp chat that they want it passed to their BC,
   so the BC knows which issues the customer really cares about.

## Goals

- Detection runs on prod with only BC Workspace app variables (Gemini key, Crisp
  plugin credentials). No dependency on Twenty's AI provider config.
- AI keeps opening the issue + task on its own (runs in parallel with the customer
  prompt, decided by the user). The customer's answer raises priority and flags it.
- Cost stays around $0.0002 per classified message.

## Non-goals

- No change to which messages are considered (VIP clients only, client messages
  from the last 3 days, as today).
- No customer prompt for manual issues, for messages appended to an open issue, or
  for non-VIP chats.
- No change to customer-support app code. Picker storage and `message:updated`
  handling already exist there.

## Anti-goals

- Bothering customers: a prompt arriving hours late, twice for one problem, or
  repeatedly in one chat.
- A BC prompt echo being counted as BC contact (it must not touch
  `lastBcContactAt`, the no-reply wait, or upsell attribution).
- Losing an issue because Gemini or Crisp is down. The issue + task must exist even
  if the prompt cannot be sent.

## Approaches considered

- **Who sends the prompt to Crisp.**
  - A (chosen by the user): BC Workspace calls Crisp itself with its own copy of
    the plugin credentials. BC logic stays in one app; the token is configured
    twice.
  - B: customer-support listens to `bcIssue.created` and sends it. One token, but
    the two apps would depend on each other both ways.
- **Model.**
  - Chosen: Gemini Decision 1 (`gemini-decision-1`) as the gate, plus
    `gemini-2.5-flash-lite` only for positives, to write title/summary. Decision 1
    returns probabilities and cannot write text.
  - Flash-lite alone for everything: simpler, about the same price, slower, and it
    returns free-form JSON that must be parsed.
  - Twenty `/rest/ai/generate-text`: rejected because it is the reason prod does
    not run today, and Decision 1 is not in Twenty's model registry.

## Design

### Configuration (application variables in `application.config.ts`)

| Variable | Default | Notes |
|---|---|---|
| `BC_GEMINI_BASE_URL` | empty | Kong Gemini gateway; requests go to `<url>/v1beta/...` |
| `BC_GEMINI_API_KEY` | empty | Kong key, sent as `Authorization: Bearer`; detection is off while URL or key is empty |
| `BC_AI_DECISION_MODEL` | `gemini-decision-1` | |
| `BC_AI_WRITER_MODEL` | `gemini-2.5-flash-lite` | thinking off |
| `BC_AI_ISSUE_THRESHOLD` | `0.7` | min yes-probability to open an issue |
| `BC_CRISP_PLUGIN_IDENTIFIER` | empty | same plugin as customer-support |
| `BC_CRISP_PLUGIN_KEY` | empty | secret |
| `BC_CUSTOMER_CONFIRM_ENABLED` | `false` | kill switch for the Crisp prompt |
| `BC_CUSTOMER_CONFIRM_COOLDOWN_HOURS` | `6` | per conversation |
| `BC_CUSTOMER_CONFIRM_MAX_AGE_MINUTES` | `30` | skip the prompt if the customer message is older |

`BC_AI_ISSUE_DETECTION_ENABLED` stays as the master switch. Settings > Integrations
shows whether the Gemini key and Crisp credentials are set (same style as
`isSecretSet`), never the values.

### Classification (`classify-message-job`, same lock / retry / idempotency as today)

1. Build the same transcript (last 12 messages) and open-issue list as today.
2. **Gate: one Decision 1 call** to
   `POST <BC_GEMINI_BASE_URL>/v1beta/decisions` through the Kong gateway
   (`Authorization: Bearer <key>`, placeholder `x-goog-api-key`, as `@google/genai`
   does). Input is the transcript. Questions:
   - `needs_bc` (yes/no): does the LAST customer message report a defect, blocker,
     data problem, billing error or broken behavior?
   - `is_how_to` (yes/no): how-to / setup question, feature request, thanks, small
     talk?
   - `same_issue` (choice): one option per open issue (id -> title +
     classification), plus `other`. Skipped when there are no open issues.
   - `app` (choice), only when the chat's website serves two products
     (MIDA/FRAUD, BLOY/EU): picks between those two, each with a one-line
     product description. The session app (`crispConversation.appName`) is
     kept unless the pick reaches the threshold; single-product websites are
     never asked.
3. Decision:
   - `same_issue` != `other` with probability >= threshold -> APPEND (as today, no
     prompt).
   - else `needs_bc` >= threshold and `is_how_to` < 0.5 -> OPEN.
   - else IGNORE.
4. **Writer, OPEN only:** one `generateContent` call to the writer model with JSON
   output: `title` (<= 8 words), `classification` (2-5 words), `summary` (one
   sentence), in English, same rules as today's prompt. If the writer fails, open
   with title "Client issue" and the message excerpt as summary, so a writer outage
   never drops an issue.
5. `confidence` on the issue = `needs_bc` probability.
6. The existing parse/decide utils (`automation-classification.util.ts`) are
   replaced by pure functions mapping a Decision 1 response to the action. These
   functions get unit tests.
7. The `/rest/ai/generate-text` path is removed (builder's call: one path, since
   prod never ran the old one).
8. If `BC_AI_DECISION_MODEL` is not a `gemini-decision-*` model, the gate uses the
   existing JSON triage prompt on that model instead, so the fallback after the
   pre-check is a configuration change.

### Issue / task changes

- New `bcIssue` fields:
  - `customerConfirmation`: SELECT with values `ASKED`, `CONFIRMED`, `DECLINED`.
    Null means not asked.
  - `customerConfirmationAt`: DATE_TIME.
- `ensureIssueFollowUps`: an AI-opened issue gets a **MEDIUM** task. Manual issues
  keep HIGH.
- Customer answers:
  - CONFIRMED: issue gets `customerConfirmation = CONFIRMED` and a history entry.
    The task goes to HIGH (reopened if the BC closed it while the issue is still
    open), with a note "Customer confirmed in Crisp". Timeline activity
    `ISSUE_UPDATED`: "Client confirmed the issue in Crisp".
  - DECLINED: `customerConfirmation = DECLINED`. Task stays MEDIUM, issue stays
    OPEN (the BC decides), plus a timeline note.
- UI (bc-tasks front component, task row + detail, and the issue in client
  detail): a badge "Khách đã xác nhận" / "Khách nói không cần" / "Đang chờ khách
  xác nhận". The task list can filter by "Khách đã xác nhận". Vietnamese labels
  through the app's locales, like the rest of the app.

### Sending the prompt (after OPEN, inside the same job, after the issue + task exist)

Send only if all of these hold, else leave `customerConfirmation` null:

- confirm is enabled and the Crisp credentials are set;
- the customer message is <= `MAX_AGE_MINUTES` old (so queue retries or deferrals
  never send a late prompt);
- no prompt was sent in this conversation within the cooldown (kv key
  `bc-confirm-cooldown:<conversationId>` holding the send time);
- the issue has not been asked yet (idempotent on retry).

Crisp call: `POST /v1/website/{websiteId}/conversation/{sessionId}/message`, tier
`plugin`:

```json
{
  "type": "picker", "from": "operator", "origin": "chat",
  "fingerprint": <random int>,
  "user": { "type": "website", "nickname": "Customer Success" },
  "content": {
    "id": "bc-confirm:<issueId>",
    "text": "It looks like you're running into a problem. Would you like us to pass this to your dedicated consultant?",
    "choices": [
      { "value": "confirm", "label": "Yes, please", "selected": false },
      { "value": "decline", "label": "No, thanks", "selected": false }
    ]
  }
}
```

On success: set `customerConfirmation = ASKED`, `customerConfirmationAt = now`, and
the cooldown key. A Crisp error is logged and swallowed, so the issue + task stand.
The send is not retried, because a retry could send a second prompt.

The picker copy (text, labels, nickname) lives in one constants file. English,
because VIP clients are international Shopify merchants.

### Receiving the answer

- customer-support already stores the picker echo (`message:send`) as a
  `crispMessage` of `messageType = picker`. When the customer clicks, it updates
  that row's `content` and `text` on `message:updated`.
- `handleCrispMessage` (BC side) must ignore operator pickers whose `content.id`
  starts with `bc-confirm:`, so the echo never counts as BC contact.
  `CRISP_MESSAGE_SELECTION` adds `content`.
- New logic function `on-crisp-message-updated` (trigger
  `crispMessage.updated`): if `messageType = picker` and `content.id` starts with
  `bc-confirm:`, read the selected choice and apply CONFIRMED / DECLINED to that
  issue. Idempotent: an issue already CONFIRMED/DECLINED with the same answer is a
  no-op. A changed answer is applied, with a history entry.

## Rollout

1. Pre-check script (not shipped):
   - Run Decision 1 and flash-lite over a sample of recent dev/prod VIP chats with
     Vietnamese and English messages, read-only.
   - Report agreement and cases where they disagree.
   - The user decides the threshold, or falls back to flash-lite as the gate if
     Decision 1 handles Vietnamese badly.
2. User updates the Crisp plugin:
   - scope `website:conversation:messages` read + write;
   - `message:updated` web hook subscribed;
   - every website re-authorizes.
3. Apply on mida-dev with `BC_CUSTOMER_CONFIRM_ENABLED=false`. Verify detection
   opens issues with a MEDIUM task.
4. Turn confirm on, test on a Crisp conversation the team owns (never a real
   customer). Check that the picker shows, the click arrives through
   `message:updated`, the issue flags CONFIRMED, and the task goes HIGH.
5. Prod: set the variables, apply, then switch on.

## Calls made after the builder check

- The prompt is not a support answer: customer-support skips `bc-confirm:` pickers
  when it updates the conversation summary (`waitingSince`, `operatorName`), so the
  chat stays in the Support Inbox waiting queue. This is the one customer-support
  change.
- No prompt when any operator (support or BC) wrote after the client's message.
- An answer on a closed issue is only recorded (history + timeline). A changed
  answer is recorded; priority is never lowered.
- The Crisp plugin must be subscribed to `message:received` (operator messages
  arrive as that event) as well as `message:updated`.

## Risks / unknowns

- Decision 1 is new: v1beta, launched 2026-11-11, rate limits unpublished, strongest
  in English. Vietnamese quality is unknown until step 1.
- The exact REST field names of the Decisions API come from the docs page
  (https://aistudio.google.com/docs/decisions-api), not verified yet. The builder
  confirms them first.
- Unverified that Crisp fires `message:updated` when a visitor picks a choice.
  Step 4 confirms it. Fallback if it does not: also read `message:send` from the
  user with a picker answer.
- A customer offline when the prompt is sent may get it as an email notification
  where buttons do not work. Acceptable: the issue + task exist anyway.

## Left to the builder

- Exact file split, naming of the Gemini/Crisp request helpers, and the Decision 1
  request/response types.
- Badge styling and placement, following existing Twenty patterns in the app.
- Whether the pre-check script lives in `scripts/` or the scratchpad.
