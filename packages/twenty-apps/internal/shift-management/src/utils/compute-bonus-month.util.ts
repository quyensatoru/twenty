import {
  FHRT_LIMIT_SECONDS,
  REVIEW_MEDIUM_MAX_LENGTH,
  REVIEW_MEDIUM_MIN_LENGTH,
  TOP_FHRT_MAX_SECONDS,
} from '../constants/bonus-rules';
import { type AppReviewRow } from '../types/app-review-row';
import { type BonusConfig } from '../types/bonus-config';
import {
  type BonusDisputeRow,
  type BonusItemRow,
  type BonusMemberInput,
} from '../types/bonus-rows';
import {
  type BonusAbsentShift,
  type BonusColumn,
  type BonusFhrtState,
  type BonusKpiMiss,
  type BonusLine,
  type BonusLineKind,
  type BonusMemberSheet,
  type BonusSnapshot,
  type BonusTodo,
} from '../types/bonus-sheet';
import { type TimesheetShiftRow } from '../types/timesheet-shift-row';
import {
  computeUpsellAmount,
  getBonusItemDate,
  getBonusItemMonth,
  isViolationKind,
} from './bonus-item-rules.util';
import { getScheduledMinutes, getTodayIct } from './shift-time.util';

export type BonusMember = {
  memberId: string;
  memberName: string | null;
  // An active CS: always on the payout table, and needs an FHRT to close.
  isListed: boolean;
};

export type BonusClosedMonth = { month: string; snapshot: BonusSnapshot };

export type BonusMonthInput = {
  month: string;
  config: BonusConfig;
  members: BonusMember[];
  memberInputs: Record<string, BonusMemberInput>;
  // Reviews published in the month or whose stars crossed 5★ in it.
  reviews: AppReviewRow[];
  // Every item, any month: the upsell cap looks at the store's earlier ones.
  items: BonusItemRow[];
  disputes: BonusDisputeRow[];
  shifts: TimesheetShiftRow[];
  hourlyRateByTemplateCode: Map<string, number>;
  closedMonths: BonusClosedMonth[];
};

export type BonusMonthResult = {
  members: BonusMemberSheet[];
  lines: BonusLine[];
  todo: BonusTodo;
};

const FIVE_STARS = 5;
const TOP_FHRT_SIZE = 3;
const MINUTES_PER_HOUR = 60;
const NON_ATTENDANCE_STATUSES = ['CANCELLED', 'OPEN', 'UNFILLED'];

export const BONUS_COLUMNS: readonly BonusColumn[] = [
  'REVIEW',
  'FHRT',
  'UPSELL',
  'TESTIMONIAL',
  'BAD_REVIEW_HANDLING',
];
export const DEDUCTION_COLUMNS: readonly BonusColumn[] = [
  'BAD_REVIEW',
  'VIOLATION',
];

const EMPTY_INPUT: BonusMemberInput = {
  midaSeconds: null,
  bloySeconds: null,
  isPolicyViolation: false,
};

export const EMPTY_LINE_FIELDS = {
  date: null,
  appName: null,
  label: null,
  url: null,
  note: null,
  unpaidReason: null,
  rating: null,
  reviewLength: null,
  rank: null,
  lateMinutes: null,
  quantity: null,
  itemId: null,
  itemStatus: null,
  dispute: null,
} as const;

const toIctDate = (instant: string): string => getTodayIct(new Date(instant));

export const getReviewBonusDate = (
  review: Pick<AppReviewRow, 'ratingCountedAt' | 'publishedAt'>,
): string | null => {
  const instant = review.ratingCountedAt ?? review.publishedAt;

  return instant === null ? null : toIctDate(instant);
};

export const isReviewDecided = (
  review: Pick<AppReviewRow, 'csMemberId' | 'bonusDecision'>,
): boolean => review.csMemberId !== null || review.bonusDecision !== null;

export const readKpi = (config: BonusConfig, appName: string | null) => {
  switch (appName) {
    case 'BLOY':
      return config.kpiBloy;
    case 'MIDA':
      return config.kpiMida;
    case 'FRAUD':
      return config.kpiFraud;
    default:
      return null;
  }
};

export const readReviewAmount = (
  config: BonusConfig,
  length: number,
): number => {
  if (length < REVIEW_MEDIUM_MIN_LENGTH) {
    return config.reviewShortAmount;
  }

  return length <= REVIEW_MEDIUM_MAX_LENGTH
    ? config.reviewMediumAmount
    : config.reviewLongAmount;
};

