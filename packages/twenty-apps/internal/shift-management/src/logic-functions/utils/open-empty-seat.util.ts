import { SHIFT_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftRow } from '../../types/shift-row';
import {
  buildEmptySeatDraft,
  buildEmptySeatKeyPrefix,
} from '../../utils/list-empty-seat-rows.util';
import { countSlotSeats } from '../../utils/slot-seats.util';
import { createShift } from './create-shift.util';
import { fetchShiftTemplate } from './fetch-shift-template.util';
import {
  isGenerationKeyDeleted,
  listGenerationKeys,
} from './find-shift-generation-keys.util';
import { listShiftRequests } from './list-shift-requests.util';
import { listShiftsInRange } from './list-shifts-in-range.util';

const MAX_ATTEMPTS = 5;

const fetchLiveShiftByGenerationKey = async (
  client: ApiClient,
  generationKey: string,
): Promise<ShiftRow | null> => {
  const { shifts } = (await client.query({
    shifts: {
      __args: { filter: { generationKey: { eq: generationKey } }, first: 1 },
      edges: { node: SHIFT_SELECTION },
    },
  })) as { shifts: Connection<ShiftRow> };

  return shifts?.edges?.[0]?.node ?? null;
};

const readUsedIndexes = async (
  client: ApiClient,
  prefix: string,
): Promise<Set<number>> =>
  new Set(
    (await listGenerationKeys(client, prefix)).map((key) =>
      Number(key.slice(prefix.length)),
    ),
  );

// Whether the claimant may take another seat of the slot after a rival opened
// the one they aimed for: a seat is still unaccounted for, and the claimant
// holds none yet, by a row or a pending claim. A claimant who does (the same
// CS submitting twice) goes on with the row already there instead.
const canTakeNextSeat = async ({
  client,
  shiftTemplateId,
  date,
  claimantId,
}: {
  client: ApiClient;
  shiftTemplateId: string;
  date: string;
  claimantId: string;
}): Promise<boolean> => {
  const [template, slotRows, pendingClaims] = await Promise.all([
    fetchShiftTemplate(client, shiftTemplateId),
    listShiftsInRange<ShiftRow>({
      client,
      fromDate: date,
      toDate: date,
      selection: SHIFT_SELECTION,
      extraFilters: [{ shiftTemplateId: { eq: shiftTemplateId } }],
    }),
    listShiftRequests(client, [
      { requestType: { eq: 'CLAIM' } },
      { requesterId: { eq: claimantId } },
      { status: { eq: 'PENDING' } },
    ]),
  ]);

  if (template === null || countSlotSeats(slotRows) >= template.headcount) {
    return false;
  }

  const slotRowIds = new Set(slotRows.map((row) => row.id));

  return !(
    slotRows.some(
      (row) => row.memberId === claimantId && row.status !== 'CANCELLED',
    ) ||
    pendingClaims.some(
      (claim) => claim.shiftId !== null && slotRowIds.has(claim.shiftId),
    )
  );
};

// Writes the OPEN row of an empty seat a claim is about to take, keyed by the
// slot's first index no row (live or deleted) holds; the client's index is
// ignored. When a rival claim took that key a moment earlier, the next free
// index is tried while the slot still has a seat nobody holds and the claimant
// holds none: two members claiming different seats each get one, and one
// member submitting twice never gets two. Otherwise both claims go on with the
// row already there, where the earlier claim wins. A key held only by a
// deleted row is skipped.
export const openEmptySeat = async (
  client: ApiClient,
  seat: ShiftRow,
  now: Date,
  claimantId: string,
): Promise<ShiftRow> => {
  if (seat.shiftTemplateId === null) {
    throw new Error('An empty seat needs a template.');
  }

  const { shiftTemplateId, date } = seat;
  const prefix = buildEmptySeatKeyPrefix({ shiftTemplateId, date });
  let usedIndexes = await readUsedIndexes(client, prefix);
  let index = 0;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    while (usedIndexes.has(index)) {
      index += 1;
    }

    const generationKey = `${prefix}${index}`;

    try {
      return await createShift(
        client,
        buildEmptySeatDraft(seat, now, generationKey),
      );
    } catch (error) {
      const existing = await fetchLiveShiftByGenerationKey(
        client,
        generationKey,
      ).catch(() => null);

      if (existing !== null) {
        const canTakeNext = await canTakeNextSeat({
          client,
          shiftTemplateId,
          date,
          claimantId,
        }).catch(() => false);

        if (!canTakeNext) {
          return existing;
        }
      } else if (
        !(await isGenerationKeyDeleted(client, generationKey).catch(
          () => false,
        ))
      ) {
        throw error;
      }

      usedIndexes = await readUsedIndexes(client, prefix);
      usedIndexes.add(index);
    }
  }

  throw new Error('Could not open the empty seat. Try again.');
};
