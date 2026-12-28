import {
  APP_REVIEW_SELECTION,
  BONUS_DISPUTE_SELECTION,
  BONUS_ITEM_SELECTION,
} from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type AppReviewRow } from '../../types/app-review-row';
import { type BonusConfig } from '../../types/bonus-config';
import {
  type BonusDisputeRow,
  type BonusItemRow,
  type BonusMonthRow,
} from '../../types/bonus-rows';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import {
  type BonusMonthResult,
  computeBonusMonth,
  getReviewBonusDate,
} from '../../utils/compute-bonus-month.util';
import { resolveBonusConfig } from '../../utils/resolve-bonus-config.util';
import { getMonthInstantRange } from '../../utils/timesheet-month.util';
import { fetchMemberNames } from './fetch-member-names.util';
import { listAllPages } from './list-all-pages.util';
import { listAllShiftTemplates } from './list-all-shift-templates.util';
import { listBonusMonths } from './list-bonus-months.util';
import { listMonthShifts } from './list-month-shifts.util';
import { listShiftMembers } from './list-shift-members.util';

export type LoadedBonusMonth = {
  row: BonusMonthRow | null;
  months: BonusMonthRow[];
  config: BonusConfig;
  shiftMembers: ShiftMemberRow[];
  memberNameById: Map<string, string | null>;
  // Reviews that count in this month.
  reviews: AppReviewRow[];
  items: BonusItemRow[];
  // From today's records, also for a closed month.
  result: BonusMonthResult;
};

// Everything one month's bonus is computed from, and the computed month.
export const loadBonusMonth = async (
  client: ApiClient,
  month: string,
): Promise<LoadedBonusMonth> => {
  const { startsAt, endsAt } = getMonthInstantRange(month);
  const inMonth = (field: string) => ({
    and: [{ [field]: { gte: startsAt } }, { [field]: { lt: endsAt } }],
  });
  const [
    months,
    shiftMembers,
    loadedReviews,
    items,
    disputes,
    shifts,
    templates,
  ] = await Promise.all([
    listBonusMonths(client),
    listShiftMembers(client),
    listAllPages<AppReviewRow>({
      client,
      queryName: 'appReviews',
      filter: { or: [inMonth('publishedAt'), inMonth('ratingCountedAt')] },
      orderBy: [{ publishedAt: 'DescNullsLast' }, { id: 'DescNullsLast' }],
      selection: APP_REVIEW_SELECTION,
    }),
    listAllPages<BonusItemRow>({
      client,
      queryName: 'bonusItems',
      filter: {},
      orderBy: [{ createdAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
      selection: BONUS_ITEM_SELECTION,
    }),
    listAllPages<BonusDisputeRow>({
      client,
      queryName: 'bonusDisputes',
      filter: { month: { eq: month } },
      orderBy: [{ id: 'AscNullsLast' }],
      selection: BONUS_DISPUTE_SELECTION,
    }),
    listMonthShifts({ client, month }),
    listAllShiftTemplates(client),
  ]);
  const row = months.find((entry) => entry.month === month) ?? null;
  const config = resolveBonusConfig(
    month,
    months.map((entry) => ({
      month: entry.month,
      patch: entry.configPatch ?? {},
    })),
  );
  const reviews = loadedReviews.filter(
    (review) => getReviewBonusDate(review)?.slice(0, 7) === month,
  );
  const closedMonths = months.flatMap((entry) =>
    entry.closedAt === null || entry.snapshot === null
      ? []
      : [{ month: entry.month, snapshot: entry.snapshot }],
  );
  const listedMemberIds = new Set(
    shiftMembers
      .filter((member) => member.isActive && member.memberRole === 'CS')
      .map((member) => member.memberId),
  );
  const memberIds = [
    ...new Set(
      [
        ...shiftMembers.map((member) => member.memberId),
        ...config.bcMemberIds,
        ...reviews.map((review) => review.csMemberId),
        ...items.map((item) => item.memberId),
        ...shifts.map((shift) => shift.memberId),
        ...closedMonths.flatMap((closed) =>
          closed.snapshot.members.map((member) => member.memberId),
        ),
      ].filter((memberId): memberId is string => memberId !== null),
    ),
  ];
  const memberNameById = await fetchMemberNames(client, memberIds);

  return {
    row,
    months,
    config,
    shiftMembers,
    memberNameById,
    reviews,
    items,
    result: computeBonusMonth({
      month,
      config,
      members: memberIds.map((memberId) => ({
        memberId,
        memberName: memberNameById.get(memberId) ?? null,
        isListed: listedMemberIds.has(memberId),
      })),
      memberInputs: row?.memberInputs ?? {},
      reviews,
      items,
      disputes,
      shifts,
      hourlyRateByTemplateCode: new Map(
        templates.flatMap((template) =>
          template.salaryPerHour === null
            ? []
            : [[template.code, template.salaryPerHour] as const],
        ),
      ),
      closedMonths,
    }),
  };
};
