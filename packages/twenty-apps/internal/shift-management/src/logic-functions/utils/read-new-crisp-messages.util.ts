import {
  CRISP_SYNC_CURSOR_OVERLAP_MINUTES,
  CRISP_SYNC_INITIAL_LOOKBACK_HOURS,
  CRISP_SYNC_MESSAGE_LIMIT,
  QUERY_PAGE_SIZE,
} from '../../constants/query-limits';
import { type CrispMessageRow } from '../../types/crisp-message-row';
import { readCrispPage } from './read-crisp-records.util';
import { type CrispPage } from './request-crisp-page.util';

const MILLISECONDS_PER_MINUTE = 60_000;
const MILLISECONDS_PER_HOUR = 3_600_000;

// `at` is a whole millisecond: the API returns createdAt at millisecond
// precision while Postgres keeps microseconds, so a moment is matched as the
// range [at, at + 1 ms). `id` is the last id read inside that moment, or null
// once the moment was read in full.
export type CrispSyncCursor = { at: string | null; id: string | null };

export type NewCrispMessages = {
  messages: CrispMessageRow[];
  // Rows created just before the cursor that a slow commit may have hidden
  // from the previous run. They seed a replay but never move the cursor.
  lateMessages: CrispMessageRow[];
  next: CrispSyncCursor;
  isCapped: boolean;
};

const toIso = (milliseconds: number): string =>
  new Date(milliseconds).toISOString();

const readMillisecond = (row: CrispMessageRow): number =>
  Date.parse(row.createdAt);

const momentFilter = (milliseconds: number) => [
  { createdAt: { gte: toIso(milliseconds) } },
  { createdAt: { lt: toIso(milliseconds + 1) } },
];

// `hasMore` is true when the limit was reached, even if nothing is left.
const readUpTo = async ({
  filter,
  orderBy,
  limit,
}: {
  filter: Record<string, unknown>;
  orderBy: Record<string, string>[];
  limit: number;
}): Promise<{ rows: CrispMessageRow[]; hasMore: boolean }> => {
  const rows: CrispMessageRow[] = [];
  let after: string | null = null;

  while (rows.length < limit) {
    const page: CrispPage<CrispMessageRow> = await readCrispPage({
      objectName: 'crispMessages',
      filter,
      orderBy,
      limit: Math.min(QUERY_PAGE_SIZE, limit - rows.length),
      startingAfter: after,
    });

    rows.push(...page.rows);

    if (!page.hasNextPage || page.endCursor === null) {
      return { rows, hasMore: false };
    }

    after = page.endCursor;
  }

  return { rows, hasMore: true };
};

const readLateMessages = async (
  cursorAt: string,
  now: Date,
): Promise<CrispMessageRow[]> => {
  const { rows } = await readUpTo({
    filter: {
      and: [
        {
          createdAt: {
            gte: toIso(
              now.getTime() -
                CRISP_SYNC_CURSOR_OVERLAP_MINUTES * MILLISECONDS_PER_MINUTE,
            ),
          },
        },
        { createdAt: { lt: toIso(Date.parse(cursorAt) + 1) } },
      ],
    },
    orderBy: [{ createdAt: 'DescNullsLast' }, { id: 'DescNullsLast' }],
    limit: QUERY_PAGE_SIZE,
  });

  return rows;
};

// Keyset paging on (createdAt millisecond, id), at most CRISP_SYNC_MESSAGE_LIMIT
// rows a run. Every capped run moves the cursor forward, so a burst larger
// than the limit (an import writing thousands of rows in one moment) is worked
// off over several runs instead of being re-read forever.
export const readNewCrispMessages = async ({
  cursor,
  now,
}: {
  cursor: CrispSyncCursor;
  now: Date;
}): Promise<NewCrispMessages> => {
  const messages: CrispMessageRow[] = [];
  const capped = (next: CrispSyncCursor): NewCrispMessages => ({
    messages,
    lateMessages: [],
    next,
    isCapped: true,
  });

  if (cursor.at !== null && cursor.id !== null) {
    const rest = await readUpTo({
      filter: {
        and: [
          ...momentFilter(Date.parse(cursor.at)),
          { id: { gt: cursor.id } },
        ],
      },
      orderBy: [{ id: 'AscNullsLast' }],
      limit: CRISP_SYNC_MESSAGE_LIMIT,
    });

    messages.push(...rest.rows);

    if (rest.hasMore) {
      return capped({ at: cursor.at, id: rest.rows[rest.rows.length - 1].id });
    }
  }

  const from =
    cursor.at === null
      ? now.getTime() -
        CRISP_SYNC_INITIAL_LOOKBACK_HOURS * MILLISECONDS_PER_HOUR
      : Date.parse(cursor.at) + 1;
  const later = await readUpTo({
    filter: { createdAt: { gte: toIso(from) } },
    orderBy: [{ createdAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    limit: CRISP_SYNC_MESSAGE_LIMIT - messages.length,
  });

  if (!later.hasMore) {
    messages.push(...later.rows);

    const last = later.rows[later.rows.length - 1];

    return {
      messages,
      lateMessages:
        cursor.at === null ? [] : await readLateMessages(cursor.at, now),
      next: {
        at: last === undefined ? cursor.at : toIso(readMillisecond(last)),
        id: null,
      },
      isCapped: false,
    };
  }

  if (later.rows.length === 0) {
    return capped({ at: cursor.at, id: null });
  }

  const lastMoment = readMillisecond(later.rows[later.rows.length - 1]);
  const complete = later.rows.filter(
    (row) => readMillisecond(row) < lastMoment,
  );

  if (complete.length > 0) {
    messages.push(...complete);

    return capped({
      at: toIso(readMillisecond(complete[complete.length - 1])),
      id: null,
    });
  }

  // Everything read shares one moment: page through that moment by id.
  const moment = await readUpTo({
    filter: { and: momentFilter(lastMoment) },
    orderBy: [{ id: 'AscNullsLast' }],
    limit: CRISP_SYNC_MESSAGE_LIMIT - messages.length,
  });

  messages.push(...moment.rows);

  return capped({
    at: toIso(lastMoment),
    id: moment.hasMore ? moment.rows[moment.rows.length - 1].id : null,
  });
};
