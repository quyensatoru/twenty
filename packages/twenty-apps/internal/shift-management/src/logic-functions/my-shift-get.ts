import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import {
  CRISP_RESPONSE_WAIT_SELECTION,
  MY_SHIFT_TEAM_SELECTION,
} from '../constants/record-selections';
import { CS_SHIFT_MY_SHIFT_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_MY_SHIFT_GET_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ApiClient } from '../types/api-client';
import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import {
  type MyShiftCard,
  type MyShiftOverview,
} from '../types/my-shift-overview';
import {
  findNextTeamRows,
  findPreviousHandovers,
  type HandoverTeamRow,
} from '../utils/find-shift-handover.util';
import {
  buildMyShiftHistory,
  listMyUpcomingShifts,
  pickCrispShift,
  selectMyShift,
  summarizeMyWeek,
} from '../utils/my-shift-state.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { addDaysToIsoDate } from '../utils/shift-calendar.util';
import { getTodayIct } from '../utils/shift-time.util';
import {
  getRegistrationWeek,
  getWeekStart,
} from '../utils/shift-week-window.util';
import {
  type CrispConversationState,
  type CrispNoteMark,
  listOpenConversations,
  summarizeShiftCrisp,
} from '../utils/summarize-my-shift-crisp.util';
import { createAppClient } from './utils/create-app-client.util';
import { ensureWeekShifts } from './utils/ensure-week-shifts.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAllPages } from './utils/list-all-pages.util';
import { listScheduleRows } from './utils/list-schedule-rows.util';
import { listShiftRequests } from './utils/list-shift-requests.util';
import { listCrispRecordsWhereIn } from './utils/read-crisp-records.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';

const HISTORY_LOOKBACK_DAYS = 14;
const UPCOMING_LOOKAHEAD_DAYS = 14;
const HISTORY_LIMIT = 5;
const UPCOMING_LIMIT = 5;
const CHECKED_IN_PHASES = ['IN_PROGRESS', 'CHECK_OUT_DUE'];