export const readBadReviewDeduction = (
  config: BonusConfig,
  rating: number,
): number => {
  switch (rating) {
    case 4:
      return config.fourStarDeduction;
    case 3:
      return config.threeStarDeduction;
    case 2:
      return config.twoStarDeduction;
    default:
      return config.oneStarDeduction;
  }
};

// Both sites are needed: an average of one would rank a CS on half the figure.
export const computeAverageSeconds = ({
  midaSeconds,
  bloySeconds,
}: Pick<BonusMemberInput, 'midaSeconds' | 'bloySeconds'>): number | null =>
  midaSeconds === null || bloySeconds === null
    ? null
    : Math.round(((midaSeconds + bloySeconds) / 2) * 10) / 10;

const buildReviewLines = (input: BonusMonthInput): BonusLine[] => {
  const { config, month } = input;
  // Whoever got a bad review raised to 5★ earns its 5★ bonus.
  const raisedByReviewId = new Map(
    input.items
      .filter(
        (item) =>
          item.kind === 'BAD_REVIEW_UPDATED' && item.status === 'APPROVED',
      )
      .map((item) => [item.reviewId, item.memberId]),
  );

  return input.reviews.flatMap((review): BonusLine[] => {
    const date = getReviewBonusDate(review);
    const isFiveStar = review.rating === FIVE_STARS;
    const memberId =
      (isFiveStar ? raisedByReviewId.get(review.id) : null) ??
      review.csMemberId;

    if (
      date === null ||
      date.slice(0, 7) !== month ||
      memberId === null ||
      review.rating === null ||
      review.bonusDecision !== null
    ) {
      return [];
    }

    const reviewLength = (review.body ?? '').length;
    const shared = {
      ...EMPTY_LINE_FIELDS,
      key: `review:${review.id}`,
      memberId,
      date,
      appName: review.appName,
      label: review.storeName ?? review.shopDomain,
      url: review.reviewUrl,
      rating: review.rating,
      reviewLength,
    };

    if (isFiveStar) {
      const amount = config.bcMemberIds.includes(memberId)
        ? config.bcReviewAmount
        : readReviewAmount(config, reviewLength);

      return [
        {
          ...shared,
          column: 'REVIEW',
          kind: 'FIVE_STAR_REVIEW',
          baseAmount: amount,
          amount,
        },
      ];
    }

    const amount = -readBadReviewDeduction(config, review.rating);

    return [
      {
        ...shared,
        column: 'BAD_REVIEW',
        kind: 'BAD_REVIEW',
        baseAmount: amount,
        amount: review.isDeductionExempt ? 0 : amount,
        unpaidReason: review.isDeductionExempt ? 'EXEMPT' : null,
      },
    ];
  });
};

const applyKpi = (
  lines: BonusLine[],
  config: BonusConfig,
): { lines: BonusLine[]; missesByMemberId: Map<string, BonusKpiMiss[]> } => {
  const missesByMemberId = new Map<string, BonusKpiMiss[]>();
  const countByKey = new Map<string, number>();
  const readKey = (line: BonusLine) => `${line.memberId}:${line.appName}`;

  for (const line of lines) {
    if (line.kind === 'FIVE_STAR_REVIEW') {
      countByKey.set(readKey(line), (countByKey.get(readKey(line)) ?? 0) + 1);
    }
  }

  const checked = lines.map((line) => {
    const target = readKpi(config, line.appName);
    const count = countByKey.get(readKey(line)) ?? 0;

    if (
      line.kind !== 'FIVE_STAR_REVIEW' ||
      line.appName === null ||
      target === null ||
      count >= target ||
      config.bcMemberIds.includes(line.memberId)
    ) {
      return line;
    }

    const misses = missesByMemberId.get(line.memberId) ?? [];

    if (!misses.some((miss) => miss.appName === line.appName)) {
      missesByMemberId.set(line.memberId, [
        ...misses,
        { appName: line.appName, count, target },
      ]);
    }

    return { ...line, amount: 0, unpaidReason: 'KPI_NOT_MET' as const };
  });

  return { lines: checked, missesByMemberId };
};

