import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  listAllCrispRecords,
  listCrispRecordsWhereIn,
  readCrispPage,
} from '../read-crisp-records.util';
import { requestCrispPage } from '../request-crisp-page.util';

const { restGet } = vi.hoisted(() => ({ restGet: vi.fn() }));

vi.mock('twenty-client-sdk/rest', () => ({
  RestApiClient: vi.fn(() => ({ get: restGet })),
}));

beforeEach(() => {
  restGet.mockReset();
});

describe('requestCrispPage', () => {
  it('asks the REST API as the application, depth 0, with filter, order and cursor', async () => {
    restGet.mockResolvedValue({
      data: { crispMessages: [{ id: 'message-1' }] },
      pageInfo: { hasNextPage: true, endCursor: 'cursor-1' },
      totalCount: 3,
    });

    const page = await requestCrispPage({
      objectName: 'crispMessages',
      filter: {
        and: [
          { conversationId: { eq: 'conversation-1' } },
          { sentAt: { gte: '2026-12-08T07:00:00.000Z' } },
        ],
      },
      orderBy: [{ sentAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
      limit: 200,
      startingAfter: 'cursor-0',
    });

    expect(restGet).toHaveBeenCalledWith('/rest/crispMessages', {
      query: {
        filter:
          'and(conversationId[eq]:"conversation-1",sentAt[gte]:"2026-12-08T07:00:00.000Z")',
        order_by: 'sentAt[AscNullsLast],id[AscNullsLast]',
        limit: 200,
        depth: 0,
        starting_after: 'cursor-0',
      },
    });
    expect(page).toEqual({
      rows: [{ id: 'message-1' }],
      hasNextPage: true,
      endCursor: 'cursor-1',
    });
  });

  it('sends no filter or cursor when there is none', async () => {
    restGet.mockResolvedValue({ data: {} });

    const page = await requestCrispPage({
      objectName: 'crispMessages',
      orderBy: [{ createdAt: 'DescNullsLast' }],
      limit: 1,
    });

    expect(restGet.mock.calls[0][1].query).toMatchObject({
      filter: undefined,
      starting_after: undefined,
    });
    expect(page).toEqual({ rows: [], hasNextPage: false, endCursor: null });
  });
});

describe('readCrispPage', () => {
  it("turns the '' of an unset text field into null", async () => {
    restGet.mockResolvedValue({
      data: {
        crispConversations: [
          { id: 'conversation-1', shopDomain: '', appName: 'MIDA' },
        ],
      },
      pageInfo: { hasNextPage: false, endCursor: 'x' },
    });

    const page = await readCrispPage({
      objectName: 'crispConversations',
      orderBy: [{ id: 'AscNullsLast' }],
      limit: 1,
    });

    expect(page.rows).toEqual([
      { id: 'conversation-1', shopDomain: null, appName: 'MIDA' },
    ]);
  });
});

describe('listAllCrispRecords', () => {
  it('follows the end cursor until the last page', async () => {
    restGet
      .mockResolvedValueOnce({
        data: { crispMessages: [{ id: 'message-1' }] },
        pageInfo: { hasNextPage: true, endCursor: 'cursor-1' },
      })
      .mockResolvedValueOnce({
        data: { crispMessages: [{ id: 'message-2' }] },
        pageInfo: { hasNextPage: false, endCursor: 'cursor-2' },
      });

    const rows = await listAllCrispRecords({
      objectName: 'crispMessages',
      filter: { conversationId: { eq: 'conversation-1' } },
      orderBy: [{ id: 'AscNullsLast' }],
    });

    expect(rows).toEqual([{ id: 'message-1' }, { id: 'message-2' }]);
    expect(restGet.mock.calls[1][1].query).toMatchObject({
      starting_after: 'cursor-1',
    });
  });
});

describe('listCrispRecordsWhereIn', () => {
  it('splits more than 50 values into chunks of 50 and merges the rows', async () => {
    const ids = Array.from({ length: 120 }, (_, index) => `id-${index}`);

    restGet.mockImplementation(async () => ({
      data: {
        crispConversations: [{ id: `row-${restGet.mock.calls.length}` }],
      },
      pageInfo: { hasNextPage: false, endCursor: null },
    }));

    const rows = await listCrispRecordsWhereIn({
      objectName: 'crispConversations',
      field: 'id',
      values: [...ids, 'id-0'],
      orderBy: [{ id: 'AscNullsLast' }],
    });

    const filters = restGet.mock.calls.map(
      ([, options]) => options.query.filter as string,
    );

    expect(filters).toHaveLength(3);
    expect(filters.map((filter) => filter.split(',').length)).toEqual([
      50, 50, 20,
    ]);
    expect(filters[0].startsWith('id[in]:["id-0","id-1"')).toBe(true);
    expect(rows).toEqual([{ id: 'row-1' }, { id: 'row-2' }, { id: 'row-3' }]);
  });

  it('keeps the other conditions on every chunk', async () => {
    restGet.mockResolvedValue({ data: { crispMessages: [] } });

    await listCrispRecordsWhereIn({
      objectName: 'crispMessages',
      field: 'conversationId',
      values: ['a', 'b'],
      conditions: [{ messageType: { eq: 'note' } }],
      orderBy: [{ id: 'AscNullsLast' }],
    });

    expect(restGet.mock.calls[0][1].query.filter).toBe(
      'and(conversationId[in]:["a","b"],messageType[eq]:"note")',
    );
  });

  it('asks nothing for an empty list', async () => {
    expect(
      await listCrispRecordsWhereIn({
        objectName: 'crispConversations',
        field: 'id',
        values: [],
        orderBy: [{ id: 'AscNullsLast' }],
      }),
    ).toEqual([]);
    expect(restGet).not.toHaveBeenCalled();
  });
});
