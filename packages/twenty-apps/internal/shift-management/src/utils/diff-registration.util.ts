import { type DesiredSlot } from '../types/desired-slot';
import { type RegistrationShiftRow } from '../types/registration-shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { isLateCancel } from './is-late-cancel.util';
import {
  buildRowSlotKey,
  buildSlotKey,
  isActiveAssignment,
  readRowMinutes,
} from './registration-rows.util';

export type RegistrationDiff = {
  creates: DesiredSlot[];
  cancels: { row: RegistrationShiftRow; isLateCancel: boolean }[];
  // Fewer hours on a saved variable-length row; it loses hours like a cancel.
  shrinks: {
    row: RegistrationShiftRow;
    hours: number;
    isLateCancel: boolean;
  }[];
  grows: { row: RegistrationShiftRow; hours: number }[];
};

const MINUTES_PER_HOUR = 60;

// `currentRows` are the member's own rows the registration may touch; the
// validator has already refused anything it may not. A saved row that the
// desired list leaves out is cancelled, never deleted. Only the holder's own
// drop can be a late cancel: a manager's removal counts against nobody.
export const diffRegistration = ({
  currentRows,
  desired,
  now,
  settings,
  actorMemberId,
}: {
  currentRows: RegistrationShiftRow[];
  desired: DesiredSlot[];
  now: Date;
  settings: Pick<ShiftSettings, 'lateCancelHours'>;
  actorMemberId: string;
}): RegistrationDiff => {
  const isLateDrop = (row: RegistrationShiftRow): boolean =>
    row.memberId === actorMemberId &&
    isLateCancel({
      startsAt: row.startsAt,
      now,
      lateCancelHours: settings.lateCancelHours,
    });
  const desiredByKey = new Map<string, DesiredSlot>();

  for (const slot of desired) {
    const key = buildSlotKey(slot.templateId, slot.date);

    if (!desiredByKey.has(key)) {
      desiredByKey.set(key, slot);
    }
  }

  const rowsByKey = new Map<string, RegistrationShiftRow[]>();

  for (const row of currentRows.filter(isActiveAssignment)) {
    const key = buildRowSlotKey(row);

    rowsByKey.set(key, [...(rowsByKey.get(key) ?? []), row]);
  }

  const diff: RegistrationDiff = {
    creates: [...desiredByKey.entries()]
      .filter(([key]) => !rowsByKey.has(key))
      .map(([, slot]) => slot),
    cancels: [],
    shrinks: [],
    grows: [],
  };

  for (const [key, rows] of rowsByKey) {
    const slot = desiredByKey.get(key);

    if (slot === undefined) {
      for (const row of rows) {
        diff.cancels.push({ row, isLateCancel: isLateDrop(row) });
      }

      continue;
    }

    const [primaryRow] = rows;

    if (slot.hours === undefined) {
      continue;
    }

    const desiredMinutes = slot.hours * MINUTES_PER_HOUR;
    const currentMinutes = readRowMinutes(primaryRow);

    if (desiredMinutes < currentMinutes) {
      diff.shrinks.push({
        row: primaryRow,
        hours: slot.hours,
        isLateCancel: isLateDrop(primaryRow),
      });
    } else if (desiredMinutes > currentMinutes) {
      diff.grows.push({ row: primaryRow, hours: slot.hours });
    }
  }

  return diff;
};