// A deduction paid in a closed month comes back in the month the review
// reached 5★, to the CS it was taken from.
const buildRefundLines = ({
  month,
  reviews,
  closedMonths,
}: BonusMonthInput): BonusLine[] =>
  reviews.flatMap((review) => {
    if (
      review.rating !== FIVE_STARS ||
      getReviewBonusDate(review)?.slice(0, 7) !== month
    ) {
      return [];
    }

    const deducted = closedMonths
      .filter((closed) => closed.month < month)
      .flatMap((closed) => closed.snapshot.lines)
      .find(
        (line) =>
          line.key === `review:${review.id}` &&
          line.kind === 'BAD_REVIEW' &&
          line.amount < 0,
      );

    return deducted === undefined
      ? []
      : [
          {
            ...EMPTY_LINE_FIELDS,
            key: `refund:${review.id}`,
            memberId: deducted.memberId,
            column: 'BAD_REVIEW_HANDLING' as const,
            kind: 'REFUND' as const,
            date: getReviewBonusDate(review),
            appName: review.appName,
            label: review.storeName ?? review.shopDomain,
            url: review.reviewUrl,
            rating: deducted.rating,
            baseAmount: -deducted.amount,
            amount: -deducted.amount,
          },
        ];
  });

const ITEM_COLUMNS: Record<BonusItemRow['kind'], BonusColumn> = {
  UPSELL: 'UPSELL',
  TESTIMONIAL: 'TESTIMONIAL',
  BAD_REVIEW_DELETED: 'BAD_REVIEW_HANDLING',
  BAD_REVIEW_UPDATED: 'BAD_REVIEW_HANDLING',
  NOT_RESOLVED: 'VIOLATION',
  NOT_FOLLOWED_UP: 'VIOLATION',
  NO_REPLY: 'VIOLATION',
  ABSENCE: 'VIOLATION',
};

const compareItems = (left: BonusItemRow, right: BonusItemRow): number =>
  (getBonusItemDate(left) ?? '').localeCompare(getBonusItemDate(right) ?? '') ||
  left.createdAt.localeCompare(right.createdAt) ||
  left.id.localeCompare(right.id);

const buildItemLines = ({
  month,
  config,
  items,
}: BonusMonthInput): BonusLine[] => {
  const upsellPaidByDomain = new Map<string, number>();

  return [...items].sort(compareItems).flatMap((item): BonusLine[] => {
    const domain = item.shopDomain?.trim().toLowerCase() ?? '';
    const readAmount = (): number => {
      switch (item.kind) {
        case 'UPSELL':
          return computeUpsellAmount({
            oldPlanPrice: item.oldPlanPrice,
            newPlanPrice: item.newPlanPrice,
            config,
            alreadyPaid: upsellPaidByDomain.get(domain) ?? 0,
          });
        case 'TESTIMONIAL':
          return config.testimonialAmount;
        case 'BAD_REVIEW_DELETED':
        case 'BAD_REVIEW_UPDATED':
          return config.badReviewHandlingAmount;
        case 'ABSENCE':
          return -(item.manualAmount ?? 0);
        default:
          return -config.processViolationDeduction * item.quantity;
      }
    };
    const baseAmount = readAmount();

    if (item.kind === 'UPSELL' && item.status === 'APPROVED' && domain !== '') {
      upsellPaidByDomain.set(
        domain,
        (upsellPaidByDomain.get(domain) ?? 0) + baseAmount,
      );
    }

    if (item.memberId === null || getBonusItemMonth(item) !== month) {
      return [];
    }

    return [
      {
        ...EMPTY_LINE_FIELDS,
        key: `item:${item.id}`,
        memberId: item.memberId,
        column: ITEM_COLUMNS[item.kind],
        kind: item.kind,
        date: getBonusItemDate(item),
        appName: item.appName,
        label: item.shopDomain,
        url: item.chatUrl,
        note: item.decisionNote ?? item.note,
        baseAmount,
        amount: item.status === 'APPROVED' ? baseAmount : 0,
        unpaidReason: item.status === 'APPROVED' ? null : item.status,
        quantity: isViolationKind(item.kind) ? item.quantity : null,
        itemId: item.id,
        itemStatus: item.status,
      },
    ];
  });
};

const readShiftLabel = (shift: TimesheetShiftRow): string =>
  `${shift.templateName ?? shift.templateCode ?? '—'} · ${shift.startTime ?? '?'}–${shift.endTime ?? '?'}`;

