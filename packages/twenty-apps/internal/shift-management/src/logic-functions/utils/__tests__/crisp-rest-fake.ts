import { buildRestFilter } from '../../../utils/build-rest-filter.util';
import {
  type CrispObjectName,
  type CrispPage,
  type CrispPageRequest,
} from '../request-crisp-page.util';

type Row = Record<string, unknown>;
type Condition = Record<string, unknown>;

// The TEXT fields of customer-support's objects that the shift app reads.
const TEXT_FIELDS: Record<CrispObjectName, Set<string>> = {
  crispMessages: new Set(['text', 'senderName', 'messageType', 'fingerprint']),
  crispConversations: new Set([
    'visitorName',
    'visitorEmail',
    'appName',
    'shopDomain',
    'lastMessageExcerpt',
    'operatorName',
    'country',
    'sessionId',
    'websiteId',
  ]),
};

const readComparable = (value: unknown): number | string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)
    ? Date.parse(value)
    : (value as string);

const likeToRegExp = (pattern: string): RegExp =>
  new RegExp(
    `^${pattern
      .split('%')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))
      .join('.*')}$`,
    'is',
  );

export const matchesFilter = (row: Row, filter: Condition): boolean =>
  Object.entries(filter).every(([key, condition]) => {
    if (key === 'and') {
      return (condition as Condition[]).every((clause) =>
        matchesFilter(row, clause),
      );
    }

    if (key === 'or') {
      return (condition as Condition[]).some((clause) =>
        matchesFilter(row, clause),
      );
    }

    return Object.entries(condition as Condition).every(
      ([operator, operand]) => {
        const value = row[key];
        const isSet = value !== null && value !== undefined;

        switch (operator) {
          case 'eq':
            return value === operand;
          case 'in':
            return (operand as unknown[]).includes(value);
          case 'gt':
            return isSet && readComparable(value) > readComparable(operand);
          case 'gte':
            return isSet && readComparable(value) >= readComparable(operand);
          case 'lt':
            return isSet && readComparable(value) < readComparable(operand);
          case 'lte':
            return isSet && readComparable(value) <= readComparable(operand);
          case 'is':
            return operand === 'NULL' ? !isSet : isSet;
          case 'ilike':
            return (
              typeof value === 'string' &&
              likeToRegExp(operand as string).test(value)
            );
          default:
            throw new Error(`Unsupported operator ${operator}`);
        }
      },
    );
  });

export const compareRows = (
  left: Row,
  right: Row,
  orderBy: Record<string, string>[],
): number => {
  for (const clause of orderBy) {
    const [field, direction] = Object.entries(clause)[0];
    const leftValue = readComparable(left[field]);
    const rightValue = readComparable(right[field]);

    if (leftValue !== rightValue) {
      const order = leftValue < rightValue ? -1 : 1;

      return direction.startsWith('Desc') ? -order : order;
    }
  }

  return 0;
};

// Stands in for requestCrispPage: honours filter, order, limit and cursor like
// the REST API, and answers '' for a NULL text field as the live API does.
export const createCrispPageFake =
  (
    tables: () => Partial<Record<CrispObjectName, Row[]>>,
    onRequest: (request: CrispPageRequest) => void = () => {},
  ) =>
  async (request: CrispPageRequest): Promise<CrispPage<Row>> => {
    const { objectName, filter, orderBy, limit, startingAfter } = request;

    if (filter !== undefined) {
      // Throws on a filter the REST syntax cannot carry.
      buildRestFilter(filter);
    }

    onRequest(request);

    const rows = (tables()[objectName] ?? [])
      .filter((row) =>
        filter === undefined ? true : matchesFilter(row, filter),
      )
      .sort((left, right) => compareRows(left, right, orderBy));
    const start =
      startingAfter === undefined || startingAfter === null
        ? 0
        : Number(startingAfter);
    const end = start + limit;
    const textFields = TEXT_FIELDS[objectName];

    return {
      rows: rows
        .slice(start, end)
        .map((row) =>
          Object.fromEntries(
            Object.entries(row).map(([key, value]) => [
              key,
              value === null && textFields.has(key) ? '' : value,
            ]),
          ),
        ),
      hasNextPage: end < rows.length,
      endCursor: String(end),
    };
  };
