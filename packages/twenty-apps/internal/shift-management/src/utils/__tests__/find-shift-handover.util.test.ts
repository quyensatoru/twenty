import { describe, expect, it } from 'vitest';

import {
  findNextTeamRows,
  findPreviousHandovers,
  type HandoverTeamRow,
} from '../find-shift-handover.util';
import { computeShiftInstants } from '../shift-instant.util';

const THURSDAY = '2026-12-03';

const teamRow = ({
  id,
  memberId,
  startTime,
  endTime,
  ...overrides
}: {
  id: string;
  memberId: string | null;
  startTime: string;
  endTime: string;
} & Partial<HandoverTeamRow>): HandoverTeamRow => ({
  id,
  date: THURSDAY,
  memberId,
  status: 'UPCOMING',
  templateName: null,
  templateCode: null,
  startTime,
  endTime,
  ...computeShiftInstants({ date: THURSDAY, startTime, endTime }),
  checkOutAt: null,
  handoverNote: null,
  ...overrides,
});

const CHIEU = computeShiftInstants({
  date: THURSDAY,
  startTime: '14:00',
  endTime: '19:00',
});

// Design: Vy VTK hands Sáng over at 14:02; Tối is Vy NMK and Linh LT1.
const ROWS: HandoverTeamRow[] = [
  teamRow({
    id: 'dem',
    memberId: 'xuan',
    startTime: '00:00',
    endTime: '05:00',
    status: 'COMPLETED',
    checkOutAt: new Date(`${THURSDAY}T05:00:00+07:00`).toISOString(),
    handoverNote: 'Old note from the night.',
  }),
  teamRow({
    id: 'sang',
    memberId: 'vy-vtk',
    templateName: 'Sáng',
    startTime: '08:00',
    endTime: '14:00',
    status: 'COMPLETED',
    checkOutAt: new Date(`${THURSDAY}T14:02:00+07:00`).toISOString(),
    handoverNote: '  2 conversation đang chờ khách trả lời.  ',
  }),
  teamRow({
    id: 'chieu',
    memberId: 'huong',
    startTime: '14:00',
    endTime: '19:00',
  }),
  teamRow({
    id: 'toi-1',
    memberId: 'vy-nmk',
    startTime: '19:00',
    endTime: '24:00',
    templateName: 'Tối',
  }),
  teamRow({
    id: 'toi-2',
    memberId: 'linh',
    startTime: '19:00',
    endTime: '24:00',
    templateName: 'Tối',
  }),
  teamRow({
    id: 'toi-open',
    memberId: null,
    startTime: '19:00',
    endTime: '24:00',
    status: 'OPEN',
  }),
];

describe('findPreviousHandovers', () => {
  it("returns the note of the slot just before the caller's shift", () => {
    expect(
      findPreviousHandovers({ shift: CHIEU, memberId: 'huong', rows: ROWS }),
    ).toEqual([
      expect.objectContaining({
        id: 'sang',
        memberId: 'vy-vtk',
        handoverNote: '2 conversation đang chờ khách trả lời.',
      }),
    ]);
  });

  it('shows nothing, not an older note, when that slot left none', () => {
    const rows = ROWS.map((row) =>
      row.id === 'sang' ? { ...row, handoverNote: null } : row,
    );

    expect(
      findPreviousHandovers({ shift: CHIEU, memberId: 'huong', rows }),
    ).toEqual([]);
  });

  it("takes a back-to-back caller's own slot as the one before", () => {
    const rows = ROWS.map((row) =>
      row.id === 'sang' ? { ...row, memberId: 'huong' } : row,
    );

    expect(
      findPreviousHandovers({ shift: CHIEU, memberId: 'huong', rows }),
    ).toEqual([]);
  });

  it("shows the partner's note of a back-to-back caller's own slot", () => {
    const rows = [
      ...ROWS.map((row) =>
        row.id === 'sang' ? { ...row, memberId: 'huong' } : row,
      ),
      teamRow({
        id: 'sang-2',
        memberId: 'mai',
        startTime: '08:00',
        endTime: '14:00',
        status: 'COMPLETED',
        checkOutAt: new Date(`${THURSDAY}T14:05:00+07:00`).toISOString(),
        handoverNote: 'Mai handover.',
      }),
    ];

    expect(
      findPreviousHandovers({ shift: CHIEU, memberId: 'huong', rows }).map(
        (row) => row.id,
      ),
    ).toEqual(['sang-2']);
  });
});

describe('findNextTeamRows', () => {
  it('names everyone of the next slot, never the open piece or the caller', () => {
    expect(
      findNextTeamRows({ shift: CHIEU, memberId: 'huong', rows: ROWS }).map(
        (row) => row.memberId,
      ),
    ).toEqual(['vy-nmk', 'linh']);
  });

  it("stops at a back-to-back caller's own next slot", () => {
    const rows = ROWS.map((row) =>
      row.id === 'toi-1' ? { ...row, memberId: 'huong' } : row,
    );

    expect(
      findNextTeamRows({ shift: CHIEU, memberId: 'huong', rows }).map(
        (row) => row.memberId,
      ),
    ).toEqual(['linh']);
  });
});
