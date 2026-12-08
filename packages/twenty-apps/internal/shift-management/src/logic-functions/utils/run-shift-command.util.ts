import viCatalog from '../../../locales/vi-VN.json';
import { SHIFT_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type ShiftRow } from '../../types/shift-row';
import { buildShiftCommandReply } from '../../utils/build-shift-command-reply.util';
import { type ShiftCommandAction } from '../../utils/parse-shift-command.util';
import { pickCommandShift } from '../../utils/pick-command-shift.util';
import { renderCatalogMessage } from '../../utils/render-catalog-message.util';
import { addDaysToIsoDate } from '../../utils/shift-calendar.util';
import { getTodayIct } from '../../utils/shift-time.util';
import { listShiftMembersByMattermostUser } from './list-shift-members-by-mattermost-user.util';
import { listShiftsInRange } from './list-shifts-in-range.util';
import { performCheckIn } from './perform-check-in.util';
import { performCheckOut } from './perform-check-out.util';
import { readShiftSettings } from './read-shift-settings.util';

const NOT_LINKED_REPLY =
  'Tài khoản Mattermost này chưa được liên kết với CS Shift. Nhờ quản lý liên kết trong Cài đặt › Thành viên.';
const INACTIVE_MEMBER_REPLY =
  'Tài khoản của bạn không còn hoạt động trong CS Shift nên lệnh không được ghi nhận.';

// The code is what the sender typed, so it goes back inside a code span: an
// `@channel` or `~channel` there must not notify anyone.
const buildNoShiftReply = (code: string): string =>
  `Bạn không có ca \`${code.replace(/`/g, '')}\` hôm nay nên lệnh không được ghi nhận.`;

// Runs one `!shift` command for the Mattermost user and returns the chat
// reply. The token was checked by the route; here the member is mapped from
// the Mattermost id and only their own rows are looked at, so nobody can punch
// for someone else. A rejection is rendered through the Vietnamese catalog.
export const runShiftCommand = async (
  client: ApiClient,
  {
    mattermostUserId,
    action,
    code,
    now,
  }: {
    mattermostUserId: string;
    action: ShiftCommandAction;
    code: string;
    now: Date;
  },
): Promise<string> => {
  // An empty id would match every row whose Mattermost id is blank.
  if (mattermostUserId === '') {
    return NOT_LINKED_REPLY;
  }

  const linkedMembers = await listShiftMembersByMattermostUser(
    client,
    mattermostUserId,
  );
  const member = linkedMembers.find((row) => row.isActive);

  if (member === undefined) {
    return linkedMembers.length === 0
      ? NOT_LINKED_REPLY
      : INACTIVE_MEMBER_REPLY;
  }

  const { memberId } = member;

  if (memberId === null) {
    return NOT_LINKED_REPLY;
  }

  const today = getTodayIct(now);
  const settings = await readShiftSettings(client);
  const rows = await listShiftsInRange<ShiftRow>({
    client,
    fromDate: addDaysToIsoDate(today, -1),
    toDate: addDaysToIsoDate(today, 1),
    memberId,
    selection: SHIFT_SELECTION,
  });
  const shift = pickCommandShift({
    rows,
    memberId,
    action,
    code,
    now,
    settings,
  });

  if (shift === null) {
    return buildNoShiftReply(code);
  }

  const actor = { workspaceMemberId: memberId };
  const result =
    action === 'checkin'
      ? await performCheckIn(client, {
          shiftId: shift.id,
          actor,
          source: 'MATTERMOST',
        })
      : await performCheckOut(client, {
          shiftId: shift.id,
          actor,
          source: 'MATTERMOST',
          crispNotesConfirmed: false,
          handoverNote: null,
          skipCrispNoteGate: true,
        });

  return result.success
    ? buildShiftCommandReply({ action, shift: result.shift })
    : renderCatalogMessage(viCatalog, {
        message: result.error,
        values: result.values,
      });
};
