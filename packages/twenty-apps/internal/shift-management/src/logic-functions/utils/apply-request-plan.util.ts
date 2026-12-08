import { type ApiClient } from '../../types/api-client';
import { type RequestPlan } from '../../types/request-plan';
import { type ShiftRow } from '../../types/shift-row';
import { type SegmentDraft } from '../../utils/plan-takeover-split.util';
import { createShift } from './create-shift.util';
import { notify } from './notify.util';
import { updateShiftRequest } from './update-shift-request.util';
import { updateShift } from './update-shift.util';
import { writeActivityLog } from './write-activity-log.util';

const isSameDraft = (row: ShiftRow, draft: SegmentDraft): boolean =>
  row.status !== 'CANCELLED' &&
  row.originShiftId === draft.originShiftId &&
  row.requestId === draft.requestId &&
  row.memberId === draft.memberId &&
  row.startTime === draft.startTime &&
  row.endTime === draft.endTime;

// No transaction: new rows first, then shift patches, then the request status.
// A run that fails midway leaves the request undecided; on a retry a piece
// already written is skipped here, and shift writes that already landed are
// detected by `readLandedApproval`. Notices go out once every write is done.
export const applyRequestPlan = async ({
  client,
  plan,
  existingRows,
  action,
  actorMemberId,
}: {
  client: ApiClient;
  plan: RequestPlan;
  existingRows: ShiftRow[];
  action: string;
  actorMemberId: string | null;
}): Promise<{ createdRows: ShiftRow[]; notificationFailureCount: number }> => {
  const createdRows: ShiftRow[] = [];

  // A held piece names the request that split the row, so it goes first: a
  // run that dies after it leaves a mark `readLandedApproval` can attribute.
  const orderedDrafts = [
    ...plan.creates.filter((draft) => draft.memberId !== null),
    ...plan.creates.filter((draft) => draft.memberId === null),
  ];

  for (const draft of orderedDrafts) {
    if (existingRows.some((row) => isSameDraft(row, draft))) {
      continue;
    }

    const created = await createShift(client, draft);

    createdRows.push(created);
    await writeActivityLog(client, {
      actorMemberId,
      action,
      entity: 'shift',
      entityId: created.id,
      summary: `Created ${draft.status === 'UPCOMING' ? 'a takeover' : 'an open piece'} ${draft.name} ${draft.startTime}-${draft.endTime}`,
      oldValue: {},
      newValue: { ...draft },
    });
  }

  const orderedPatches = [
    ...plan.patches.filter((patch) => patch.entity === 'shift'),
    ...plan.patches.filter((patch) => patch.entity === 'shiftRequest'),
  ];

  for (const patch of orderedPatches) {
    if (patch.entity === 'shift') {
      await updateShift(client, patch.id, patch.data);
    } else {
      await updateShiftRequest(client, patch.id, patch.data);
    }

    await writeActivityLog(client, {
      actorMemberId,
      action,
      entity: patch.entity,
      entityId: patch.id,
      summary: patch.summary,
      oldValue: patch.oldValue,
      newValue: patch.data,
    });
  }

  const outcomes = await Promise.allSettled(
    plan.notifications.map((notification) => notify(client, notification)),
  );

  return {
    createdRows,
    notificationFailureCount: outcomes.filter(
      (outcome) => outcome.status === 'rejected',
    ).length,
  };
};
