import { createHash } from 'node:crypto';

import { type AppReviewRow } from '../../src/types/app-review-row';
import { type BonusConfig } from '../../src/types/bonus-config';
import {
  type BonusItemKind,
  type BonusItemRow,
  type BonusMemberInput,
  type BonusMonthRow,
} from '../../src/types/bonus-rows';
import {
  type BonusColumn,
  type BonusKpiMiss,
  type BonusLine,
  type BonusLineKind,
  type BonusMemberSheet,
} from '../../src/types/bonus-sheet';
import { FHRT_LIMIT_SECONDS } from '../../src/constants/bonus-rules';
import {
  BONUS_COLUMNS,
  DEDUCTION_COLUMNS,
  EMPTY_LINE_FIELDS,
  computeAverageSeconds,
  readBadReviewDeduction,
  readKpi,
  sumColumns,
} from '../../src/utils/compute-bonus-month.util';
import { getBonusItemMonth } from '../../src/utils/bonus-item-rules.util';
import { buildFormerMemberId } from '../../src/utils/former-member.util';
import { resolveBonusConfig } from '../../src/utils/resolve-bonus-config.util';
import { addMonthsToMonthValue } from '../../src/utils/shift-calendar.util';
import { type SheetRow, type SheetTab } from './read-xlsx';

export type SheetPerson = { memberId: string; names: string[] };

export type ImportedReview = Omit<
  AppReviewRow,
  'lastEmailAt' | 'crispMessageId' | 'ratingCountedAt' | 'removedAt'
>;

export type ImportedItem = Omit<BonusItemRow, 'createdAt'> & { name: string };

export type ImportedMonth = Omit<
  BonusMonthRow,
  'id' | 'closedAt' | 'closedById'
>;

export type ImportPlan = {
  reviewsToCreate: ImportedReview[];
  reviewsToUpdate: { id: string; data: Partial<AppReviewRow> }[];
  itemsToCreate: ImportedItem[];
  months: ImportedMonth[];
  // Months the CRM already closed itself: left alone.
  skippedMonths: string[];
  formerNames: string[];
  // On the sheet's current lists but nobody in the CRM: must be named by hand.
  unmatchedCurrentNames: string[];
  // Differences with the payout table the sheet shows; empty when all agree.
  mismatches: string[];
  checkedMonth: string;
};

type ImportInput = {
  tabs: Map<string, SheetTab>;
  people: SheetPerson[];
  storedReviews: AppReviewRow[];
  storedItemIds: string[];
  storedMonths: BonusMonthRow[];
  // The last month already paid from the sheet.
  lastClosedMonth: string;
};

type SheetLine = BonusLine & { month: string };

const MILLISECONDS_PER_DAY = 86_400_000;
const SHEET_EPOCH = Date.UTC(1899, 11, 30);
const SAME_REVIEW_DAYS = 3;
const FIRST_PAYOUT_ROW = 12;
const LAST_PAYOUT_ROW = 20;

const REVIEW_TAB = 'All reviews';
const SETTINGS_TAB = 'Cài đặt';
const ITEM_TAB = 'Thưởng khác';
const VIOLATION_TAB = 'Khấu trừ';
const FHRT_TAB = 'FHRT data';
const PAYOUT_TAB = 'Total bonus';

const ITEM_KINDS: Record<string, BonusItemKind> = {
  upsell: 'UPSELL',
  'testimonial video': 'TESTIMONIAL',
  'xóa review xấu': 'BAD_REVIEW_DELETED',
  'update review xấu lên 5★': 'BAD_REVIEW_UPDATED',
};

const ITEM_COLUMNS: Partial<Record<BonusItemKind, BonusColumn>> = {
  UPSELL: 'UPSELL',
  TESTIMONIAL: 'TESTIMONIAL',
  BAD_REVIEW_DELETED: 'BAD_REVIEW_HANDLING',
  BAD_REVIEW_UPDATED: 'BAD_REVIEW_HANDLING',
};

const ITEM_STATUSES: Record<string, BonusItemRow['status']> = {
  'đã duyệt': 'APPROVED',
  'đã tính thưởng': 'APPROVED',
  'chờ duyệt': 'PENDING',
  '': 'PENDING',
  'không đủ điều kiện': 'REJECTED',
  'cancel/uninstall': 'CANCELLED',
};

