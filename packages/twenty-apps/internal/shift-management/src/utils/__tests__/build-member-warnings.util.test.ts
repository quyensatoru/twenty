import { describe, expect, it } from 'vitest';

import { buildMemberWarnings } from '../build-member-warnings.util';

const buildMember = (
  overrides: Partial<{
    crispName: string | null;
    mattermostUserId: string | null;
    isActive: boolean;
  }> = {},
) => ({
  crispName: 'Lan',
  mattermostUserId: 'mm-lan',
  isActive: true,
  ...overrides,
});

describe('buildMemberWarnings', () => {
  it('has no warning for a fully linked member', () => {
    expect(buildMemberWarnings(buildMember())).toEqual([]);
  });

  it('warns about a missing Crisp name (edge 6)', () => {
    expect(buildMemberWarnings(buildMember({ crispName: null }))).toEqual([
      'NO_CRISP_NAME',
    ]);
  });

  it('warns about a missing Mattermost link (edge 23)', () => {
    expect(
      buildMemberWarnings(buildMember({ mattermostUserId: null })),
    ).toEqual(['NO_MATTERMOST']);
  });

  it('reports both, Crisp first', () => {
    expect(
      buildMemberWarnings(
        buildMember({ crispName: null, mattermostUserId: null }),
      ),
    ).toEqual(['NO_CRISP_NAME', 'NO_MATTERMOST']);
  });

  it('counts a blank value as missing', () => {
    expect(
      buildMemberWarnings(
        buildMember({ crispName: '  ', mattermostUserId: '' }),
      ),
    ).toEqual(['NO_CRISP_NAME', 'NO_MATTERMOST']);
  });

  it('does not warn about a member who left', () => {
    expect(
      buildMemberWarnings(
        buildMember({
          crispName: null,
          mattermostUserId: null,
          isActive: false,
        }),
      ),
    ).toEqual([]);
  });
});
