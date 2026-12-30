import { describe, expect, it } from 'vitest';

import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import { type RegistrationShiftRow } from '../../types/registration-shift-row';
import { buildRegistrationDigest } from '../build-tick-notification.util';
import { computeWeekCoverage } from '../compute-week-coverage.util';
import {
  countSlowRepliesByMember,
  listMembersUnderMinimum,
  listUpcomingEmptySlots,
} from '../summarize-tick-week.util';

const ict = (dateTime: string): string =>
  new Date(`${dateTime}:00+07:00`).toISOString();

const row = (
  overrides: Partial<RegistrationShiftRow>,
): RegistrationShiftRow => ({
  id: 'row',
  date: '2026-12-14',
  status: 'UPCOMING',
  memberId: 'cs-an',
  shiftTemplateId: 'template-chieu',
  templateCode: 'TC-TT-C',
  templateName: 'Chiều',
  startTime: '14:00',
  endTime: '19:00',
  startsAt: ict('2026-12-14T14:00'),
  endsAt: ict('2026-12-14T19:00'),
  source: 'FIXED',
  savedAt: null,
  previousStartTime: null,
  previousEndTime: null,
  isLateCancel: false,
  originShiftId: null,
  cancelledAt: null,
  cancelledViaRequest: false,
  ...overrides,
});

const MEMBERS = [
  { memberId: 'cs-an', memberRole: 'CS', isActive: true },
  { memberId: 'cs-binh', memberRole: 'CS', isActive: true },
  { memberId: 'manager-lan', memberRole: 'MANAGER', isActive: true },
];

describe('listMembersUnderMinimum', () => {
  it('lists active CS under the minimum, leaving out OT and cancelled rows', () => {
    const rows = [
      ...Array.from({ length: 6 }, (_unused, index) =>
        row({ id: `fixed-${index}`, memberId: 'cs-binh' }),
      ),
      row({ id: 'an-fixed' }),
      row({ id: 'an-ot', source: 'OT' }),
      row({ id: 'an-cancelled', status: 'CANCELLED' }),
    ];

    expect(
      listMembersUnderMinimum({ members: MEMBERS, rows, minWeeklyHours: 29 }),
    ).toEqual([{ memberId: 'cs-an', minutes: 300 }]);
  });
});

describe('listUpcomingEmptySlots', () => {
  it('lists required slots still short of people', () => {
    const templates = [
      {
        id: 'template-sang',
        name: 'Sáng CN',
        code: 'TC-CN-S',
        startTime: '08:00',
        endTime: '12:00',
        dayKind: 'WEEKEND',
        isActive: true,
        isRequired: true,
        headcount: 2,
      },
    ];
    const coverage = computeWeekCoverage({
      weekStart: '2026-12-14',
      templates,
      shifts: [
        row({
          shiftTemplateId: 'template-sang',
          date: '2026-12-19',
          startsAt: ict('2026-12-19T08:00'),
          endsAt: ict('2026-12-19T12:00'),
        }),
      ],
      now: new Date(ict('2026-12-13T23:59')),
    });

    expect(listUpcomingEmptySlots({ coverage, templates })).toEqual([
      {
        date: '2026-12-19',
        templateLabel: 'Sáng CN 08:00–12:00',
        missingCount: 1,
      },
      {
        date: '2026-12-20',
        templateLabel: 'Sáng CN 08:00–12:00',
        missingCount: 2,
      },
    ]);
  });
});

describe('countSlowRepliesByMember', () => {
  const wait = (
    overrides: Partial<CrispResponseWaitRow>,
  ): CrispResponseWaitRow => ({
    id: 'wait',
    name: null,
    crispConversationId: null,
    sessionId: null,
    websiteId: null,
    appName: 'MIDA',
    shopDomain: null,
    customerMessageAt: ict('2026-12-08T14:20'),
    endedAt: ict('2026-12-08T14:31'),
    endedBy: 'REPLY',
    waitMinutes: 11,
    level: 'SLOW',
    memberIds: ['cs-an'],
    shiftIds: [],
    isOutsideShift: false,
    alertSentAt: null,
    ignoredById: null,
    ignoreReason: null,
    ignoredAt: null,
    ...overrides,
  });

  it('counts slow and very slow replies per CS, never an ignored one', () => {
    expect(
      countSlowRepliesByMember([
        wait({ id: 'slow' }),
        wait({
          id: 'very-slow',
          level: 'VERY_SLOW',
          memberIds: ['cs-an', 'cs-binh'],
        }),
        wait({
          id: 'ignored',
          ignoredAt: ict('2026-12-08T15:00'),
          ignoredById: 'manager-lan',
        }),
        wait({ id: 'ok', level: 'OK' }),
      ]),
    ).toEqual([
      { memberId: 'cs-an', slowCount: 1, verySlowCount: 1 },
      { memberId: 'cs-binh', slowCount: 0, verySlowCount: 1 },
    ]);
  });
});

describe('buildRegistrationDigest', () => {
  it('lists the empty slots and the members under the minimum in Vietnamese', () => {
    expect(
      buildRegistrationDigest({
        weekStart: '2026-12-14',
        emptySlots: [
          {
            date: '2026-12-19',
            templateLabel: 'Sáng 08:00–12:00',
            missingCount: 2,
          },
        ],
        membersUnderMinimum: [{ name: 'An Nguyễn', minutes: 1500 }],
        minWeeklyHours: 29,
      }),
    ).toEqual({
      kind: 'REGISTRATION_DIGEST',
      title: 'Tổng kết đăng kí tuần 14/12–20/12',
      body: [
        'Còn 2 chỗ ca bắt buộc trống:',
        '- T7 19/12 Sáng 08:00–12:00 (thiếu 2)',
        'CS dưới 29h:',
        '- An Nguyễn: 25h',
      ].join('\n'),
      link: '#tab=schedule',
    });
  });
});
