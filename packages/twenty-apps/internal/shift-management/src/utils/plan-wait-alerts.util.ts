import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import { type ShiftSettings } from '../types/shift-settings';

const MILLISECONDS_PER_MINUTE = 60_000;
// A wait first seen long after it opened (a conversation imported with its
// history, a worker down for a day) is past alerting about.
const ALERT_MAX_AGE_MILLISECONDS = 24 * 60 * MILLISECONDS_PER_MINUTE;

export type WaitAlertCandidate = Pick<
  CrispResponseWaitRow,
  | 'id'
  | 'level'
  | 'endedAt'
  | 'customerMessageAt'
  | 'isOutsideShift'
  | 'ignoredAt'
  | 'alertSentAt'
>;

export type PlannedWaitAlert = { waitId: string; dedupeKey: string };

const buildWaitAlertDedupeKey = (waitId: string): string =>
  `crisp-wait-alert:${waitId}`;

// A customer still unanswered `verySlowReplyMinutes` after writing inside a
// shift alerts once. An outside-shift wait has nobody to alert.
export const planWaitAlerts = ({
  waits,
  now,
  settings,
}: {
  waits: WaitAlertCandidate[];
  now: Date;
  settings: Pick<ShiftSettings, 'verySlowReplyMinutes'>;
}): PlannedWaitAlert[] =>
  waits.flatMap((wait) => {
    if (
      wait.level !== 'PENDING' ||
      wait.endedAt !== null ||
      wait.customerMessageAt === null ||
      wait.isOutsideShift ||
      wait.ignoredAt !== null ||
      wait.alertSentAt !== null
    ) {
      return [];
    }

    const openedAt = Date.parse(wait.customerMessageAt);
    const alertAt =
      openedAt + settings.verySlowReplyMinutes * MILLISECONDS_PER_MINUTE;

    return now.getTime() >= alertAt &&
      now.getTime() - openedAt <= ALERT_MAX_AGE_MILLISECONDS
      ? [{ waitId: wait.id, dedupeKey: buildWaitAlertDedupeKey(wait.id) }]
      : [];
  });
