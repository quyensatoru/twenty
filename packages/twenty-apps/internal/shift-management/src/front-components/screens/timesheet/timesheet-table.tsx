import { type CSSProperties, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import {
  type TimesheetOverview,
  type TimesheetRowEntry,
} from '../../../types/timesheet-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { MY_SHIFT_CARD_STYLE, MyShiftChip } from '../my-shift/my-shift-layout';
import {
  readConfirmationChip,
  readLateCancelText,
  readLateText,
} from './timesheet-labels';
import {
  readConfirmationState,
  readTimesheetFigures,
  type TimesheetFigures,
} from './utils/timesheet-view.util';

const SLOW_TEXT = 'var(--t-tag-text-orange, #b45309)';

const HEADER_CELL_STYLE: CSSProperties = {
  background: SHIFT_TOKENS.backgroundSecondary,
  borderBottom: `1px solid ${SHIFT_TOKENS.border}`,
  color: SHIFT_TOKENS.textSecondary,
  fontSize: 12,
  fontWeight: 500,
  padding: '9px 12px',
  textAlign: 'right',
  whiteSpace: 'nowrap',
};

const BODY_CELL_STYLE: CSSProperties = {
  borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
  fontSize: 13,
  fontVariantNumeric: 'tabular-nums',
  padding: '10px 12px',
  textAlign: 'right',
  whiteSpace: 'nowrap',
};

const MUTED: CSSProperties = { color: SHIFT_TOKENS.textTertiary };

const flagWhen = (
  count: number,
  color: string,
  fontWeight = 500,
): CSSProperties => (count > 0 ? { color, fontWeight } : MUTED);

// The figure cells of one line, shared by the member rows and the total row.
const FigureCells = ({
  figures,
  isTotal,
}: {
  figures: TimesheetFigures;
  isTotal: boolean;
}) => {
  const strong: CSSProperties = isTotal ? { fontWeight: 600 } : {};

  return (
    <>
      <td style={{ ...BODY_CELL_STYLE, ...strong }}>{figures.shiftCount}</td>
      <td style={{ ...BODY_CELL_STYLE, ...strong }}>{figures.regularHours}</td>
      <td style={{ ...BODY_CELL_STYLE, ...MUTED }}>{figures.holiday15Hours}</td>
      <td style={{ ...BODY_CELL_STYLE, ...strong }}>{figures.holiday2Hours}</td>
      <td style={{ ...BODY_CELL_STYLE, fontWeight: isTotal ? 700 : 600 }}>
        {figures.convertedHours}
      </td>
      <td
        style={{
          ...BODY_CELL_STYLE,
          ...flagWhen(figures.lateCount, SLOW_TEXT),
        }}
      >
        {readLateText(figures)}
      </td>
      <td
        style={{
          ...BODY_CELL_STYLE,
          ...flagWhen(figures.missedPunchCount, SHIFT_TOKENS.redText),
        }}
      >
        {figures.missedPunchCount}
      </td>
      <td
        style={{
          ...BODY_CELL_STYLE,
          ...flagWhen(figures.lateCancelCount, SHIFT_TOKENS.redText),
        }}
      >
        {readLateCancelText(figures)}
      </td>
      <td
        style={{
          ...BODY_CELL_STYLE,
          ...flagWhen(figures.slowReplyCount, SLOW_TEXT),
        }}
      >
        {figures.slowReplyCount}
      </td>
      <td
        style={{
          ...BODY_CELL_STYLE,
          ...flagWhen(figures.verySlowReplyCount, SHIFT_TOKENS.redText, 600),
        }}
      >
        {figures.verySlowReplyCount}
      </td>
    </>
  );
};

const MemberRow = ({
  row,
  onOpen,
}: {
  row: TimesheetRowEntry;
  onOpen: (memberId: string) => void;
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const state = readConfirmationState(row);
  const chip = readConfirmationChip(state);
  const memberId = row.memberId;

  return (
    <tr
      onClick={() => {
        if (memberId !== null) {
          onOpen(memberId);
        }
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        background: isHovered
          ? SHIFT_TOKENS.backgroundHover
          : state === 'DISPUTED'
            ? SHIFT_TOKENS.backgroundTransparentLighter
            : undefined,
        cursor: memberId === null ? 'default' : 'pointer',
      }}
    >
      <td style={{ ...BODY_CELL_STYLE, textAlign: 'left' }}>
        <span
          style={{
            alignItems: 'center',
            display: 'inline-flex',
            fontWeight: 500,
            gap: 8,
          }}
        >
          <ShiftAvatar name={row.memberName ?? '?'} seed={memberId ?? row.id} />
          {row.memberName ?? '—'}
        </span>
      </td>
      <FigureCells figures={readTimesheetFigures(row)} isTotal={false} />
      <td style={{ ...BODY_CELL_STYLE, textAlign: 'left' }}>
        <MyShiftChip tone={chip.tone} hasDot={false} label={chip.label} />
      </td>
    </tr>
  );
};

type TimesheetTableProps = {
  overview: TimesheetOverview;
  onOpenRow: (memberId: string) => void;
};

export const TimesheetTable = ({
  overview,
  onOpenRow,
}: TimesheetTableProps) => (
  <section style={{ ...MY_SHIFT_CARD_STYLE, overflow: 'hidden' }}>
    {overview.rows.length === 0 ? (
      <div
        key="empty"
        style={{ color: SHIFT_TOKENS.textSecondary, padding: '24px 16px' }}
      >
        {t('There is no timesheet for this month yet.')}
      </div>
    ) : (
      <div key="table" style={{ overflowX: 'auto' }}>
        <table
          style={{ borderCollapse: 'collapse', minWidth: 1080, width: '100%' }}
        >
          <thead>
            <tr>
              <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>CS</th>
              <th style={HEADER_CELL_STYLE}>{t('Shifts')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Regular hours')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Holiday hours ×1.5')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Holiday hours ×2')}</th>
              <th
                style={{
                  ...HEADER_CELL_STYLE,
                  color: SHIFT_TOKENS.textPrimary,
                }}
              >
                {t('Converted hours')}
              </th>
              <th style={HEADER_CELL_STYLE}>{t('Late check-in')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Forgot check-in/out')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Late cancel')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Slow replies')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Very slow replies')}</th>
              <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>
                {t('CS confirmation')}
              </th>
            </tr>
          </thead>
          <tbody>
            {overview.rows.map((row) => (
              <MemberRow key={row.id} row={row} onOpen={onOpenRow} />
            ))}
            <tr
              key="total"
              style={{ background: SHIFT_TOKENS.backgroundSecondary }}
            >
              <td
                style={{
                  ...BODY_CELL_STYLE,
                  fontWeight: 600,
                  textAlign: 'left',
                }}
              >
                {t('Total')}
              </td>
              <FigureCells
                figures={readTimesheetFigures(overview.totals)}
                isTotal
              />
              <td style={BODY_CELL_STYLE} />
            </tr>
          </tbody>
        </table>
      </div>
    )}
    <div
      style={{
        borderTop: `1px solid ${SHIFT_TOKENS.border}`,
        color: SHIFT_TOKENS.textSecondary,
        display: 'flex',
        flexWrap: 'wrap',
        fontSize: 12,
        gap: 16,
        padding: '10px 14px',
      }}
    >
      <span>
        {t(
          'Converted hours = regular hours + holiday hours ×1.5 + holiday hours ×2',
        )}
      </span>
      <span>
        {t('Late cancel: that shift earns no hours, no extra penalty')}
      </span>
      <span>{t('Click a row to see each week and each shift')}</span>
    </div>
  </section>
);
