import { type CSSProperties, type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';

import {
  type CrispGridCell,
  type CrispMemberSummary,
  type CrispShiftGrid,
} from '../../../types/crisp-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftSegmentedControl } from '../../components/shift-segmented-control';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { MY_SHIFT_CARD_STYLE } from '../my-shift/my-shift-layout';
import { formatCompactWindow } from '../my-shift/utils/my-shift-view.util';
import { readDayHeading } from '../register/register-labels';
import { CRISP_LEVEL_COLORS } from './crisp-sections';
import {
  type CrispCellLook,
  formatMinutesAndSeconds,
  isLiveWindow,
  readCrispCellLook,
  readLevelBar,
} from './utils/crisp-view.util';

// Below this share of replies within the slow threshold a row is flagged, as
// the design marks it.
const WEAK_WITHIN_PERCENT = 90;

export type CrispTablePeriod = 'WEEK' | 'MONTH';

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

const MUTED_STYLE: CSSProperties = { color: SHIFT_TOKENS.textTertiary };

const readCountStyle = (count: number, color: string): CSSProperties =>
  count > 0 ? { color, fontWeight: 600 } : MUTED_STYLE;

const SectionHeader = ({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) => (
  <div
    style={{
      alignItems: 'center',
      borderBottom: `1px solid ${SHIFT_TOKENS.border}`,
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8,
      padding: '12px 14px',
    }}
  >
    <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
    {children}
  </div>
);

const LevelBar = ({ member }: { member: CrispMemberSummary }) => {
  const bar = readLevelBar(member);

  return (
    <div
      role="img"
      aria-label={t('{ok} on target, {slow} slow, {verySlow} very slow', {
        ok: member.okCount,
        slow: member.slowCount,
        verySlow: member.verySlowCount,
      })}
      style={{
        background: SHIFT_TOKENS.backgroundTertiary,
        borderRadius: 4,
        display: 'flex',
        height: 8,
        overflow: 'hidden',
        width: 160,
      }}
    >
      <div
        style={{
          background: CRISP_LEVEL_COLORS.ok,
          width: `${bar.okPercent}%`,
        }}
      />
      <div
        style={{
          background: CRISP_LEVEL_COLORS.slow,
          width: `${bar.slowPercent}%`,
        }}
      />
      <div
        style={{
          background: CRISP_LEVEL_COLORS.verySlow,
          width: `${bar.verySlowPercent}%`,
        }}
      />
    </div>
  );
};

type CrispMemberTableProps = {
  period: CrispTablePeriod;
  periodLabel: string;
  members: CrispMemberSummary[] | null;
  // Set while the month figures load or after they failed.
  message: string | null;
  slowReplyMinutes: number;
  onPeriod: (period: CrispTablePeriod) => void;
};

export const CrispMemberTable = ({
  period,
  periodLabel,
  members,
  message,
  slowReplyMinutes,
  onPeriod,
}: CrispMemberTableProps) => (
  <section style={{ ...MY_SHIFT_CARD_STYLE, overflow: 'hidden' }}>
    <SectionHeader title={t('By CS')}>
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {periodLabel}
      </span>
      <div style={{ flex: 1 }} />
      <ShiftSegmentedControl
        ariaLabel={t('Period')}
        value={period}
        options={[
          { value: 'WEEK', label: t('Week') },
          { value: 'MONTH', label: t('Month') },
        ]}
        onChange={onPeriod}
      />
    </SectionHeader>
    {members === null ? (
      <ShiftStateMessage key="message" message={message ?? t('Loading…')} />
    ) : members.length === 0 ? (
      <div
        key="empty"
        style={{ color: SHIFT_TOKENS.textSecondary, padding: '14px 16px' }}
      >
        {t('No CS was on shift in this period.')}
      </div>
    ) : (
      <div key="table" style={{ overflowX: 'auto' }}>
        <table
          style={{ borderCollapse: 'collapse', minWidth: 860, width: '100%' }}
        >
          <thead>
            <tr>
              <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>CS</th>
              <th style={HEADER_CELL_STYLE}>{t('Shifts')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Messages to answer')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Median')}</th>
              <th style={HEADER_CELL_STYLE}>
                {t('Within {minutes} min', { minutes: slowReplyMinutes })}
              </th>
              <th style={HEADER_CELL_STYLE}>{t('Slow replies')}</th>
              <th style={HEADER_CELL_STYLE}>{t('Very slow replies')}</th>
              <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>
                {t('Breakdown')}
              </th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.memberId}>
                <td style={{ ...BODY_CELL_STYLE, textAlign: 'left' }}>
                  <span
                    style={{
                      alignItems: 'center',
                      display: 'inline-flex',
                      fontWeight: 500,
                      gap: 8,
                    }}
                  >
                    <ShiftAvatar
                      name={member.name ?? '?'}
                      seed={member.memberId}
                    />
                    {member.name ?? '—'}
                  </span>
                </td>
                <td style={BODY_CELL_STYLE}>{member.shiftCount}</td>
                <td style={BODY_CELL_STYLE}>{member.waitCount}</td>
                <td style={BODY_CELL_STYLE}>
                  {member.medianWaitMinutes === null
                    ? '—'
                    : formatMinutesAndSeconds(member.medianWaitMinutes)}
                </td>
                <td
                  style={{
                    ...BODY_CELL_STYLE,
                    ...(member.withinSlowPercent !== null &&
                    member.withinSlowPercent < WEAK_WITHIN_PERCENT
                      ? { color: CRISP_LEVEL_COLORS.slowText, fontWeight: 600 }
                      : {}),
                  }}
                >
                  {member.withinSlowPercent === null
                    ? '—'
                    : `${member.withinSlowPercent}%`}
                </td>
                <td
                  style={{
                    ...BODY_CELL_STYLE,
                    ...readCountStyle(
                      member.slowCount,
                      CRISP_LEVEL_COLORS.slowText,
                    ),
                  }}
                >
                  {member.slowCount}
                </td>
                <td
                  style={{
                    ...BODY_CELL_STYLE,
                    ...readCountStyle(
                      member.verySlowCount,
                      CRISP_LEVEL_COLORS.verySlowText,
                    ),
                  }}
                >
                  {member.verySlowCount}
                </td>
                <td style={{ ...BODY_CELL_STYLE, textAlign: 'left' }}>
                  <LevelBar member={member} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

const CELL_LOOKS: Record<CrispCellLook, { box: CSSProperties; text: string }> =
  {
    OK: {
      box: { background: SHIFT_TOKENS.greenSoft },
      text: SHIFT_TOKENS.greenText,
    },
    SLOW: {
      box: { background: SHIFT_TOKENS.backgroundOrange },
      text: CRISP_LEVEL_COLORS.slowText,
    },
    VERY_SLOW: {
      box: {
        background: SHIFT_TOKENS.redSoft,
        boxShadow: `inset 0 0 0 1px ${SHIFT_TOKENS.red}`,
      },
      text: CRISP_LEVEL_COLORS.verySlowText,
    },
    LIVE: {
      box: {
        background: SHIFT_TOKENS.backgroundBlue,
        boxShadow: `inset 0 0 0 1px ${SHIFT_TOKENS.accent}`,
      },
      text: SHIFT_TOKENS.accent,
    },
    NO_SHIFT: {
      box: {
        background: SHIFT_TOKENS.background,
        border: `1px dashed ${SHIFT_TOKENS.borderStrong}`,
      },
      text: SHIFT_TOKENS.textTertiary,
    },
    OUTSIDE: {
      box: {
        background: SHIFT_TOKENS.background,
        border: `1px dashed ${SHIFT_TOKENS.borderStrong}`,
      },
      text: SHIFT_TOKENS.textSecondary,
    },
  };

const readCountsText = (
  counts: Pick<CrispGridCell, 'waitCount' | 'slowCount' | 'verySlowCount'>,
): string =>
  [
    t('{count} messages', { count: counts.waitCount }),
    t('{count} slow', { count: counts.slowCount }),
    ...(counts.verySlowCount > 0
      ? [t('{count} very slow', { count: counts.verySlowCount })]
      : []),
  ].join(' · ');

const GridCell = ({
  look,
  title,
  text,
}: {
  look: CrispCellLook;
  title: string;
  text: string;
}) => (
  <div
    style={{
      ...CELL_LOOKS[look].box,
      borderRadius: 6,
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      fontSize: 12,
      gap: 2,
      minHeight: 44,
      padding: '6px 8px',
    }}
  >
    <span style={{ color: SHIFT_TOKENS.textPrimary, fontWeight: 600 }}>
      {title}
    </span>
    <span
      style={{
        color: CELL_LOOKS[look].text,
        fontWeight: look === 'VERY_SLOW' ? 600 : 400,
      }}
    >
      {text}
    </span>
  </div>
);

type CrispShiftGridProps = {
  grid: CrispShiftGrid;
  now: number;
  verySlowReplyMinutes: number;
};

const SLOT_HEADER_STYLE: CSSProperties = {
  color: SHIFT_TOKENS.textSecondary,
  fontSize: 12,
  fontWeight: 500,
  textAlign: 'left',
};

export const CrispShiftGridSection = ({
  grid,
  now,
  verySlowReplyMinutes,
}: CrispShiftGridProps) => (
  <section style={{ ...MY_SHIFT_CARD_STYLE, overflow: 'hidden' }}>
    <SectionHeader title={t('By shift')}>
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {t(
          'Each cell: CS on shift · messages · slow replies. Red: at least one wait over {minutes} min. Orange: slow replies above 10% of the shift messages. Dashed: outside shifts.',
          { minutes: verySlowReplyMinutes },
        )}
      </span>
    </SectionHeader>
    <div style={{ overflowX: 'auto', padding: 10 }}>
      <table
        style={{
          borderCollapse: 'separate',
          borderSpacing: 6,
          minWidth: 900,
          tableLayout: 'fixed',
          width: '100%',
        }}
      >
        <thead>
          <tr>
            <th style={{ ...SLOT_HEADER_STYLE, width: 110 }}>
              {t('Time window')}
            </th>
            {grid.days.map((date) => (
              <th key={date} style={SLOT_HEADER_STYLE}>
                {readDayHeading(date)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.slots.length === 0 ? (
            <tr key="empty">
              <td
                colSpan={grid.days.length + 1}
                style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 13 }}
              >
                {t('No shift this week.')}
              </td>
            </tr>
          ) : null}
          {grid.slots.map((slot) => (
            <tr key={slot.key}>
              <td style={{ fontSize: 12, paddingTop: 6, verticalAlign: 'top' }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  {slot.templateName ?? '—'}
                </div>
                <div style={{ color: SHIFT_TOKENS.textSecondary }}>
                  {formatCompactWindow(slot.startTime, slot.endTime)}
                </div>
              </td>
              {slot.cells.map((cell) => {
                const hasShift = cell.shiftIds.length > 0;
                const isLive =
                  hasShift &&
                  isLiveWindow({
                    date: cell.date,
                    startTime: slot.startTime,
                    endTime: slot.endTime,
                    now,
                  });
                const look = readCrispCellLook({
                  tone: cell.tone,
                  hasShift,
                  isLive,
                });

                return (
                  <td key={cell.date} style={{ verticalAlign: 'top' }}>
                    <GridCell
                      look={look}
                      title={
                        hasShift
                          ? cell.members.length === 0
                            ? t('Nobody')
                            : cell.members
                                .map((member) => member.name ?? '?')
                                .join(', ')
                          : t('No shift')
                      }
                      text={
                        hasShift
                          ? isLive
                            ? `${readCountsText(cell)} · ${t('on duty')}`
                            : readCountsText(cell)
                          : ''
                      }
                    />
                  </td>
                );
              })}
            </tr>
          ))}
          <tr key="outside">
            <td style={{ fontSize: 12, paddingTop: 6, verticalAlign: 'top' }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                {t('Outside shifts')}
              </div>
              <div style={{ color: SHIFT_TOKENS.textSecondary }}>
                {t('not counted')}
              </div>
            </td>
            {grid.outsideShift.map((day) => (
              <td key={day.date} style={{ verticalAlign: 'top' }}>
                <GridCell
                  look="OUTSIDE"
                  title={day.waitCount === 0 ? '—' : t('Nobody on shift')}
                  text={day.waitCount === 0 ? '' : readCountsText(day)}
                />
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  </section>
);
