import { describe, expect, it } from 'vitest';

import { parseShiftCommand } from '../parse-shift-command.util';

const USAGE_ERROR = {
  error:
    'Sai cú pháp. Dùng: !shift checkin [mã ca] hoặc !shift checkout [mã ca].',
};

describe('parseShiftCommand', () => {
  it('reads a check-in with its shift code', () => {
    expect(parseShiftCommand('!shift checkin TC-TT-C')).toEqual({
      action: 'checkin',
      code: 'TC-TT-C',
    });
  });

  it('reads a check-out with its shift code', () => {
    expect(parseShiftCommand('!shift checkout TC-TT-T')).toEqual({
      action: 'checkout',
      code: 'TC-TT-T',
    });
  });

  it('tolerates case, padding and repeated spaces', () => {
    expect(parseShiftCommand('  !SHIFT   CheckIn   tc-tt-c  ')).toEqual({
      action: 'checkin',
      code: 'tc-tt-c',
    });
  });

  it('keeps a code that carries a slash', () => {
    expect(parseShiftCommand('!shift checkin TC-OT-0/3')).toEqual({
      action: 'checkin',
      code: 'TC-OT-0/3',
    });
  });

  it.each([
    ['an unknown action', '!shift foo'],
    ['an unknown action with a code', '!shift foo TC-TT-C'],
    ['a missing code', '!shift checkin'],
    ['a missing action', '!shift'],
    ['extra words after the code', '!shift checkin TC-TT-C now'],
    ['text that is not the command', 'checkin TC-TT-C'],
    ['another command', '!other checkin TC-TT-C'],
    ['an empty message', ''],
    ['only spaces', '   '],
  ])('answers the usage for %s', (_label, text) => {
    expect(parseShiftCommand(text)).toEqual(USAGE_ERROR);
  });

  it('answers the usage for text that is not a string', () => {
    expect(parseShiftCommand(undefined)).toEqual(USAGE_ERROR);
    expect(parseShiftCommand(42)).toEqual(USAGE_ERROR);
  });
});
