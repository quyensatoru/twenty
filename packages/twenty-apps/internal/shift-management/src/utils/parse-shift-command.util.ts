export type ShiftCommandAction = 'checkin' | 'checkout';

export type ShiftCommandParseResult =
  | { action: ShiftCommandAction; code: string }
  | { error: string };

const COMMAND_WORD = '!shift';

const USAGE_ERROR = {
  error:
    'Sai cú pháp. Dùng: !shift checkin [mã ca] hoặc !shift checkout [mã ca].',
} as const;

const isShiftCommandAction = (word: string): word is ShiftCommandAction =>
  word === 'checkin' || word === 'checkout';

// The error goes straight back to chat, so it is Vietnamese text, not a catalog
// key. The code keeps its typed case: template codes are free text, and the
// lookup compares them case-insensitively.
export const parseShiftCommand = (text: unknown): ShiftCommandParseResult => {
  if (typeof text !== 'string') {
    return USAGE_ERROR;
  }

  const [commandWord, actionWord, code, ...rest] = text.trim().split(/\s+/);

  if (
    commandWord?.toLowerCase() !== COMMAND_WORD ||
    actionWord === undefined ||
    code === undefined ||
    rest.length > 0
  ) {
    return USAGE_ERROR;
  }

  const action = actionWord.toLowerCase();

  return isShiftCommandAction(action) ? { action, code } : USAGE_ERROR;
};
