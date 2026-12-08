import { describe, expect, it } from 'vitest';

import { buildTimesheetCsv } from '../build-timesheet-csv.util';
import { type TimesheetRowView } from '../timesheet-rows.util';
import { buildTimesheetRow } from './timesheet-fixtures';

const view = (overrides: Partial<TimesheetRowView> = {}): TimesheetRowView => ({
  ...buildTimesheetRow(),
  memberName: 'An Nguyễn',
  ...overrides,
});

const readLines = (csv: string): string[] =>
  csv.replace('﻿', '').trimEnd().split('\n');

describe('buildTimesheetCsv', () => {
  it('writes the Vietnamese header, one line per member and a total line', () => {
    const csv = buildTimesheetCsv([
      view({
        regularMinutes: 126 * 60,
        holiday2Minutes: 5 * 60,
        convertedMinutes: 136 * 60,
        shiftCount: 19,
        lateCount: 2,
        lateMinutes: 17,
        missedPunchCount: 1,
        lateCancelCount: 1,
        lateCancelMinutes: 240,
        slowReplyCount: 3,
        verySlowReplyCount: 1,
        confirmation: 'CONFIRMED',
      }),
      view({
        memberId: 'member-2',
        memberName: 'Trần Minh',
        regularMinutes: 90,
        convertedMinutes: 90,
      }),
    ]);
    const lines = readLines(csv);

    expect(lines[0]).toBe(
      'CS,Số ca,Giờ thường,Giờ lễ ×1.5,Giờ lễ ×2,Giờ quy đổi,Vào muộn (lần),Vào muộn (phút),Quên check-in/out,Huỷ sát giờ (lần),Huỷ sát giờ (giờ),Rep chậm,Rep quá chậm,CS xác nhận',
    );
    expect(lines[1]).toBe(
      'An Nguyễn,19,126,0,5,136,2,17,1,1,4,3,1,Đã xác nhận',
    );
    expect(lines[2]).toBe(
      'Trần Minh,0,1.5,0,0,1.5,0,0,0,0,0,0,0,Chưa xác nhận',
    );
    expect(lines[3]).toBe('Tổng,19,127.5,0,5,137.5,2,17,1,1,4,3,1,');
    expect(lines).toHaveLength(4);
  });

  it('exports a row nobody answered as Chưa xác nhận and a dispute as Khiếu nại (edge 22)', () => {
    const lines = readLines(
      buildTimesheetCsv([
        view({ confirmation: 'PENDING' }),
        view({ memberName: 'B', confirmation: 'DISPUTED' }),
      ]),
    );

    expect(lines[1].endsWith(',Chưa xác nhận')).toBe(true);
    expect(lines[2].endsWith(',Khiếu nại')).toBe(true);
  });

  it('rounds hours to two decimals', () => {
    const lines = readLines(
      buildTimesheetCsv([view({ regularMinutes: 100, convertedMinutes: 100 })]),
    );

    expect(lines[1].split(',')[2]).toBe('1.67');
  });

  it('starts with a byte order mark so Excel reads the Vietnamese', () => {
    expect(buildTimesheetCsv([view()]).startsWith('﻿')).toBe(true);
  });

  it('quotes a name with a comma or a quote', () => {
    const lines = readLines(
      buildTimesheetCsv([
        view({ memberName: 'Nguyễn, An' }),
        view({ memberName: 'An "Annie" Lê' }),
      ]),
    );

    expect(lines[1].startsWith('"Nguyễn, An",')).toBe(true);
    expect(lines[2].startsWith('"An ""Annie"" Lê",')).toBe(true);
  });

  it('defuses a name a spreadsheet would run as a formula', () => {
    const lines = readLines(
      buildTimesheetCsv([view({ memberName: '=HYPERLINK("http://evil")' })]),
    );

    expect(lines[1].startsWith('"\'=HYPERLINK(""http://evil"")",')).toBe(true);
  });

  it('falls back to the member id when the name is unknown', () => {
    const lines = readLines(
      buildTimesheetCsv([view({ memberName: null, memberId: 'member-9' })]),
    );

    expect(lines[1].startsWith('member-9,')).toBe(true);
  });

  it('still writes the header and a zero total for an empty month', () => {
    const lines = readLines(buildTimesheetCsv([]));

    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('Tổng,0,0,0,0,0,0,0,0,0,0,0,0,');
  });
});
