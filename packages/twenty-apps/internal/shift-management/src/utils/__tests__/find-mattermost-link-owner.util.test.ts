import { describe, expect, it } from 'vitest';

import { type ShiftMemberRow } from '../../types/shift-member-row';
import { findMattermostLinkOwner } from '../find-mattermost-link-owner.util';

const buildRow = (overrides: Partial<ShiftMemberRow> = {}): ShiftMemberRow => ({
  id: 'row-lan',
  memberId: 'workspace-member-lan',
  memberRole: 'CS',
  crispName: 'Lan',
  mattermostUserId: 'mm-lan',
  isActive: true,
  leftAt: null,
  ...overrides,
});

describe('findMattermostLinkOwner', () => {
  it('finds another active member who already has the id', () => {
    expect(
      findMattermostLinkOwner([buildRow()], {
        mattermostUserId: 'mm-lan',
        workspaceMemberId: 'workspace-member-vy',
      }),
    ).toMatchObject({ id: 'row-lan', memberId: 'workspace-member-lan' });
  });

  it('compares the id trimmed', () => {
    expect(
      findMattermostLinkOwner([buildRow({ mattermostUserId: ' mm-lan ' })], {
        mattermostUserId: 'mm-lan  ',
        workspaceMemberId: 'workspace-member-vy',
      }),
    ).not.toBeNull();
  });

  it('ignores the member being saved, including their old inactive row', () => {
    expect(
      findMattermostLinkOwner(
        [buildRow(), buildRow({ id: 'row-lan-old', isActive: false })],
        {
          mattermostUserId: 'mm-lan',
          workspaceMemberId: 'workspace-member-lan',
        },
      ),
    ).toBeNull();
  });

  it('ignores a member who left', () => {
    expect(
      findMattermostLinkOwner([buildRow({ isActive: false })], {
        mattermostUserId: 'mm-lan',
        workspaceMemberId: 'workspace-member-vy',
      }),
    ).toBeNull();
  });

  it('finds nothing for an empty id', () => {
    expect(
      findMattermostLinkOwner([buildRow({ mattermostUserId: '' })], {
        mattermostUserId: '  ',
        workspaceMemberId: 'workspace-member-vy',
      }),
    ).toBeNull();
    expect(
      findMattermostLinkOwner([buildRow()], {
        mattermostUserId: null,
        workspaceMemberId: 'workspace-member-vy',
      }),
    ).toBeNull();
  });

  it('finds nothing when the id is someone else’s different id', () => {
    expect(
      findMattermostLinkOwner([buildRow()], {
        mattermostUserId: 'mm-vy',
        workspaceMemberId: 'workspace-member-vy',
      }),
    ).toBeNull();
  });
});
