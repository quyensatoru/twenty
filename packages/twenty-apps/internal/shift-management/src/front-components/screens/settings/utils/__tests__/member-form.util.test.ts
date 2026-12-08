import { describe, expect, it } from 'vitest';

import {
  buildMemberForm,
  findMattermostDuplicate,
  listAddableWorkspaceMembers,
  listMemberFixedTemplates,
  readInitials,
  readMemberPayload,
  readMemberRowKey,
  sortMembers,
} from '../member-form.util';
import { buildMemberEntry, buildTemplate } from './settings-fixtures';

const LAN = buildMemberEntry();
const VY = buildMemberEntry({
  id: 'row-vy',
  memberId: 'workspace-member-vy',
  name: 'Vy VTK',
  crispName: 'Vanessa',
  mattermostUserId: 'mm-vy',
});

describe('buildMemberForm', () => {
  it('starts a new member as an active CS with empty links', () => {
    expect(buildMemberForm(null)).toEqual({
      memberId: '',
      role: 'CS',
      crispName: '',
      mattermostUserId: '',
      isActive: true,
    });
  });

  it('reads an existing member', () => {
    expect(
      buildMemberForm(buildMemberEntry({ memberRole: 'MANAGER' })),
    ).toEqual({
      memberId: 'workspace-member-lan',
      role: 'MANAGER',
      crispName: 'Sophie',
      mattermostUserId: 'mm-lan',
      isActive: true,
    });
  });
});

describe('readMemberPayload', () => {
  it('trims the links', () => {
    expect(
      readMemberPayload(
        {
          ...buildMemberForm(VY),
          crispName: ' Vanessa ',
          mattermostUserId: ' mm-vy2 ',
        },
        [LAN, VY],
      ),
    ).toEqual({
      ok: true,
      payload: {
        memberId: 'workspace-member-vy',
        memberRole: 'CS',
        crispName: 'Vanessa',
        mattermostUserId: 'mm-vy2',
        isActive: true,
      },
    });
  });

  it('needs a workspace member', () => {
    expect(readMemberPayload(buildMemberForm(null), [])).toEqual({
      ok: false,
      error: { message: 'Choose a workspace member.' },
    });
  });

  it('refuses a Mattermost id another active member holds, naming them', () => {
    expect(
      readMemberPayload(
        { ...buildMemberForm(VY), mattermostUserId: 'mm-lan' },
        [LAN, VY],
      ),
    ).toEqual({
      ok: false,
      error: {
        message: 'This Mattermost user id is already linked to {name}.',
        values: { name: 'Lan Nguyen' },
      },
    });
  });

  it('lets a member be switched off even with a shared id', () => {
    expect(
      readMemberPayload(
        { ...buildMemberForm(VY), mattermostUserId: 'mm-lan', isActive: false },
        [LAN, VY],
      ).ok,
    ).toBe(true);
  });
});

describe('findMattermostDuplicate', () => {
  it('returns the other member entry', () => {
    expect(
      findMattermostDuplicate([LAN, { ...VY, mattermostUserId: 'mm-lan' }], {
        mattermostUserId: 'mm-lan',
        workspaceMemberId: 'workspace-member-vy',
      })?.id,
    ).toBe('row-lan');
  });
});

describe('listAddableWorkspaceMembers', () => {
  it('offers only people with no row, by name', () => {
    expect(
      listAddableWorkspaceMembers(
        [
          { id: 'workspace-member-lan', name: 'Lan Nguyen', email: null },
          { id: 'workspace-member-new-2', name: 'Xuân PNT', email: null },
          { id: 'workspace-member-new-1', name: 'Hương ND', email: null },
        ],
        [LAN],
      ).map((member) => member.id),
    ).toEqual(['workspace-member-new-1', 'workspace-member-new-2']);
  });
});

describe('sortMembers', () => {
  it('lists active members first, then by name', () => {
    expect(
      sortMembers([
        buildMemberEntry({ id: 'left', name: 'An', isActive: false }),
        VY,
        LAN,
      ]).map((member) => member.id),
    ).toEqual(['row-lan', 'row-vy', 'left']);
  });
});

describe('readMemberRowKey', () => {
  it('gives a reactivated member a new row key, so the row is drawn afresh', () => {
    const left = buildMemberEntry({ id: 'row-jony', isActive: false });
    const back = { ...left, isActive: true };

    expect(readMemberRowKey(left)).not.toBe(readMemberRowKey(back));
    expect(readMemberRowKey(back)).toBe(readMemberRowKey({ ...back }));
  });
});

describe('listMemberFixedTemplates', () => {
  it('lists the active weekday templates the member is fixed on', () => {
    expect(
      listMemberFixedTemplates('workspace-member-lan', [
        buildTemplate({
          id: 'evening',
          startTime: '19:00',
          fixedMemberIds: ['workspace-member-lan'],
        }),
        buildTemplate({
          id: 'night',
          startTime: '00:00',
          fixedMemberIds: ['workspace-member-lan'],
        }),
        buildTemplate({
          id: 'off',
          isActive: false,
          fixedMemberIds: ['workspace-member-lan'],
        }),
        buildTemplate({ id: 'other', fixedMemberIds: ['someone'] }),
      ]).map((template) => template.id),
    ).toEqual(['night', 'evening']);
  });

  it('is empty for a row without a workspace member', () => {
    expect(listMemberFixedTemplates(null, [buildTemplate()])).toEqual([]);
  });
});

describe('readInitials', () => {
  it('takes the first letter of the first two words', () => {
    expect(readInitials('Xuân PNT')).toBe('XP');
    expect(readInitials('  linh ')).toBe('LI');
    expect(readInitials('')).toBe('?');
  });
});
