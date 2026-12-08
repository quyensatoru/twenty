import { describe, expect, it } from 'vitest';

import { type ShiftMemberRow } from '../../types/shift-member-row';
import { buildMemberEntries } from '../build-member-entries.util';

const buildRow = (overrides: Partial<ShiftMemberRow> = {}): ShiftMemberRow => ({
  id: 'row-1',
  memberId: 'workspace-member-1',
  memberRole: 'CS',
  crispName: 'Lan',
  mattermostUserId: 'mm-lan',
  isActive: true,
  leftAt: null,
  ...overrides,
});

describe('buildMemberEntries', () => {
  it('joins the workspace member name and email and adds the warnings', () => {
    expect(
      buildMemberEntries(
        [buildRow({ mattermostUserId: null })],
        [
          {
            id: 'workspace-member-1',
            name: 'Lan Nguyen',
            email: 'lan@example.com',
          },
        ],
      ),
    ).toEqual([
      {
        ...buildRow({ mattermostUserId: null }),
        name: 'Lan Nguyen',
        email: 'lan@example.com',
        warnings: ['NO_MATTERMOST'],
      },
    ]);
  });

  it('keeps a row whose workspace member is gone, with no name', () => {
    const [entry] = buildMemberEntries([buildRow({ memberId: null })], []);

    expect(entry).toMatchObject({ name: null, email: null });
  });

  it('keeps the order of the rows', () => {
    const entries = buildMemberEntries(
      [buildRow({ id: 'a' }), buildRow({ id: 'b' })],
      [],
    );

    expect(entries.map((entry) => entry.id)).toEqual(['a', 'b']);
  });

  it('warns on both active members who share one Mattermost id', () => {
    const entries = buildMemberEntries(
      [
        buildRow({ id: 'a', memberId: 'workspace-member-1' }),
        buildRow({ id: 'b', memberId: 'workspace-member-2' }),
        buildRow({ id: 'c', memberId: 'workspace-member-3', isActive: false }),
      ],
      [],
    );

    expect(entries.map((entry) => entry.warnings)).toEqual([
      ['DUPLICATE_MATTERMOST'],
      ['DUPLICATE_MATTERMOST'],
      [],
    ]);
  });

  it('does not warn when the shared id sits on a member who left', () => {
    const entries = buildMemberEntries(
      [
        buildRow({ id: 'a', memberId: 'workspace-member-1' }),
        buildRow({ id: 'b', memberId: 'workspace-member-2', isActive: false }),
      ],
      [],
    );

    expect(entries[0].warnings).toEqual([]);
  });
});
