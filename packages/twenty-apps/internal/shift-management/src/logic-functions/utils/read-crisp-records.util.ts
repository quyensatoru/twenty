import {
  QUERY_PAGE_LIMIT,
  QUERY_PAGE_SIZE,
} from '../../constants/query-limits';
import { REST_IN_FILTER_MAX_VALUES } from '../../utils/build-rest-filter.util';
import { normalizeEmptyText } from './normalize-api-client.util';
import {
  type CrispObjectName,
  type CrispPage,
  type CrispPageRequest,
  requestCrispPage,
} from './request-crisp-page.util';

export const readCrispPage = async <TRow>(
  request: CrispPageRequest,
): Promise<CrispPage<TRow>> => {
  const page = await requestCrispPage(request);

  return {
    ...page,
    rows: page.rows.map((row) => normalizeEmptyText(row) as TRow),
  };
};

// Every matching row, page by page. Past the page limit it throws rather than
// hand back a partial list, like listAllPages.
export const listAllCrispRecords = async <TRow>({
  objectName,
  filter,
  orderBy,
}: {
  objectName: CrispObjectName;
  filter: Record<string, unknown>;
  orderBy: Record<string, string>[];
}): Promise<TRow[]> => {
  const rows: TRow[] = [];
  let startingAfter: string | null = null;

  for (let page = 0; page < QUERY_PAGE_LIMIT; page += 1) {
    const result: CrispPage<TRow> = await readCrispPage<TRow>({
      objectName,
      filter,
      orderBy,
      limit: QUERY_PAGE_SIZE,
      startingAfter,
    });

    rows.push(...result.rows);

    if (!result.hasNextPage || result.endCursor === null) {
      return rows;
    }

    startingAfter = result.endCursor;
  }

  throw new Error(`Too many ${objectName} records to read in one run.`);
};

// Rows whose `field` is one of `values`, read in chunks the URL can hold and
// merged in chunk order.
export const listCrispRecordsWhereIn = async <TRow>({
  objectName,
  field,
  values,
  conditions = [],
  orderBy,
}: {
  objectName: CrispObjectName;
  field: string;
  values: string[];
  conditions?: Record<string, unknown>[];
  orderBy: Record<string, string>[];
}): Promise<TRow[]> => {
  const uniqueValues = [...new Set(values)];
  const rows: TRow[] = [];

  for (
    let start = 0;
    start < uniqueValues.length;
    start += REST_IN_FILTER_MAX_VALUES
  ) {
    const inCondition = {
      [field]: {
        in: uniqueValues.slice(start, start + REST_IN_FILTER_MAX_VALUES),
      },
    };

    rows.push(
      ...(await listAllCrispRecords<TRow>({
        objectName,
        filter:
          conditions.length === 0
            ? inCondition
            : { and: [inCondition, ...conditions] },
        orderBy,
      })),
    );
  }

  return rows;
};
