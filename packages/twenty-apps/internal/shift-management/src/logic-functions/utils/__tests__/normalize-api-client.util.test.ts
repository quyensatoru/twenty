import { describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import {
  normalizeApiClient,
  normalizeApiResult,
} from '../normalize-api-client.util';

describe('normalizeApiResult', () => {
  it("turns '' into null on every node of a connection, keeping pageInfo", () => {
    expect(
      normalizeApiResult({
        shifts: {
          edges: [
            { node: { id: 'shift-1', requestId: '', handoverNote: 'ok' } },
          ],
          pageInfo: { hasNextPage: false, endCursor: '' },
        },
      }),
    ).toEqual({
      shifts: {
        edges: [
          { node: { id: 'shift-1', requestId: null, handoverNote: 'ok' } },
        ],
        pageInfo: { hasNextPage: false, endCursor: '' },
      },
    });
  });

  it('normalizes a mutation result and a list of created records', () => {
    expect(
      normalizeApiResult({
        createShiftRequest: { id: 'request-1', substituteMemberId: '' },
      }),
    ).toEqual({
      createShiftRequest: { id: 'request-1', substituteMemberId: null },
    });
    expect(
      normalizeApiResult({
        createShifts: [{ id: 'shift-1', cancelReason: '' }],
      }),
    ).toEqual({ createShifts: [{ id: 'shift-1', cancelReason: null }] });
  });

  it('leaves composite parts, JSON values and arrays as they are', () => {
    const node = {
      id: 'member-1',
      name: { firstName: '', lastName: 'Nguyen' },
      content: { text: '' },
      allowedMemberIds: [''],
    };

    expect(
      normalizeApiResult({ workspaceMembers: { edges: [{ node }] } }),
    ).toEqual({ workspaceMembers: { edges: [{ node }] } });
  });
});

describe('normalizeApiClient', () => {
  it('normalizes what both query and mutation answer', async () => {
    const client: ApiClient = {
      query: vi.fn(async () => ({
        shiftMembers: { edges: [{ node: { mattermostUserId: '' } }] },
      })),
      mutation: vi.fn(async () => ({ updateShift: { cancelledById: '' } })),
    };
    const normalized = normalizeApiClient(client);

    expect(await normalized.query({ shiftMembers: {} })).toEqual({
      shiftMembers: { edges: [{ node: { mattermostUserId: null } }] },
    });
    expect(await normalized.mutation({ updateShift: {} })).toEqual({
      updateShift: { cancelledById: null },
    });
    expect(client.query).toHaveBeenCalledWith({ shiftMembers: {} });
  });
});
