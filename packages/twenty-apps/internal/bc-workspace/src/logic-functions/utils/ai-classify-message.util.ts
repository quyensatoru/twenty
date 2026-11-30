import { type ApiClient } from '../../types/api-client';
import { type BcIssueRecord, type IssueEvidence } from '../../types/bc-records';
import {
  type ClassificationAction,
  decideClassificationAction,
  type IssueWriting,
  parseIssueWriting,
  parseMessageClassification,
} from '../../utils/automation-classification.util';
import {
  buildDecisionQuestions,
  decideFromDecisionAnswers,
  describeApp,
  isDecisionModel,
  readAppCandidates,
} from '../../utils/automation-decision.util';
import { isConfirmPicker } from '../../utils/customer-confirm.util';
import {
  buildCrispConversationUrl,
  CRISP_MESSAGE_SELECTION,
  type CrispMessageNode,
  readCrispConversation,
  readCrispMessage,
} from './automation-crisp.util';
import { acquireClientLock, releaseClientLock } from './automation-lock.util';
import {
  appendIssueEvidence,
  ensureIssueFollowUps,
  openClientIssue,
} from './issue-lifecycle.util';
import { listOpenIssues, readVipClient } from './client-store.util';
import { askClientToConfirm, type ConfirmPromptOutcome } from './customer-confirm-prompt.util';
import { generateJson, requestDecisions } from './gemini-api.util';
import { listAllRecords } from './list-all-records.util';
import { type GeminiSettings, readBcSettings } from './read-bc-settings.util';
import { BC_ISSUE_SELECTION } from './record-selections';

const CONTEXT_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 600;

const buildSystemPrompt = (appNames: string[], appCandidates: string[]): string =>
  [
    'You triage customer messages sent to the Business Consultant of a VIP client of Shopify apps.',
    'Reply with exactly one JSON object and nothing else:',
    '{"isIssue": boolean, "isHowTo": boolean, "matchesIssueId": string|null, "title": string, "classification": string, "appNames": string[], "summary": string, "confidence": number}',
    '- isIssue: true only when the LAST customer message reports a genuine defect, blocker, data problem, billing error or broken behavior.',
    '- isHowTo: true when it is a setup, configuration or how-to question, a feature request, a thank-you or small talk. Those are never issues.',
    '- matchesIssueId: the id of an open issue below when the last message is about the same problem, otherwise null.',
    '- title: at most 8 words naming the problem. classification: a reusable 2 to 5 word topic.',
    appCandidates.length >= 2
      ? `- appNames: the one product the customer writes about, among: ${appCandidates.map((appName) => `${appName} (${describeApp(appName)})`).join('; ')}. Empty if unclear.`
      : `- appNames: affected products among ${appNames.length > 0 ? appNames.join(', ') : 'the products mentioned'}; empty if unclear.`,
    '- summary: one sentence of evidence. confidence: 0 to 1.',
    'Write title, classification and summary in English.',
  ].join('\n');

const formatMessage = (message: CrispMessageNode): string =>
  `[${(message.sentAt ?? '').slice(0, 16).replace('T', ' ')}] ${
    message.sender === 'OPERATOR' ? 'Support' : 'Customer'
  }: ${(message.text ?? '').trim().slice(0, MAX_MESSAGE_LENGTH)}`;

const buildUserPrompt = ({
  messages,
  openIssues,
}: {
  messages: CrispMessageNode[];
  openIssues: BcIssueRecord[];
}): string =>
  [
    'Open issues of this client:',
    openIssues.length === 0
      ? '(none)'
      : openIssues
          .map(
            (issue) =>
              `- id=${issue.id} | ${issue.title ?? ''} | ${issue.classification ?? ''} | apps: ${(issue.appNames ?? []).join(', ')}`,
          )
          .join('\n'),
    '',
    'Conversation, oldest first; classify the LAST customer message:',
    messages.map(formatMessage).join('\n'),
  ].join('\n');

export type ClassificationOutcome =
  | 'skipped'
  | 'already-handled'
  | 'ignored'
  | 'appended'
  | 'opened'
  | 'deferred';

type ClassificationResult = {
  outcome: ClassificationOutcome;
  issueId?: string;
  prompt?: ConfirmPromptOutcome;
};