const VIOLATION_KINDS: Record<string, BonusLineKind> = {
  'không resolve chat đúng quy định': 'NOT_RESOLVED',
  'không follow up khách hàng': 'NOT_FOLLOWED_UP',
  'không react / reply tin nhắn của quản lý': 'NO_REPLY',
  'vắng ca không báo': 'ABSENCE',
  'check-in muộn': 'LATE_CHECK_IN',
  'không checkout': 'NO_CHECK_OUT',
};

const readText = (value: string | undefined): string | null => {
  const text = value?.trim() ?? '';

  return text === '' || text === '-' ? null : text;
};

const readNumber = (value: string | undefined): number | null => {
  const text = readText(value);

  return text === null || Number.isNaN(Number(text)) ? null : Number(text);
};

const readUrl = (value: string | undefined): string | null => {
  const text = readText(value);

  return text !== null && /^https?:\/\//.test(text) ? text : null;
};

const normalize = (value: string | null | undefined): string =>
  (value ?? '').trim().toLowerCase();

// A date cell is a day number, or the text "13 thg 11, 2026".
export const readSheetDate = (value: string | undefined): string | null => {
  const serial = readNumber(value);

  if (serial !== null) {
    return new Date(SHEET_EPOCH + Math.floor(serial) * MILLISECONDS_PER_DAY)
      .toISOString()
      .slice(0, 10);
  }

  const [, day, month, year] =
    /^(\d{1,2}) thg (\d{1,2}), (\d{4})$/.exec(value?.trim() ?? '') ?? [];

  return day === undefined
    ? null
    : `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

export const readSheetSeconds = (value: string | undefined): number | null => {
  const text = normalize(value);
  const plain = readNumber(text);

  if (plain !== null) {
    return plain;
  }

  const [match, minutes, seconds] =
    /^(?:(\d+)\s*m)?\s*(?:(\d+)\s*s?)?$/.exec(text) ?? [];

  return match === undefined || match === ''
    ? null
    : Number(minutes ?? 0) * 60 + Number(seconds ?? 0);
};

const readAppName = (value: string | undefined): string | null => {
  const text = readText(value);
  const listing = normalize(text);

  if (listing.includes('loyalty') || listing === 'bloy') {
    return 'BLOY';
  }

  if (listing.includes('heatmap') || listing === 'mida') {
    return 'MIDA';
  }

  return text === null ? null : text.toUpperCase();
};

const readMonth = (value: string | undefined): string | null =>
  readSheetDate(value)?.slice(0, 7) ?? null;

// The same row gets the same id on every run, so a rerun adds nothing.
const createIdFactory = () => {
  const seen = new Map<string, number>();

  return (parts: (string | number | null)[]): string => {
    const key = JSON.stringify(parts);
    const occurrence = seen.get(key) ?? 0;

    seen.set(key, occurrence + 1);

    const hash = createHash('sha256')
      .update(`cs-bonus-sheet:${key}:${occurrence}`)
      .digest('hex');

    return [
      hash.slice(0, 8),
      hash.slice(8, 12),
      `4${hash.slice(13, 16)}`,
      `a${hash.slice(17, 20)}`,
      hash.slice(20, 32),
    ].join('-');
  };
};

const listRows = (tab: SheetTab, fromRow: number): SheetRow[] =>
  [...tab]
    .filter(([row]) => row >= fromRow)
    .sort(([left], [right]) => left - right)
    .map(([, cells]) => cells);

const createMemberResolver = (people: SheetPerson[]) => {
  const memberIdByName = new Map(
    people.flatMap(({ memberId, names }) =>
      names.map((name) => [normalize(name), memberId] as const),
    ),
  );
  const formerNameByKey = new Map<string, string>();

  return {
    formerNameByKey,
    resolve: (value: string | undefined): string | null => {
      const name = readText(value);

      if (name === null) {
        return null;
      }

      const memberId = memberIdByName.get(normalize(name));

      if (memberId !== undefined) {
        return memberId;
      }

      const formerName = formerNameByKey.get(normalize(name)) ?? name;

      formerNameByKey.set(normalize(name), formerName);

      return buildFormerMemberId(formerName);
    },
  };
};

const matchStoredReview = (
  review: ImportedReview,
  candidates: AppReviewRow[],
): AppReviewRow | undefined =>
  candidates.find((stored) => {
    if (review.externalId !== null && stored.externalId === review.externalId) {
      return true;
    }

    const isSameApp =
      (stored.appName ?? '') === '' ||
      review.appName === null ||
      stored.appName === review.appName;
    const isSameStore =
      (review.shopDomain !== null &&
        normalize(stored.shopDomain) === normalize(review.shopDomain)) ||
      (review.storeName !== null &&
        normalize(stored.storeName) === normalize(review.storeName));

    return (
      isSameApp &&
      isSameStore &&
      stored.publishedAt !== null &&
      review.publishedAt !== null &&
      Math.abs(
        Date.parse(stored.publishedAt) - Date.parse(review.publishedAt),
      ) <=
        SAME_REVIEW_DAYS * MILLISECONDS_PER_DAY
    );
  });

// Only what the CRM left empty: a manager's own choice always wins.
const buildReviewPatch = (
  stored: AppReviewRow,
  review: ImportedReview,
): Partial<AppReviewRow> => ({
  ...((stored.appName ?? '') === '' && review.appName !== null
    ? { appName: review.appName }
    : {}),
  ...(stored.csMemberId === null &&
  stored.bonusDecision === null &&
  (review.csMemberId !== null || review.bonusDecision !== null)
    ? { csMemberId: review.csMemberId, bonusDecision: review.bonusDecision }
    : {}),
  ...(!stored.isDeductionExempt && review.isDeductionExempt
    ? { isDeductionExempt: true }
    : {}),
});

export const planImport = ({
  tabs,
  people,
  storedReviews,
  storedItemIds,
  storedMonths,
  lastClosedMonth,
}: ImportInput): ImportPlan => {
  const readTab = (name: string): SheetTab => {
    const tab = tabs.get(name);

    if (tab === undefined) {
      throw new Error(`The file has no "${name}" tab.`);
    }

    return tab;
  };
  const { resolve, formerNameByKey } = createMemberResolver(people);
  const buildId = createIdFactory();
  const lines: SheetLine[] = [];

  // --- Who is a BC, and from which month.
  const settings = listRows(readTab(SETTINGS_TAB), 5).slice(0, 10);
  const bcEntries = settings.flatMap((row) => {
    const memberId = resolve(row.B);

    return memberId === null
      ? []
      : [{ memberId, fromMonth: readMonth(row.C) ?? '0000-01' }];
  });
  const currentNames = settings
    .flatMap((row) => [readText(row.A), readText(row.B)])
    .filter((name): name is string => name !== null);

  currentNames.forEach((name) => resolve(name));

  const unmatchedCurrentNames = [...new Set(currentNames)].filter((name) =>
    formerNameByKey.has(normalize(name)),
  );
  const readConfig = (month: string): BonusConfig => ({
    ...resolveBonusConfig(month, []),
    bcMemberIds: bcEntries
      .filter((entry) => entry.fromMonth <= month)
      .map((entry) => entry.memberId),
  });

  // --- Reviews.
  const reviewsToCreate: ImportedReview[] = [];
  const reviewsToUpdate: ImportPlan['reviewsToUpdate'] = [];
  const unmatchedStored = new Set(storedReviews);

  for (const row of listRows(readTab(REVIEW_TAB), 2)) {
    const rating = readNumber(row.F);
    const date = readSheetDate(row.E);

    if (rating === null || date === null) {
      continue;
    }

    const month = readMonth(row.H) ?? date.slice(0, 7);
    const isDuplicate = /trùng|lặp/i.test(row.L ?? '');
    const isExempt = row.M === '1';
    const body = readText(row.D);
    const review: ImportedReview = {
      id: buildId(['review', date, row.B ?? '', row.C ?? '', body]),
      appName: readAppName(row.A),
      externalId:
        /apps\.shopify\.com\/(?:partner\/)?reviews\/(\d+)/.exec(
          row.L ?? '',
        )?.[1] ?? null,
      storeName: readText(row.C),
      shopDomain: readText(row.B)?.toLowerCase() ?? null,
      rating,
      body,
      isUpdate: false,
      publishedAt: `${date}T05:00:00.000Z`,
      reviewUrl: null,
      originalRating: rating,
      csMemberId: resolve(row.G),
      bonusDecision: isDuplicate ? 'DUPLICATE' : null,
      isDeductionExempt: isExempt,
    };
    const stored =
      storedReviews.find((entry) => entry.id === review.id) ??
      matchStoredReview(review, [...unmatchedStored]);

    if (stored === undefined) {
      reviewsToCreate.push(review);
    } else {
      const data = buildReviewPatch(stored, review);

      unmatchedStored.delete(stored);

      if (Object.keys(data).length > 0) {
        reviewsToUpdate.push({ id: stored.id, data });
      }
    }

    if (review.csMemberId === null || isDuplicate) {
      continue;
    }

    const amount = readNumber(row.K) ?? 0;
    const isFiveStar = rating === 5;

    lines.push({
      ...EMPTY_LINE_FIELDS,
      month,
      key: `review:${stored?.id ?? review.id}`,
      memberId: review.csMemberId,
      column: isFiveStar ? 'REVIEW' : 'BAD_REVIEW',
      kind: isFiveStar ? 'FIVE_STAR_REVIEW' : 'BAD_REVIEW',
      date,
      appName: review.appName,
      label: review.storeName ?? review.shopDomain,
      url: stored?.reviewUrl ?? null,
      rating,
      reviewLength: (row.D ?? '').length,
      baseAmount: isFiveStar
        ? amount
        : -readBadReviewDeduction(readConfig(month), rating),
      amount,
      unpaidReason: !isFiveStar && amount === 0 ? 'EXEMPT' : null,
    });
  }

  // --- Upsells, testimonials and handled bad reviews.
  const items: ImportedItem[] = [];

  for (const row of listRows(readTab(ITEM_TAB), 3)) {
    const month = readMonth(row.A);
    const kind = ITEM_KINDS[normalize(row.C)];
    const memberId = resolve(row.B);

    if (month === null || memberId === null) {
      continue;
    }

    const status = ITEM_STATUSES[normalize(row.H)];

    if (kind === undefined || status === undefined) {
      throw new Error(
        `"${ITEM_TAB}" has an unknown kind or status: ${row.C} / ${row.H}`,
      );
    }

    const occurredOn = readSheetDate(row.J);
    const note =
      [
        readText(row.I),
        readUrl(row.G) === null && normalize(row.G) !== 'crisp'
          ? readText(row.G)
          : null,
      ]
        .filter(
          (part, index, parts) =>
            part !== null && parts.indexOf(part) === index,
        )
        .join(' · ') || null;
    const item: ImportedItem = {
      id: buildId(['item', row.C ?? '', row.E ?? '', month, row.J ?? '']),
      name: `${row.C ?? ''} · ${row.E ?? ''}`,
      kind,
      status,
      memberId,
      occurredOn,
      appName: readAppName(row.D),
      shopDomain: readText(row.E),
      chatUrl: readUrl(row.G),
      note,
      oldPlanPrice: kind === 'UPSELL' ? (readNumber(row.K) ?? 0) : null,
      newPlanPrice: readNumber(row.L),
      trialEndsOn: readSheetDate(row.N),
      reviewId: null,
      shiftId: null,
      quantity: 1,
      manualAmount: null,
      submittedById: null,
      decidedById: null,
      decidedAt: null,
      decisionNote:
        status === 'REJECTED' || status === 'CANCELLED'
          ? readText(row.H)
          : null,
    };

    // The sheet's month was typed by hand; an item must not be paid again in
    // the month its dates point to.
    items.push(
      getBonusItemMonth(item) === month
        ? item
        : { ...item, occurredOn: `${month}-01`, trialEndsOn: null },
    );

    const amount = readNumber(row.F) ?? 0;

    lines.push({
      ...EMPTY_LINE_FIELDS,
      month,
      key: `item:${item.id}`,
      memberId,
      column: ITEM_COLUMNS[kind] ?? 'UPSELL',
      kind,
      date: occurredOn,
      appName: item.appName,
      label: item.shopDomain,
      url: item.chatUrl,
      note,
      baseAmount: amount,
      amount: status === 'APPROVED' ? amount : 0,
      unpaidReason: status === 'APPROVED' ? null : status,
      itemId: item.id,
      itemStatus: status,
    });
  }

  // --- Process violations.
  for (const row of listRows(readTab(VIOLATION_TAB), 19)) {
    const date = readSheetDate(row.A);
    const memberId = resolve(row.C);

    if (date === null || memberId === null) {
      continue;
    }

    const kind = VIOLATION_KINDS[normalize(row.D)];

    if (kind === undefined) {
      throw new Error(`"${VIOLATION_TAB}" has an unknown mistake: ${row.D}`);
    }

    const amount = readNumber(row.F) ?? 0;
    const quantity = readNumber(row.E) ?? 1;
    const id = buildId(['violation', row.A, row.C, row.D, row.G ?? '']);
    const isItem = kind !== 'LATE_CHECK_IN' && kind !== 'NO_CHECK_OUT';

    if (isItem) {
      items.push({
        id,
        name: `${row.D} · ${date}`,
        kind: kind as BonusItemKind,
        status: 'APPROVED',
        memberId,
        occurredOn: date,
        appName: null,
        shopDomain: null,
        chatUrl: readUrl(row.G),
        note: readText(row.J),
        oldPlanPrice: null,
        newPlanPrice: null,
        trialEndsOn: null,
        reviewId: null,
        shiftId: null,
        quantity: kind === 'ABSENCE' ? 1 : quantity,
        manualAmount: kind === 'ABSENCE' ? amount : null,
        submittedById: null,
        decidedById: null,
        decidedAt: null,
        decisionNote: null,
      });
    }

    lines.push({
      ...EMPTY_LINE_FIELDS,
      month: date.slice(0, 7),
      key: `item:${id}`,
      memberId,
      column: 'VIOLATION',
      kind,
      date,
      url: readUrl(row.G),
      note: readText(row.J),
      quantity,
      baseAmount: -amount,
      amount: -amount,
      itemId: isItem ? id : null,
      itemStatus: isItem ? 'APPROVED' : null,
    });
  }

  // --- FHRT.
  const inputsByMonth = new Map<string, Record<string, BonusMemberInput>>();

  for (const row of listRows(readTab(FHRT_TAB), 2)) {
    const month = readMonth(row.A);
    const midaSeconds = readSheetSeconds(row.C);
    const bloySeconds = readSheetSeconds(row.D);
    const memberId =
      midaSeconds === null && bloySeconds === null ? null : resolve(row.B);

    if (month === null || memberId === null) {
      continue;
    }

    inputsByMonth.set(month, {
      ...inputsByMonth.get(month),
      [memberId]: { midaSeconds, bloySeconds, isPolicyViolation: false },
    });

    const amount = readNumber(row.G) ?? 0;

    if (amount > 0) {
      lines.push({
        ...EMPTY_LINE_FIELDS,
        month,
        key: `fhrt:${memberId}`,
        memberId,
        column: 'FHRT',
        kind: 'TOP_FHRT',
        rank: readNumber(row.F),
        baseAmount: amount,
        amount,
      });
    }
  }

  // --- The months, with the sheet's own KPI and FHRT rules on its amounts.
  const nameById = new Map([
    ...people.map(({ memberId, names }) => [memberId, names[0]] as const),
    ...[...formerNameByKey.values()].map(
      (name) => [buildFormerMemberId(name), name] as const,
    ),
  ]);

  const buildMonth = (month: string): ImportedMonth => {
    const config = readConfig(month);
    const hasKpi =
      config.kpiBloy !== null ||
      config.kpiMida !== null ||
      config.kpiFraud !== null;
    const inputs = inputsByMonth.get(month) ?? {};
    const rawLines = lines.filter((line) => line.month === month);
    const countReviews = (memberId: string, appName: string | null): number =>
      rawLines.filter(
        (line) =>
          line.kind === 'FIVE_STAR_REVIEW' &&
          line.memberId === memberId &&
          line.appName === appName,
      ).length;
    const monthLines = rawLines.map(({ month: _month, ...line }): BonusLine => {
      if (
        line.kind !== 'FIVE_STAR_REVIEW' ||
        !hasKpi ||
        config.bcMemberIds.includes(line.memberId)
      ) {
        return line;
      }

      if (line.appName === null) {
        return { ...line, amount: 0, unpaidReason: 'NO_APP' };
      }

      const target = readKpi(config, line.appName);

      return target !== null &&
        countReviews(line.memberId, line.appName) < target
        ? { ...line, amount: 0, unpaidReason: 'KPI_NOT_MET' }
        : line;
    });
    const members = [
      ...new Set([
        ...Object.keys(inputs),
        ...monthLines.map((line) => line.memberId),
      ]),
    ].map((memberId): BonusMemberSheet => {
      const memberLines = monthLines.filter(
        (line) => line.memberId === memberId,
      );
      const isBc = config.bcMemberIds.includes(memberId);
      const { midaSeconds, bloySeconds } = inputs[memberId] ?? {
        midaSeconds: null,
        bloySeconds: null,
      };
      const averageSeconds = computeAverageSeconds({
        midaSeconds,
        bloySeconds,
      });
      const isFailed =
        !isBc &&
        averageSeconds !== null &&
        averageSeconds >= FHRT_LIMIT_SECONDS;
      const totalBonus = isFailed ? 0 : sumColumns(memberLines, BONUS_COLUMNS);
      const totalDeduction = sumColumns(memberLines, DEDUCTION_COLUMNS);
      const kpiMisses = ['BLOY', 'MIDA', 'FRAUD'].flatMap(
        (appName): BonusKpiMiss[] => {
          const target = readKpi(config, appName);
          const count = countReviews(memberId, appName);

          return isBc || target === null || count === 0 || count >= target
            ? []
            : [{ appName, count, target }];
        },
      );

      return {
        memberId,
        memberName: nameById.get(memberId) ?? null,
        isBc,
        columns: Object.fromEntries(
          [...BONUS_COLUMNS, ...DEDUCTION_COLUMNS].map((column) => [
            column,
            sumColumns(memberLines, [column]),
          ]),
        ) as Record<BonusColumn, number>,
        totalBonus,
        totalDeduction,
        net: totalBonus + totalDeduction,
        midaSeconds,
        bloySeconds,
        averageSeconds,
        // The sheet kept no FHRT before its first month.
        fhrtState:
          isBc || averageSeconds === null
            ? 'NOT_REQUIRED'
            : isFailed
              ? 'FAILED'
              : 'PASSED',
        isPolicyViolation: false,
        kpiMisses,
      };
    });

    const bcMemberIdsBefore = readConfig(
      addMonthsToMonthValue(month, -1),
    ).bcMemberIds;

    return {
      month,
      // Later months take their BC list from here.
      configPatch:
        month === firstMonth ||
        bcMemberIdsBefore.length !== config.bcMemberIds.length
          ? { bcMemberIds: config.bcMemberIds }
          : null,
      memberInputs: inputs,
      snapshot: { config, members, lines: monthLines, isImported: true },
    };
  };

  const sheetMonths = [
    ...new Set([...lines.map((line) => line.month), ...inputsByMonth.keys()]),
  ]
    .filter((month) => month <= lastClosedMonth)
    .sort();
  const [firstMonth] = sheetMonths;
  const closedMonths = new Set(
    storedMonths.flatMap((row) => (row.closedAt === null ? [] : [row.month])),
  );

  // --- Compare with the payout table the sheet has open.
  const payout = readTab(PAYOUT_TAB);
  const checkedMonth = readMonth(payout.get(6)?.B) ?? '';
  const checked = sheetMonths.includes(checkedMonth)
    ? buildMonth(checkedMonth).snapshot
    : null;
  const mismatches =
    checked === null ? [`No figures for ${checkedMonth}.`] : [];

  for (
    let rowNumber = FIRST_PAYOUT_ROW;
    rowNumber <= LAST_PAYOUT_ROW;
    rowNumber += 1
  ) {
    const row = payout.get(rowNumber);
    const memberId = resolve(row?.A);

    if (row === undefined || memberId === null || checked === null) {
      continue;
    }

    const member = checked.members.find((entry) => entry.memberId === memberId);
    const figures: [string, string | undefined, number][] = [
      ['Review 5★', row.B, member?.columns.REVIEW ?? 0],
      ['FHRT', row.C, member?.columns.FHRT ?? 0],
      ['Upsell', row.D, member?.columns.UPSELL ?? 0],
      ['Testimonial', row.E, member?.columns.TESTIMONIAL ?? 0],
      ['Xử lý review xấu', row.F, member?.columns.BAD_REVIEW_HANDLING ?? 0],
      ['Tổng thưởng', row.G, member?.totalBonus ?? 0],
      ['Review xấu', row.H, member?.columns.BAD_REVIEW ?? 0],
      ['Vi phạm', row.I, member?.columns.VIOLATION ?? 0],
      ['Thực nhận', row.K, member?.net ?? 0],
    ];

    for (const [label, sheetValue, value] of figures) {
      if ((readNumber(sheetValue) ?? 0) !== value) {
        mismatches.push(
          `${row.A} / ${label}: sheet ${sheetValue}, CRM ${value}`,
        );
      }
    }
  }

  return {
    reviewsToCreate,
    reviewsToUpdate,
    itemsToCreate: items.filter((item) => !storedItemIds.includes(item.id)),
    months: sheetMonths
      .filter((month) => !closedMonths.has(month))
      .map(buildMonth),
    skippedMonths: sheetMonths.filter((month) => closedMonths.has(month)),
    formerNames: [...formerNameByKey.values()],
    unmatchedCurrentNames,
    mismatches,
    checkedMonth,
  };
};
