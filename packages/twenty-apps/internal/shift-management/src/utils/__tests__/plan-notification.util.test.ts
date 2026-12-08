import { describe, expect, it } from 'vitest';

import { planNotification } from '../plan-notification.util';

type TestMember = Parameters<typeof planNotification>[0]['members'][number];

const buildMember = (
  memberId: string | null,
  role: string,
  isActive = true,
): TestMember => ({ memberId, memberRole: role, isActive });

const MEMBERS = [
  buildMember('admin-1', 'ADMIN'),
  buildMember('manager-1', 'MANAGER'),
  buildMember('manager-2', 'MANAGER'),
  buildMember('cs-1', 'CS'),
  buildMember('cs-2', 'CS'),
  buildMember('manager-gone', 'MANAGER', false),
];

const plan = (
  overrides: Partial<Parameters<typeof planNotification>[0]> = {},
) =>
  planNotification({
    recipients: 'MANAGERS',
    includeCtvGroup: false,
    actorMemberId: null,
    members: MEMBERS,
    dedupeKey: 'shift.cancelled:shift-1',
    existingKeys: [],
    ...overrides,
  });

const recipientIds = (rows: { recipientMemberId: string | null }[]) =>
  rows.map((row) => row.recipientMemberId);

describe('planNotification', () => {
  describe('MANAGERS', () => {
    it('plans one row per active manager and admin, not for CS or inactive members', () => {
      expect(recipientIds(plan().rows)).toEqual([
        'admin-1',
        'manager-1',
        'manager-2',
      ]);
    });

    it('skips a row that has no workspace member', () => {
      const { rows } = plan({
        members: [
          buildMember(null, 'MANAGER'),
          buildMember('manager-1', 'MANAGER'),
        ],
      });

      expect(recipientIds(rows)).toEqual(['manager-1']);
    });

    it('plans a member with two rows once', () => {
      const { rows } = plan({
        members: [
          buildMember('manager-1', 'MANAGER'),
          buildMember('manager-1', 'MANAGER'),
        ],
      });

      expect(recipientIds(rows)).toEqual(['manager-1']);
    });

    it('excludes the actor, who needs no notice of their own action', () => {
      const { rows } = plan({ actorMemberId: 'manager-1' });

      expect(recipientIds(rows)).toEqual(['admin-1', 'manager-2']);
    });

    it('drops nobody when the actor is the system', () => {
      expect(plan({ actorMemberId: null }).rows).toHaveLength(3);
    });

    it('tells the managers who stay, not the one leaving nor the admin acting', () => {
      const { rows } = plan({
        actorMemberId: 'admin-1',
        excludedMemberIds: ['manager-1'],
      });

      expect(recipientIds(rows)).toEqual(['manager-2']);
    });
  });

  describe('explicit recipients', () => {
    it('plans the listed members in order', () => {
      const { rows } = plan({ recipients: ['cs-2', 'cs-1'] });

      expect(recipientIds(rows)).toEqual(['cs-2', 'cs-1']);
    });

    it('excludes the actor', () => {
      const { rows } = plan({
        recipients: ['cs-1', 'cs-2'],
        actorMemberId: 'cs-1',
      });

      expect(recipientIds(rows)).toEqual(['cs-2']);
    });

    it('plans a repeated id once', () => {
      const { rows } = plan({ recipients: ['cs-1', 'cs-1'] });

      expect(recipientIds(rows)).toEqual(['cs-1']);
    });

    it('drops a member whose only row is inactive', () => {
      const { rows } = plan({ recipients: ['manager-gone', 'cs-1'] });

      expect(recipientIds(rows)).toEqual(['cs-1']);
    });

    it('keeps a member with no row, such as a workspace admin', () => {
      const { rows } = plan({ recipients: ['workspace-admin'] });

      expect(recipientIds(rows)).toEqual(['workspace-admin']);
    });

    it('plans nothing for an empty list', () => {
      expect(plan({ recipients: [] }).rows).toEqual([]);
    });
  });

  describe('dedupeKey', () => {
    it('stores each member row as <dedupeKey>:<recipientMemberId>', () => {
      const { rows } = plan({ recipients: ['cs-1'] });

      expect(rows).toEqual([
        {
          recipientMemberId: 'cs-1',
          dedupeKey: 'shift.cancelled:shift-1:cs-1',
        },
      ]);
    });

    it('plans nothing when the same dedupeKey has already been written', () => {
      const first = plan({ includeCtvGroup: true });
      const second = plan({
        includeCtvGroup: true,
        existingKeys: first.rows.map((row) => row.dedupeKey),
      });

      expect(first.rows.length).toBeGreaterThan(0);
      expect(second.rows).toEqual([]);
    });

    it('plans only the recipients that have no stored key yet', () => {
      const { rows } = plan({
        existingKeys: ['shift.cancelled:shift-1:manager-1'],
      });

      expect(recipientIds(rows)).toEqual(['admin-1', 'manager-2']);
    });

    it('treats another dedupeKey as a new notification', () => {
      const { rows } = plan({
        dedupeKey: 'shift.cancelled:shift-2',
        existingKeys: ['shift.cancelled:shift-1:manager-1'],
      });

      expect(rows).toHaveLength(3);
    });

    it('refuses an empty dedupeKey, which would collide across notifications', () => {
      expect(() => plan({ dedupeKey: '' })).toThrow(/dedupeKey/);
    });
  });

  describe('CTV group', () => {
    it('plans a group row with no recipient and the :ctv key', () => {
      const { rows } = plan({ recipients: [], includeCtvGroup: true });

      expect(rows).toEqual([
        { recipientMemberId: null, dedupeKey: 'shift.cancelled:shift-1:ctv' },
      ]);
    });

    it('plans no group row unless asked', () => {
      const { rows } = plan({ includeCtvGroup: false });

      expect(rows.some((row) => row.recipientMemberId === null)).toBe(false);
    });

    it('puts the group row after the member rows', () => {
      const { rows } = plan({ recipients: ['cs-1'], includeCtvGroup: true });

      expect(recipientIds(rows)).toEqual(['cs-1', null]);
    });

    it('drops the group row once its key exists, keeping the members', () => {
      const { rows } = plan({
        recipients: ['cs-1'],
        includeCtvGroup: true,
        existingKeys: ['shift.cancelled:shift-1:ctv'],
      });

      expect(recipientIds(rows)).toEqual(['cs-1']);
    });

    it('does not drop the group row because the actor is a member', () => {
      const { rows } = plan({
        recipients: [],
        includeCtvGroup: true,
        actorMemberId: 'cs-1',
      });

      expect(recipientIds(rows)).toEqual([null]);
    });
  });
});