const findIssueHoldingMessage = async (
  client: ApiClient,
  vipClientId: string,
  messageId: string,
): Promise<BcIssueRecord | null> => {
  // Searched in memory: a LIKE filter on a JSON field is not something the
  // data API promises to support.
  const issues = await listAllRecords<BcIssueRecord>({
    client,
    pluralName: 'bcIssues',
    filter: { vipClientId: { eq: vipClientId } },
    selection: BC_ISSUE_SELECTION,
    orderBy: [{ createdAt: 'DescNullsLast' }],
    maxRecords: 500,
  });

  return (
    issues.find((issue) =>
      (Array.isArray(issue.evidence) ? issue.evidence : []).some(
        (item) => item.messageId === messageId,
      ),
    ) ?? null
  );
};

export const buildIssueLockName = (vipClientId: string): string => `issue:${vipClientId}`;

// Called from a queued job so a slow model never holds up the Crisp sync.
// Holding the client's issue lock keeps two messages classified at the same
// time from each opening an issue; the caller re-queues when it is taken.
export const classifyClientMessageLocked = async (input: {
  client: ApiClient;
  messageId: string;
  vipClientId: string;
}): Promise<ClassificationResult> => {
  const lockName = buildIssueLockName(input.vipClientId);
  const token = await acquireClientLock(lockName, 120_000);

  if (token === null) {
    return { outcome: 'deferred' };
  }

  try {
    return await classifyClientMessage(input);
  } finally {
    await releaseClientLock(lockName, token);
  }
};

// A retry finds the evidence it already stored and only finishes the steps
// that may not have run: the issue task, the timeline entry, the status.
export const classifyClientMessage = async ({
  client,
  messageId,
  vipClientId,
}: {
  client: ApiClient;
  messageId: string;
  vipClientId: string;
}): Promise<ClassificationResult> => {
  const [message, vipClient] = await Promise.all([
    readCrispMessage(client, messageId),
    readVipClient(client, vipClientId),
  ]);

  if (message === null || vipClient === null || message.conversationId === null) {
    return { outcome: 'skipped' };
  }

  const alreadyLinked = await findIssueHoldingMessage(client, vipClientId, messageId);

  if (alreadyLinked !== null) {
    if (alreadyLinked.status === 'OPEN') {
      await ensureIssueFollowUps({ client, issue: alreadyLinked, vipClient });
    }

    return { outcome: 'already-handled', issueId: alreadyLinked.id };
  }

  const [conversation, recentMessages, openIssues] = await Promise.all([
    readCrispConversation(client, message.conversationId),
    listAllRecords<CrispMessageNode>({
      client,
      pluralName: 'crispMessages',
      filter: {
        conversationId: { eq: message.conversationId },
        sentAt: { lte: message.sentAt ?? new Date().toISOString() },
      },
      selection: CRISP_MESSAGE_SELECTION,
      orderBy: [{ sentAt: 'DescNullsLast' }],
      maxRecords: CONTEXT_MESSAGES * 2,
    }),
    listOpenIssues(client, [vipClientId]),
  ]);

  const transcript = recentMessages
    .filter(
      (item) =>
        (item.text ?? '').trim().length > 0 &&
        !['note', 'event'].includes((item.messageType ?? '').toLowerCase()) &&
        !isConfirmPicker(item.messageType, item.content),
    )
    .slice(0, CONTEXT_MESSAGES)
    .reverse();
  const conversationAppName = conversation?.appName ?? null;
  const appNames = [
    ...new Set(
      [conversationAppName, ...openIssues.flatMap((issue) => issue.appNames ?? [])].filter(
        (name): name is string => typeof name === 'string' && name.length > 0,
      ),
    ),
  ];

  const settings = readBcSettings();
  const decision = await decideMessage({
    gemini: settings.gemini,
    transcript,
    openIssues,
    appNames,
    appCandidates: readAppCandidates(conversationAppName),
  });

  if (decision.action === 'IGNORE') {
    return { outcome: 'ignored' };
  }

  const evidence: IssueEvidence = {
    conversationId: message.conversationId,
    messageId: message.id,
    excerpt: (message.text ?? '').trim().slice(0, 500),
    sentAt: message.sentAt,
    url: conversation === null ? null : buildCrispConversationUrl(conversation),
  };

  if (decision.action === 'APPEND') {
    const issue = openIssues.find((candidate) => candidate.id === decision.matchesIssueId);

    if (issue === undefined) {
      return { outcome: 'ignored' };
    }

    await appendIssueEvidence({
      client,
      issue,
      evidence,
      appNames: readAffectedApps(conversationAppName, decision.appNames),
    });

    return { outcome: 'appended', issueId: issue.id };
  }

  const writing = await writeIssue({
    gemini: settings.gemini,
    transcript,
    fallbackExcerpt: evidence.excerpt,
  });
  const affectedApps = readAffectedApps(conversationAppName, decision.appNames);
  const { issue } = await openClientIssue({
    client,
    vipClient,
    title: writing.title,
    summary: writing.summary,
    classification: writing.classification,
    appNames: affectedApps,
    source: 'AI',
    confidence: decision.issueProbability,
    evidence: [evidence],
    detectedAt: message.sentAt ?? undefined,
  });

  const prompt = await askClientToConfirm({ client, issue, message, conversation });

  return { outcome: 'opened', issueId: issue.id, prompt };
};

