import { type ShiftRow } from '../types/shift-row';
import { type ShiftTemplateRow } from '../types/shift-template-row';

type RefillTemplate = Pick<
  ShiftTemplateRow,
  'id' | 'startTime' | 'endTime' | 'dayKind' | 'isActive' | 'fixedMemberIds'
>;

export type RefillCandidateShift = Pick<
  ShiftRow,
  | 'id'
  | 'shiftTemplateId'
  | 'date'
  | 'memberId'
  | 'source'
  | 'status'
  | 'requestId'
  | 'originShiftId'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
> & { generationKey: string | null };

export type FixedRowRefill = {
  shiftId: string;
  memberId: string;
  previousMemberId: string;
};

// The generationKey names the member the row was generated for.
const readGeneratedMemberId = (generationKey: string | null): string | null =>
  generationKey?.split('|')[2] ?? null;

// A FIXED row left UNFILLED because its holder stopped being a fixed member
// (departure, template change) goes to an active fixed member of the template
// who has no row on that slot and day. Rows freed by leave or split keep
// their original holder as fixed member, or carry a request, so stay open.
// `templates[].fixedMemberIds` must already be the active members.
export const planFixedRowRefills = ({
  templates,
  existing,
  now,
}: {
  templates: RefillTemplate[];
  existing: RefillCandidateShift[];
  now: Date;
}): FixedRowRefill[] => {
  const templateById = new Map(
    templates
      .filter((template) => template.isActive && template.dayKind === 'WEEKDAY')
      .map((template) => [template.id, template]),
  );
  const holderKeys = new Set(
    existing.flatMap((row) =>
      row.shiftTemplateId === null || row.memberId === null
        ? []
        : [`${row.shiftTemplateId}|${row.date}|${row.memberId}`],
    ),
  );
  const refills: FixedRowRefill[] = [];

  for (const row of existing) {
    const template =
      row.shiftTemplateId === null
        ? undefined
        : templateById.get(row.shiftTemplateId);
    const previousMemberId = readGeneratedMemberId(row.generationKey);

    if (
      template === undefined ||
      previousMemberId === null ||
      row.source !== 'FIXED' ||
      row.status !== 'UNFILLED' ||
      row.memberId !== null ||
      row.requestId !== null ||
      row.originShiftId !== null ||
      row.startTime !== template.startTime ||
      row.endTime !== template.endTime ||
      row.startsAt === null ||
      Date.parse(row.startsAt) <= now.getTime()
    ) {
      continue;
    }

    const fixedMemberIds = template.fixedMemberIds ?? [];

    if (fixedMemberIds.includes(previousMemberId)) {
      continue;
    }

    const memberId = fixedMemberIds.find(
      (candidate) => !holderKeys.has(`${template.id}|${row.date}|${candidate}`),
    );

    if (memberId === undefined) {
      continue;
    }

    holderKeys.add(`${template.id}|${row.date}|${memberId}`);
    refills.push({ shiftId: row.id, memberId, previousMemberId });
  }

  return refills;
};
