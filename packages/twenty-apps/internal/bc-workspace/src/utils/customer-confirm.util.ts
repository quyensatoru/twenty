import {
  CUSTOMER_CONFIRM_PICKER_PREFIX,
  CUSTOMER_CONFIRM_PROMPT,
  CUSTOMER_CONFIRM_VALUE,
  CUSTOMER_DECLINE_VALUE,
} from '../constants/customer-confirm-prompt';
import { type CustomerConfirmation } from '../types/bc-records';

export type { CustomerConfirmation };

export type CustomerAnswer = Exclude<CustomerConfirmation, 'ASKED'>;

export type ConfirmPickerContent = {
  id: string;
  text: string;
  choices: { value: string; label: string; selected: boolean }[];
};

export const buildConfirmPickerContent = (issueId: string): ConfirmPickerContent => ({
  id: `${CUSTOMER_CONFIRM_PICKER_PREFIX}${issueId}`,
  text: CUSTOMER_CONFIRM_PROMPT.text,
  choices: [
    { value: CUSTOMER_CONFIRM_VALUE, label: CUSTOMER_CONFIRM_PROMPT.confirmLabel, selected: false },
    { value: CUSTOMER_DECLINE_VALUE, label: CUSTOMER_CONFIRM_PROMPT.declineLabel, selected: false },
  ],
});

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

export const readConfirmPickerIssueId = (content: unknown): string | null => {
  const id = asRecord(content)?.id;

  if (typeof id !== 'string' || !id.startsWith(CUSTOMER_CONFIRM_PICKER_PREFIX)) {
    return null;
  }

  const issueId = id.slice(CUSTOMER_CONFIRM_PICKER_PREFIX.length).trim();

  return issueId.length > 0 ? issueId : null;
};

export const isConfirmPicker = (messageType: string | null, content: unknown): boolean =>
  (messageType ?? '').toLowerCase() === 'picker' && readConfirmPickerIssueId(content) !== null;

export const readConfirmPickerAnswer = (content: unknown): CustomerAnswer | null => {
  const choices = asRecord(content)?.choices;

  if (!Array.isArray(choices)) {
    return null;
  }

  const selected = choices
    .map(asRecord)
    .find((choice) => choice !== null && choice.selected === true);

  switch (selected?.value) {
    case CUSTOMER_CONFIRM_VALUE:
      return 'CONFIRMED';
    case CUSTOMER_DECLINE_VALUE:
      return 'DECLINED';
    default:
      return null;
  }
};

export type PromptSkipReason =
  | 'disabled'
  | 'crisp-not-configured'
  | 'already-asked'
  | 'message-too-old'
  | 'already-answered-in-chat'
  | 'cooldown';

export const decidePromptEligibility = ({
  isEnabled,
  isCrispConfigured,
  alreadyAsked,
  messageSentAt,
  maxAgeMinutes,
  hasLaterOperatorMessage,
  lastPromptAt,
  cooldownHours,
  now = Date.now(),
}: {
  isEnabled: boolean;
  isCrispConfigured: boolean;
  alreadyAsked: boolean;
  messageSentAt: string | null;
  maxAgeMinutes: number;
  hasLaterOperatorMessage: boolean;
  lastPromptAt: string | null;
  cooldownHours: number;
  now?: number;
}): { shouldSend: true } | { shouldSend: false; reason: PromptSkipReason } => {
  if (!isEnabled) {
    return { shouldSend: false, reason: 'disabled' };
  }

  if (!isCrispConfigured) {
    return { shouldSend: false, reason: 'crisp-not-configured' };
  }

  if (alreadyAsked) {
    return { shouldSend: false, reason: 'already-asked' };
  }

  const sentAt = messageSentAt === null ? Number.NaN : Date.parse(messageSentAt);

  if (!Number.isFinite(sentAt) || now - sentAt > maxAgeMinutes * 60_000) {
    return { shouldSend: false, reason: 'message-too-old' };
  }

  // Someone is already talking to the client; a bot prompt would read as if
  // nobody noticed.
  if (hasLaterOperatorMessage) {
    return { shouldSend: false, reason: 'already-answered-in-chat' };
  }

  const lastPrompt = lastPromptAt === null ? Number.NaN : Date.parse(lastPromptAt);

  if (Number.isFinite(lastPrompt) && now - lastPrompt < cooldownHours * 3_600_000) {
    return { shouldSend: false, reason: 'cooldown' };
  }

  return { shouldSend: true };
};
