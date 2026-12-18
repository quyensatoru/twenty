import { describe, expect, it } from 'vitest';

import { validateMemberInput } from '../validate-member-input.util';

const expectError = (
  candidate: Record<string, unknown>,
  expectedError: RegExp,
) => {
  const outcome = validateMemberInput(candidate);

  expect(outcome.ok).toBe(false);

  if (!outcome.ok) {
    expect(outcome.error).toMatch(expectedError);
  }
};

describe('validateMemberInput', () => {
  it('defaults a new member to an active CS with no chat identities', () => {
    expect(validateMemberInput({})).toEqual({
      ok: true,
      data: {
        memberRole: 'CS',
        crispName: null,
        mattermostUserId: null,
        isActive: true,
      },
    });
  });

  it('keeps the values it is given and trims the identities', () => {
    expect(
      validateMemberInput({
        memberRole: 'MANAGER',
        crispName: '  Lan ',
        mattermostUserId: ' abc123 ',
        isActive: false,
      }),
    ).toEqual({
      ok: true,
      data: {
        memberRole: 'MANAGER',
        crispName: 'Lan',
        mattermostUserId: 'abc123',
        isActive: false,
      },
    });
  });

  it('stores a blank identity as null', () => {
    expect(
      validateMemberInput({ crispName: '  ', mattermostUserId: '' }),
    ).toEqual({
      ok: true,
      data: {
        memberRole: 'CS',
        crispName: null,
        mattermostUserId: null,
        isActive: true,
      },
    });
  });

  it.each(['ADMIN', 'MANAGER', 'CS'])('accepts the role %s', (role) => {
    expect(validateMemberInput({ memberRole: role }).ok).toBe(true);
  });

  it.each(['OWNER', 'cs', '', null, 1])('rejects %s as a role', (role) => {
    expectError({ memberRole: role }, /role must be ADMIN, MANAGER or CS/i);
  });

  it('rejects identities that are not text', () => {
    expectError({ crispName: 5 }, /chatwoot name must be text/i);
    expectError({ mattermostUserId: {} }, /mattermost user id must be text/i);
  });

  it('rejects an isActive that is not a boolean', () => {
    expectError({ isActive: 'yes' }, /active must be true or false/i);
  });
});