const buildAttendanceLines = ({
  config,
  shifts,
}: BonusMonthInput): BonusLine[] =>
  shifts.flatMap((shift) => {
    if (
      shift.memberId === null ||
      NON_ATTENDANCE_STATUSES.includes(shift.status)
    ) {
      return [];
    }

    const buildLine = (
      prefix: string,
      kind: Extract<BonusLineKind, 'LATE_CHECK_IN' | 'NO_CHECK_OUT'>,
      lateMinutes: number | null,
    ): BonusLine => ({
      ...EMPTY_LINE_FIELDS,
      key: `${prefix}:${shift.id}`,
      memberId: shift.memberId as string,
      column: 'VIOLATION',
      kind,
      date: shift.date,
      label: readShiftLabel(shift),
      baseAmount: -config.attendanceViolationDeduction,
      amount: -config.attendanceViolationDeduction,
      lateMinutes,
    });

    return [
      ...((shift.checkInLateMinutes ?? 0) > 0
        ? [buildLine('late', 'LATE_CHECK_IN', shift.checkInLateMinutes)]
        : []),
      ...(shift.status === 'AUTO_CLOSED'
        ? [buildLine('no-check-out', 'NO_CHECK_OUT', null)]
        : []),
    ];
  });

// Equal averages share a rank; amount is 0 outside the paid ones.
export const rankFhrt = <TEntry extends { averageSeconds: number }>(
  averages: TEntry[],
  config: BonusConfig,
): (TEntry & { rank: number; amount: number })[] => {
  const amounts = [
    config.topFhrtFirstAmount,
    config.topFhrtSecondAmount,
    config.topFhrtThirdAmount,
  ];

  return averages.map((entry) => {
    const rank =
      averages.filter((other) => other.averageSeconds < entry.averageSeconds)
        .length + 1;

    return {
      ...entry,
      rank,
      amount:
        rank > TOP_FHRT_SIZE || entry.averageSeconds >= TOP_FHRT_MAX_SECONDS
          ? 0
          : amounts[rank - 1],
    };
  });
};

const buildFhrtLines = (
  averages: { memberId: string; averageSeconds: number }[],
  config: BonusConfig,
): BonusLine[] =>
  rankFhrt(averages, config).flatMap(({ memberId, rank, amount }) =>
    amount === 0
      ? []
      : [
          {
            ...EMPTY_LINE_FIELDS,
            key: `fhrt:${memberId}`,
            memberId,
            column: 'FHRT' as const,
            kind: 'TOP_FHRT' as const,
            baseAmount: amount,
            amount,
            rank,
          },
        ],
  );

const attachDisputes = (
  lines: BonusLine[],
  disputes: BonusDisputeRow[],
): BonusLine[] => {
  const disputeByLineKey = new Map(
    disputes.map((dispute) => [dispute.lineKey, dispute]),
  );

  return lines.map((line) => {
    const dispute = disputeByLineKey.get(line.key);

    if (dispute === undefined || line.baseAmount >= 0) {
      return line;
    }

    const { status, reason, reply } = dispute;

    return {
      ...line,
      dispute: { status, reason, reply },
      ...(status === 'ACCEPTED'
        ? { amount: 0, unpaidReason: 'DISPUTE_ACCEPTED' as const }
        : {}),
    };
  });
};

const listAbsentShifts = ({
  shifts,
  items,
  disputes,
  hourlyRateByTemplateCode,
}: BonusMonthInput): BonusAbsentShift[] => {
  const handledShiftIds = new Set(items.map((item) => item.shiftId));
  const waivedKeys = new Set(disputes.map((dispute) => dispute.lineKey));

  return shifts.flatMap((shift) => {
    if (
      shift.status !== 'ABSENT' ||
      shift.memberId === null ||
      handledShiftIds.has(shift.id) ||
      waivedKeys.has(`absence:${shift.id}`)
    ) {
      return [];
    }

    const hourlyRate = hourlyRateByTemplateCode.get(shift.templateCode ?? '');
    const hours =
      getScheduledMinutes(shift.startTime, shift.endTime) / MINUTES_PER_HOUR;

    return [
      {
        shiftId: shift.id,
        memberId: shift.memberId,
        date: shift.date,
        label: readShiftLabel(shift),
        suggestedAmount:
          hourlyRate === undefined
            ? null
            : Math.round(hourlyRate * hours * (shift.rateMultiplier ?? 1)),
      },
    ];
  });
};

