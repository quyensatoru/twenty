import { type ApiClient } from '../../types/api-client';
import { type RegistrationShiftRow } from '../../types/registration-shift-row';
import { type SpecialDayRow } from '../../types/special-day-row';
import {
  buildRegistrationShift,
  buildResizedSegment,
} from '../../utils/build-registration-shift.util';
import {
  buildShiftLossNotification,
  type ShiftLoss,
} from '../../utils/build-shift-loss-notification.util';
import { type RegistrationDiff } from '../../utils/diff-registration.util';
import { type RegistrationTemplate } from '../../utils/registration-rows.util';
import { getScheduledMinutes } from '../../utils/shift-time.util';
import { createShift } from './create-shift.util';
import { notify, type NotifyInput } from './notify.util';
import { updateShift } from './update-shift.util';

const MINUTES_PER_HOUR = 60;

export type RegistrationChange = {
  action: string;
  rowId: string;
  summary: string;
  oldValue: Record<string, unknown>;
  newValue: Record<string, unknown>;
};

// Writes a validated diff one row at a time (a failure leaves a prefix that
// the next save diffs away). Each loss notice goes out right after its own
// write, under a key a retry repeats: a later failure must not lose it, since
// the next save finds nothing left to report. A manager's edits notify nobody.
export const applyRegistrationPlan = async ({
  client,
  plan,
  templatesById,
  holidays,
  memberId,
  memberName,
  actorMemberId,
  isManager,
  notifyManagers,
  now,
}: {
  client: ApiClient;
  plan: RegistrationDiff;
  templatesById: ReadonlyMap<string, RegistrationTemplate>;
  holidays: SpecialDayRow[];
  memberId: string;
  memberName: string | null;
  actorMemberId: string;
  isManager: boolean;
  // The "notify managers when a registered shift is cancelled" setting.
  notifyManagers: boolean;
  now: Date;
}): Promise<{
  changes: RegistrationChange[];
  notificationFailureCount: number;
}> => {
  const changes: RegistrationChange[] = [];
  let notificationFailureCount = 0;
  const isManagerChange = memberId !== actorMemberId;

  const sendLossNotices = async ({
    row,
    loss,
    isLateCancel,
    dedupeKey,
  }: {
    row: RegistrationShiftRow;
    loss: ShiftLoss;
    isLateCancel: boolean;
    dedupeKey: string;
  }) => {
    if (isManager) {
      return;
    }

    const text = buildShiftLossNotification({
      memberName,
      shift: row,
      loss,
      isLateCancel,
      now,
    });
    const common = { kind: 'SHIFT_CANCELLED', dedupeKey, actorMemberId };
    const notices: NotifyInput[] = [
      ...(notifyManagers
        ? [
            {
              ...common,
              ...text.managers,
              recipients: 'MANAGERS' as const,
              includeCtvGroup: false,
            },
          ]
        : []),
      ...(text.ctvGroup === null
        ? []
        : [
            {
              ...common,
              ...text.ctvGroup,
              recipients: [],
              includeCtvGroup: true,
            },
          ]),
    ];

    for (const notice of notices) {
      try {
        await notify(client, notice);
      } catch {
        notificationFailureCount += 1;
      }
    }
  };

  for (const slot of plan.creates) {
    const template = templatesById.get(slot.templateId);

    if (template === undefined) {
      continue;
    }

    const created = await createShift(
      client,
      buildRegistrationShift({
        template,
        date: slot.date,
        hours: slot.hours,
        memberId,
        source: memberId === actorMemberId ? 'SELF' : 'MANAGER',
        holidays,
        now,
      }),
    );

    changes.push({
      action: 'SHIFT_REGISTER',
      rowId: created.id,
      summary: `Registered ${created.name}`,
      oldValue: {},
      newValue: { startTime: created.startTime, endTime: created.endTime },
    });
  }

  for (const { row, hours } of plan.grows) {
    const resized = buildResizedSegment({
      date: row.date,
      startTime: row.startTime ?? '',
      hours,
    });
    // Growing back to the window that was saved before the first shrink
    // undoes that shrink; any other grow leaves its record alone.
    const restoresSavedWindow =
      row.previousEndTime !== null &&
      hours * MINUTES_PER_HOUR >=
        getScheduledMinutes(
          row.previousStartTime ?? row.startTime,
          row.previousEndTime,
        );

    await updateShift(client, row.id, {
      ...resized,
      ...(restoresSavedWindow
        ? {
            previousStartTime: null,
            previousEndTime: null,
            cancelledAt: null,
            cancelledById: null,
            isLateCancel: false,
          }
        : {}),
    });
    changes.push({
      action: 'SHIFT_EXTEND',
      rowId: row.id,
      summary: `Extended ${row.templateCode} ${row.date} to ${hours}h`,
      oldValue: { endTime: row.endTime },
      newValue: { endTime: resized.endTime },
    });
  }

  for (const { row, hours, isLateCancel } of plan.shrinks) {
    const resized = buildResizedSegment({
      date: row.date,
      startTime: row.startTime ?? '',
      hours,
    });

    const isFirstChange = row.previousEndTime === null;
    const isLate = row.isLateCancel || isLateCancel;

    await updateShift(client, row.id, {
      ...resized,
      ...(isFirstChange
        ? { previousStartTime: row.startTime, previousEndTime: row.endTime }
        : {}),
      cancelledAt: now.toISOString(),
      cancelledById: actorMemberId,
      isLateCancel: isLate,
    });
    changes.push({
      action: isManagerChange ? 'SHIFT_SHRINK_BY_MANAGER' : 'SHIFT_SHRINK',
      rowId: row.id,
      summary: `Shortened ${row.templateCode} ${row.date} to ${hours}h`,
      oldValue: { endTime: row.endTime },
      newValue: { endTime: resized.endTime, isLateCancel: isLate },
    });
    await sendLossNotices({
      row,
      loss: { kind: 'SHRUNK', newEndTime: resized.endTime },
      isLateCancel,
      dedupeKey: `shrink:${row.id}:${resized.endTime}`,
    });
  }

  for (const { row, isLateCancel } of plan.cancels) {
    const isLate = row.isLateCancel || isLateCancel;

    await updateShift(client, row.id, {
      status: 'CANCELLED',
      cancelledAt: now.toISOString(),
      cancelledById: actorMemberId,
      isLateCancel: isLate,
    });
    changes.push({
      action: isManagerChange ? 'SHIFT_CANCEL_BY_MANAGER' : 'SHIFT_CANCEL',
      rowId: row.id,
      summary: `Removed ${row.templateCode} ${row.date} from the registration`,
      oldValue: { status: row.status },
      newValue: { status: 'CANCELLED', isLateCancel: isLate },
    });
    await sendLossNotices({
      row,
      loss: { kind: 'CANCELLED' },
      isLateCancel,
      dedupeKey: `cancel:${row.id}`,
    });
  }

  return { changes, notificationFailureCount };
};
