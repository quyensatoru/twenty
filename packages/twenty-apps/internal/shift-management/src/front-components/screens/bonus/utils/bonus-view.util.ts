import {
  type BonusReviewView,
  type BonusScreenOverview,
} from '../../../../types/bonus-screen-overview';
import {
  type BonusLine,
  type BonusMemberSheet,
} from '../../../../types/bonus-sheet';
import { buildCsv } from '../../../../utils/build-csv.util';

export const BONUS_STEP_KEYS = [
  'REVIEWS',
  'ITEMS',
  'DISPUTES',
  'CLOSE',
] as const;

export type BonusStepKey = (typeof BONUS_STEP_KEYS)[number];

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3_600;
const UNIT_PATTERN = /^(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?$/;
const CLOCK_PATTERN = /^(\d+):([0-5]?\d)$/;
const PLAIN_PATTERN = /^\d+(?:\.\d+)?$/;

export const formatMoney = (amount: number): string => {
  const digits = String(Math.abs(Math.round(amount))).replace(
    /\B(?=(\d{3})+$)/g,
    '.',
  );

  return `${amount < 0 ? '-' : ''}${digits}đ`;
};

export const formatSignedMoney = (amount: number): string =>
  amount > 0 ? `+${formatMoney(amount)}` : formatMoney(amount);

// The forms the chat reports show: "1m 7s", "1:07", or plain seconds.
export const parseFhrtSeconds = (
  text: string,
): { ok: true; seconds: number | null } | { ok: false } => {
  const value = text.trim().toLowerCase().replace(',', '.');

  if (value === '') {
    return { ok: true, seconds: null };
  }

  const clock = value.match(CLOCK_PATTERN);
  const units = value.match(UNIT_PATTERN);
  const seconds = PLAIN_PATTERN.test(value)
    ? Number(value)
    : clock !== null
      ? Number(clock[1]) * SECONDS_PER_MINUTE + Number(clock[2])
      : units !== null
        ? Number(units[1] ?? 0) * SECONDS_PER_HOUR +
          Number(units[2] ?? 0) * SECONDS_PER_MINUTE +
          Number(units[3] ?? 0)
        : 0;

  return seconds > 0 ? { ok: true, seconds } : { ok: false };
};

export const formatFhrtSeconds = (seconds: number | null): string => {
  if (seconds === null) {
    return '';
  }

  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = Math.round((seconds - minutes * SECONDS_PER_MINUTE) * 10) / 10;

  return minutes === 0 ? `${rest}s` : `${minutes}m ${rest}s`;
};

export const isReviewUnsettled = (review: BonusReviewView): boolean =>
  review.bonusDecision === null &&
  (review.csMemberId === null || review.appName === null);

export const countRemaining = (
  overview: BonusScreenOverview,
): Record<BonusStepKey, number> => {
  const { todo } = overview;

  // The old sheet settled these months; whatever it left blank stays blank.
  if (overview.isImported) {
    return { REVIEWS: 0, ITEMS: 0, DISPUTES: 0, CLOSE: 0 };
  }

  return {
    REVIEWS: overview.reviews.filter(isReviewUnsettled).length,
    ITEMS:
      (todo?.pendingItemCount ?? 0) +
      (todo?.absentShifts.length ?? 0) +
      (todo?.missingFhrtMemberIds.length ?? 0),
    DISPUTES: todo?.pendingDisputeCount ?? 0,
    CLOSE: 0,
  };
};

// Opens where work is left, so a manager never hunts for the next thing.
export const pickFirstStep = (overview: BonusScreenOverview): BonusStepKey => {
  if (overview.closedAt !== null) {
    return 'CLOSE';
  }

  const remaining = countRemaining(overview);

  return BONUS_STEP_KEYS.find((step) => remaining[step] > 0) ?? 'CLOSE';
};

export const sumMembers = (
  members: BonusMemberSheet[],
  read: (member: BonusMemberSheet) => number,
): number => members.reduce((total, member) => total + read(member), 0);

// Newest first; a line with no day (top FHRT) leads.
export const sortLines = (lines: BonusLine[]): BonusLine[] =>
  [...lines].sort((left, right) =>
    (right.date ?? '9999').localeCompare(left.date ?? '9999'),
  );

// Vietnamese whatever language the screen is in, like the timesheet file.
const CSV_HEADER = [
  'CS',
  'Nhóm',
  'Review 5★',
  'Top FHRT',
  'Upsell',
  'Testimonial',
  'Xử lý bad review',
  'Tổng thưởng',
  'Bad review',
  'Vi phạm quy trình',
  'Tổng trừ',
  'Thực nhận',
  'FHRT MIDA (giây)',
  'FHRT BLOY (giây)',
  'FHRT trung bình (giây)',
  'Ghi chú',
];

const readCsvAmounts = (
  read: (pick: (member: BonusMemberSheet) => number) => number,
): string[] =>
  [
    read((member) => member.columns.REVIEW),
    read((member) => member.columns.FHRT),
    read((member) => member.columns.UPSELL),
    read((member) => member.columns.TESTIMONIAL),
    read((member) => member.columns.BAD_REVIEW_HANDLING),
    read((member) => member.totalBonus),
    read((member) => member.columns.BAD_REVIEW),
    read((member) => member.columns.VIOLATION),
    read((member) => member.totalDeduction),
    read((member) => member.net),
  ].map(String);

export const buildBonusCsv = (
  members: BonusMemberSheet[],
  readNotes: (member: BonusMemberSheet) => string[],
): string =>
  buildCsv([
    CSV_HEADER,
    ...members.map((member) => [
      member.memberName ?? member.memberId,
      member.isBc ? 'BC' : 'CS',
      ...readCsvAmounts((pick) => pick(member)),
      String(member.midaSeconds ?? ''),
      String(member.bloySeconds ?? ''),
      String(member.averageSeconds ?? ''),
      readNotes(member).join('; '),
    ]),
    [
      'Tổng',
      '',
      ...readCsvAmounts((pick) => sumMembers(members, pick)),
      '',
      '',
      '',
      '',
    ],
  ]);

export type MemberLineCounts = {
  bloy: number;
  mida: number;
  fraud: number;
  otherApp: number;
  badReviews: number;
  violations: number;
};

const KPI_APPS = ['BLOY', 'MIDA', 'FRAUD'];

export const countMemberLines = (
  lines: BonusLine[],
  memberId: string,
): MemberLineCounts => {
  const own = lines.filter((line) => line.memberId === memberId);
  const fiveStars = own.filter((line) => line.kind === 'FIVE_STAR_REVIEW');
  const countApp = (appName: string): number =>
    fiveStars.filter((line) => line.appName === appName).length;

  return {
    bloy: countApp('BLOY'),
    mida: countApp('MIDA'),
    fraud: countApp('FRAUD'),
    otherApp: fiveStars.filter((line) => !KPI_APPS.includes(line.appName ?? ''))
      .length,
    badReviews: own.filter(
      (line) => line.kind === 'BAD_REVIEW' && line.amount < 0,
    ).length,
    violations: own
      .filter((line) => line.column === 'VIOLATION' && line.amount < 0)
      .reduce((total, line) => total + (line.quantity ?? 1), 0),
  };
};