const listShiftWaits = (
  client: ApiClient,
  shift: { startsAt: string; endsAt: string },
): Promise<CrispResponseWaitRow[]> =>
  listAllPages<CrispResponseWaitRow>({
    client,
    queryName: 'crispResponseWaits',
    filter: {
      and: [
        { customerMessageAt: { gte: shift.startsAt } },
        { customerMessageAt: { lt: shift.endsAt } },
      ],
    },
    orderBy: [{ customerMessageAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: CRISP_RESPONSE_WAIT_SELECTION,
  });

// The state, excerpt and notes of every conversation a customer wrote in
// during the shift; `waits` are already the shift's own, ignored ones left out.
const readConversationDetails = async (
  waits: CrispResponseWaitRow[],
): Promise<{
  notes: CrispNoteMark[];
  conversationById: Map<string, CrispConversationState>;
}> => {
  const counted = waits.filter(
    (wait): wait is CrispResponseWaitRow & { customerMessageAt: string } =>
      wait.ignoredAt === null && wait.customerMessageAt !== null,
  );
  const conversationIds = [
    ...new Set(
      counted.flatMap((wait) =>
        wait.crispConversationId === null ? [] : [wait.crispConversationId],
      ),
    ),
  ];

  if (conversationIds.length === 0) {
    return { notes: [], conversationById: new Map() };
  }

  const earliest = counted
    .map((wait) => wait.customerMessageAt)
    .sort((left, right) => Date.parse(left) - Date.parse(right))[0];
  const [notes, conversations] = await Promise.all([
    listCrispRecordsWhereIn<CrispNoteMark>({
      objectName: 'crispMessages',
      field: 'conversationId',
      values: conversationIds,
      conditions: [
        { messageType: { eq: 'note' } },
        { sentAt: { gte: earliest } },
      ],
      orderBy: [{ sentAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    }),
    listCrispRecordsWhereIn<CrispConversationState & { id: string }>({
      objectName: 'crispConversations',
      field: 'id',
      values: conversationIds,
      orderBy: [{ id: 'AscNullsLast' }],
    }),
  ]);

  return {
    notes,
    conversationById: new Map(
      conversations.map(({ id, status, lastMessageExcerpt }) => [
        id,
        { status, lastMessageExcerpt },
      ]),
    ),
  };
};

const listTeamRowsAround = (
  client: ApiClient,
  card: MyShiftCard,
): Promise<HandoverTeamRow[]> =>
  listAllPages<HandoverTeamRow>({
    client,
    queryName: 'shifts',
    filter: {
      and: [
        { date: { gte: addDaysToIsoDate(card.date, -1) } },
        { date: { lte: addDaysToIsoDate(card.date, 1) } },
      ],
    },
    orderBy: [{ date: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: MY_SHIFT_TEAM_SELECTION,
  });

// Spec 5.1 for the caller only: their own segments, the handover left by the
// slot before theirs, who takes over after, and the Crisp figures of their
// shift. `now` lets the screen run its clock off the server's time.
const handler = async (
  _event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const memberId = access.workspaceMemberId;
    const now = new Date();
    const client = createAppClient();
    const today = getTodayIct(now);
    const weekStart = getWeekStart(today);

    // Fixed rows exist from the week registration opens; upcoming shifts read them.
    for (const week of new Set([weekStart, getRegistrationWeek(now)])) {
      await ensureWeekShifts(client, week, now);
    }

    const [settings, ownRows] = await Promise.all([
      readShiftSettings(client),
      listScheduleRows(
        client,
        addDaysToIsoDate(today, -HISTORY_LOOKBACK_DAYS),
        addDaysToIsoDate(today, UPCOMING_LOOKAHEAD_DAYS),
        [{ memberId: { eq: memberId } }],
      ),
    ]);
    const card = selectMyShift({ rows: ownRows, now, settings });
    const crispShift = pickCrispShift({ rows: ownRows, card, now });
    const [teamRows, crispWaits, pendingFixes] = await Promise.all([
      card === null ? Promise.resolve([]) : listTeamRowsAround(client, card),
      crispShift === null
        ? Promise.resolve([])
        : listShiftWaits(client, crispShift.row),
      card?.phase === 'AUTO_CLOSED'
        ? listShiftRequests(client, [
            { shiftId: { eq: card.shiftId } },
            { requesterId: { eq: memberId } },
            { requestType: { eq: 'ATTENDANCE_FIX' } },
            { status: { eq: 'PENDING' } },
          ])
        : Promise.resolve([]),
    ]);
    const isCheckedIn =
      card !== null &&
      CHECKED_IN_PHASES.includes(card.phase) &&
      crispShift?.row.id === card.shiftId;
    const cardWaits = isCheckedIn
      ? crispWaits.filter((wait) =>
          (wait.shiftIds ?? []).includes(card.shiftId),
        )
      : [];
    const handoverRows =
      card === null || card.phase === 'DONE' || card.phase === 'AUTO_CLOSED'
        ? []
        : findPreviousHandovers({ shift: card, memberId, rows: teamRows });
    const nextTeamRows =
      card === null
        ? []
        : findNextTeamRows({ shift: card, memberId, rows: teamRows });
    const [memberNameById, conversationDetails] = await Promise.all([
      fetchMemberNames(client, [
        ...handoverRows.map((row) => row.memberId),
        ...nextTeamRows.map((row) => row.memberId),
      ]),
      readConversationDetails(cardWaits),
    ]);

    const overview: MyShiftOverview = {
      now: now.toISOString(),
      today,
      rules: {
        checkInOpensBeforeMinutes: settings.checkInOpensBeforeMinutes,
        noCheckInAlertMinutes: settings.noCheckInAlertMinutes,
        earlyCheckOutToleranceMinutes: settings.earlyCheckOutToleranceMinutes,
        autoCloseAfterMinutes: settings.autoCloseAfterMinutes,
        requireCrispNoteOnCheckOut: settings.requireCrispNoteOnCheckOut,
        slowReplyMinutes: settings.slowReplyMinutes,
        verySlowReplyMinutes: settings.verySlowReplyMinutes,
      },
      card,
      hasPendingAttendanceFix: pendingFixes.length > 0,
      handovers: handoverRows.map((row) => ({
        shiftId: row.id,
        memberId: row.memberId,
        memberName: memberNameById.get(row.memberId) ?? null,
        templateName: row.templateName ?? row.templateCode,
        checkOutAt: row.checkOutAt,
        note: row.handoverNote,
      })),
      nextTeam:
        nextTeamRows.length === 0
          ? null
          : {
              templateName:
                nextTeamRows[0].templateName ?? nextTeamRows[0].templateCode,
              memberNames: [
                ...new Set(
                  nextTeamRows.flatMap((row) => {
                    const name = memberNameById.get(row.memberId);

                    return name === undefined || name === null ? [] : [name];
                  }),
                ),
              ],
            },
      openConversations: isCheckedIn
        ? listOpenConversations({
            shiftId: card.shiftId,
            waits: cardWaits,
            ...conversationDetails,
          })
        : [],
      crisp:
        crispShift === null
          ? null
          : summarizeShiftCrisp({
              shift: {
                id: crispShift.row.id,
                date: crispShift.row.date,
                templateName:
                  crispShift.row.templateName ?? crispShift.row.templateCode,
              },
              isCurrent: crispShift.isCurrent,
              waits: crispWaits,
            }),
      week: summarizeMyWeek({
        rows: ownRows,
        weekStart,
        minWeeklyHours: settings.minWeeklyHours,
      }),
      upcoming: listMyUpcomingShifts({
        rows: ownRows,
        now,
        excludeShiftId: card?.shiftId ?? null,
        limit: UPCOMING_LIMIT,
      }),
      history: buildMyShiftHistory({
        rows: ownRows,
        now,
        excludeShiftId: card?.shiftId ?? null,
        limit: HISTORY_LIMIT,
      }),
    };

    return { success: true, ...overview };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_MY_SHIFT_GET_LOGIC_FUNCTION_UID,
  name: 'cs-shift-my-shift',
  description:
    "Route: the caller's own shift now (state, handover, Crisp figures, open conversations), week hours, upcoming shifts and history.",
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_MY_SHIFT_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
