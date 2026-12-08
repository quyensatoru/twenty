import { SHIFT_REQUEST_TYPE_OPTIONS } from '../constants/shift-request-type-options';
import { type ShiftRow } from '../types/shift-row';
import { formatIctDateTime } from './format-ict-date-time.util';

const NAME_SEPARATOR = ' · ';
const UNKNOWN_MEMBER_NAME = 'Unknown member';

// What a record page and a relation chip show as the title of rows that have
// no natural name of their own.

export const readMemberLabel = (memberName: string | null): string =>
  memberName ?? UNKNOWN_MEMBER_NAME;

export const buildMonthlyTimesheetName = ({
  memberName,
  month,
}: {
  memberName: string | null;
  month: string;
}): string => [readMemberLabel(memberName), month].join(NAME_SEPARATOR);

export const buildWeekSubmissionName = ({
  memberName,
  weekStart,
}: {
  memberName: string | null;
  weekStart: string;
}): string =>
  [readMemberLabel(memberName), `week ${weekStart}`].join(NAME_SEPARATOR);

export const buildShiftRequestName = ({
  requestType,
  requesterName,
  shift,
}: {
  requestType: string;
  requesterName: string | null;
  shift: Pick<ShiftRow, 'date' | 'templateCode' | 'templateName'>;
}): string => {
  const typeLabel =
    SHIFT_REQUEST_TYPE_OPTIONS.find((option) => option.value === requestType)
      ?.label ?? requestType;
  const shiftLabel = [shift.templateCode ?? shift.templateName, shift.date]
    .filter((part): part is string => part !== null)
    .join(' ');

  return [readMemberLabel(requesterName), typeLabel, shiftLabel].join(
    NAME_SEPARATOR,
  );
};

export const buildCrispResponseWaitName = ({
  appName,
  shopDomain,
  sessionId,
  customerMessageAt,
}: {
  appName: string | null;
  shopDomain: string | null;
  sessionId: string | null;
  customerMessageAt: string;
}): string =>
  [
    appName,
    shopDomain ?? sessionId,
    formatIctDateTime(new Date(customerMessageAt)),
  ]
    .filter((part): part is string => part !== null && part.length > 0)
    .join(NAME_SEPARATOR);