// The Crisp session names the product; the model only overrides it between
// products sharing one website, or fills in when the chat has none.
const readAffectedApps = (
  conversationAppName: string | null,
  guessedAppNames: string[],
): string[] => {
  if (conversationAppName === null) {
    return guessedAppNames;
  }

  const candidates = readAppCandidates(conversationAppName);
  const guessed = guessedAppNames.find((appName) => candidates.includes(appName));

  return [guessed ?? conversationAppName];
};

type MessageDecision = {
  action: ClassificationAction;
  matchesIssueId: string | null;
  issueProbability: number;
  appNames: string[];
};

// A gemini-decision-* model answers fixed questions with probabilities; any
// other model gets the JSON triage prompt, so the gate can be switched by
// configuration if the decision model handles Vietnamese badly.
const decideMessage = async ({
  gemini,
  transcript,
  openIssues,
  appNames,
  appCandidates,
}: {
  gemini: GeminiSettings;
  transcript: CrispMessageNode[];
  openIssues: BcIssueRecord[];
  appNames: string[];
  appCandidates: string[];
}): Promise<MessageDecision> => {
  const knownIssueIds = openIssues.map((issue) => issue.id);

  if (isDecisionModel(gemini.decisionModel)) {
    const answers = await requestDecisions({
      gemini,
      input: transcript.map(formatMessage).join('\n'),
      questions: buildDecisionQuestions({ openIssues, appCandidates }),
    });

    const { appName, ...outcome } = decideFromDecisionAnswers({
      answers,
      threshold: gemini.issueThreshold,
      knownIssueIds,
    });

    return { ...outcome, appNames: appName === null ? [] : [appName] };
  }

  const reply = await generateJson({
    gemini,
    model: gemini.decisionModel,
    systemPrompt: buildSystemPrompt(appNames, appCandidates),
    userPrompt: buildUserPrompt({ messages: transcript, openIssues }),
  });
  const result = parseMessageClassification(reply, knownIssueIds);

  return {
    action: decideClassificationAction(result, gemini.issueThreshold),
    matchesIssueId: result?.matchesIssueId ?? null,
    issueProbability: result?.confidence ?? 0,
    appNames: result?.appNames ?? [],
  };
};

const buildWriterPrompt = (): string =>
  [
    'You write the record of a problem a customer of Shopify apps reported to their Business Consultant.',
    'Reply with exactly one JSON object and nothing else:',
    '{"title": string, "classification": string, "summary": string}',
    '- title: at most 8 words naming the problem in the LAST customer message.',
    '- classification: a reusable 2 to 5 word topic.',
    '- summary: one sentence of evidence.',
    'Write in English whatever language the customer used.',
  ].join('\n');

// A writer outage must not lose a detected issue: it opens with a generic
// title the BC can rename.
const writeIssue = async ({
  gemini,
  transcript,
  fallbackExcerpt,
}: {
  gemini: GeminiSettings;
  transcript: CrispMessageNode[];
  fallbackExcerpt: string;
}): Promise<IssueWriting> => {
  const fallback: IssueWriting = {
    title: 'Client issue',
    classification: null,
    summary: fallbackExcerpt.length > 0 ? fallbackExcerpt.slice(0, 300) : null,
  };

  try {
    const reply = await generateJson({
      gemini,
      model: gemini.writerModel,
      systemPrompt: buildWriterPrompt(),
      userPrompt: `Conversation, oldest first:\n${transcript.map(formatMessage).join('\n')}`,
    });

    return parseIssueWriting(reply) ?? fallback;
  } catch {
    return fallback;
  }
};