const readFhrtState = ({
  isBc,
  isListed,
  averageSeconds,
}: {
  isBc: boolean;
  isListed: boolean;
  averageSeconds: number | null;
}): BonusFhrtState => {
  if (isBc) {
    return 'NOT_REQUIRED';
  }

  if (averageSeconds === null) {
    return isListed ? 'MISSING' : 'NOT_REQUIRED';
  }

  return averageSeconds < FHRT_LIMIT_SECONDS ? 'PASSED' : 'FAILED';
};

export const sumColumns = (
  lines: BonusLine[],
  columns: readonly BonusColumn[],
): number =>
  lines
    .filter((line) => columns.includes(line.column))
    .reduce((total, line) => total + line.amount, 0);

// One month of the bonus sheet, from rows the caller loaded. Pure, so the
// open month can be computed again on every read and frozen once when closed.
export const computeBonusMonth = (input: BonusMonthInput): BonusMonthResult => {
  const { month, config, members, memberInputs } = input;
  const inputs = members.map((member) => {
    const memberInput = memberInputs[member.memberId] ?? EMPTY_INPUT;

    return {
      ...member,
      ...memberInput,
      isBc: config.bcMemberIds.includes(member.memberId),
      averageSeconds: computeAverageSeconds(memberInput),
    };
  });
  const reviewResult = applyKpi(buildReviewLines(input), config);
  const lines = attachDisputes(
    [
      ...reviewResult.lines,
      ...buildFhrtLines(
        inputs.flatMap(({ memberId, isBc, averageSeconds }) =>
          isBc || averageSeconds === null ? [] : [{ memberId, averageSeconds }],
        ),
        config,
      ),
      ...buildRefundLines(input),
      ...buildItemLines(input),
      ...buildAttendanceLines(input),
    ],
    input.disputes,
  );

  const sheets = inputs.flatMap((member): BonusMemberSheet[] => {
    const memberLines = lines.filter(
      (line) => line.memberId === member.memberId,
    );

    if (!member.isListed && !member.isBc && memberLines.length === 0) {
      return [];
    }

    const fhrtState = readFhrtState(member);
    const totalBonus =
      member.isPolicyViolation || fhrtState === 'FAILED'
        ? 0
        : sumColumns(memberLines, BONUS_COLUMNS);
    const totalDeduction = sumColumns(memberLines, DEDUCTION_COLUMNS);

    return [
      {
        memberId: member.memberId,
        memberName: member.memberName,
        isBc: member.isBc,
        columns: Object.fromEntries(
          [...BONUS_COLUMNS, ...DEDUCTION_COLUMNS].map((column) => [
            column,
            sumColumns(memberLines, [column]),
          ]),
        ) as Record<BonusColumn, number>,
        totalBonus,
        totalDeduction,
        net: totalBonus + totalDeduction,
        midaSeconds: member.midaSeconds,
        bloySeconds: member.bloySeconds,
        averageSeconds: member.averageSeconds,
        fhrtState,
        isPolicyViolation: member.isPolicyViolation,
        kpiMisses: reviewResult.missesByMemberId.get(member.memberId) ?? [],
      },
    ];
  });

  const monthReviews = input.reviews.filter(
    (review) =>
      getReviewBonusDate(review)?.slice(0, 7) === month &&
      review.bonusDecision === null,
  );

  return {
    members: sheets,
    lines,
    todo: {
      unassignedReviewCount: monthReviews.filter(
        (review) => !isReviewDecided(review),
      ).length,
      reviewWithoutAppCount: monthReviews.filter(
        (review) => review.appName === null,
      ).length,
      pendingItemCount: lines.filter((line) => line.itemStatus === 'PENDING')
        .length,
      absentShifts: listAbsentShifts(input),
      missingFhrtMemberIds: sheets
        .filter((sheet) => sheet.fhrtState === 'MISSING')
        .map((sheet) => sheet.memberId),
      pendingDisputeCount: lines.filter(
        (line) => line.dispute?.status === 'PENDING',
      ).length,
    },
  };
};

export const isBonusMonthReady = (todo: BonusTodo): boolean =>
  todo.unassignedReviewCount === 0 &&
  todo.reviewWithoutAppCount === 0 &&
  todo.pendingItemCount === 0 &&
  todo.absentShifts.length === 0 &&
  todo.missingFhrtMemberIds.length === 0 &&
  todo.pendingDisputeCount === 0;
