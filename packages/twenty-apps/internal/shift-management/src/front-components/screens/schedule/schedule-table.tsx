import { t } from 'twenty-sdk/front-component';

import {
  type ScheduleEmptySlot,
  type ScheduleHoliday,
  type ScheduleItem,
  type ScheduleTable as ScheduleTableData,
} from '../../../types/schedule-overview';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { ShiftAvatar } from '../../components/shift-avatar';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readWeekdayLabel } from '../register/register-labels';
import { type ScheduleEditItem } from './schedule-edit-modal';
import {
  readHoursText,
  readScheduleItemStatus,
  readScheduleRowDetail,
} from './schedule-labels';
import {
  SCHEDULE_CARD_STYLE,
  SCHEDULE_TONE_STYLES,
  ScheduleDot,
} from './schedule-layout';
import {
  filterScheduleItems,
  findItemEmptySlot,
  isEditableScheduleItem,
  readScheduleItemTone,
  type ScheduleTone,
} from './utils/schedule-view.util';

const HEAD_CELL_STYLE = {
  background: SHIFT_TOKENS.backgroundSecondary,
  borderBottom: `1px solid ${SHIFT_TOKENS.border}`,
  color: SHIFT_TOKENS.textSecondary,
  fontSize: 12,
  fontWeight: 500,
  padding: 10,
  textAlign: 'left',
} as const;

const BODY_CELL_STYLE = {
  borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
  borderRight: `1px solid ${SHIFT_TOKENS.borderLight}`,
  padding: 6,
  verticalAlign: 'top',
} as const;

const MONO_STYLE = {
  color: SHIFT_TOKENS.textTertiary,
  fontFamily: 'ui-monospace, Menlo, monospace',
  fontSize: 11,
} as const;

export const ScheduleItemBox = ({ item }: { item: ScheduleItem }) => {
  const tone = SCHEDULE_TONE_STYLES[readScheduleItemTone(item.state)];
  const hasPerson = item.memberId !== null && item.memberName !== null;

  return (
    <div
      style={{
        ...tone.box,
        borderRadius: 6,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        minHeight: 44,
        padding: '6px 8px',
      }}
    >
      {hasPerson ? (
        <div
          key="person"
          style={{
            alignItems: 'center',
            color: SHIFT_TOKENS.textPrimary,
            display: 'flex',
            fontSize: 12,
            fontWeight: 600,
            gap: 6,
            minWidth: 0,
          }}
        >
          <ShiftAvatar
            name={item.memberName ?? '?'}
            seed={item.memberId ?? item.key}
          />
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {item.memberName}
          </span>
          <span
            style={{
              color: SHIFT_TOKENS.textSecondary,
              fontWeight: 500,
              marginLeft: 'auto',
            }}
          >
            {readHoursText(item.minutes)}
          </span>
        </div>
      ) : null}
      {item.isPartial ? (
        <span key="window" style={{ ...MONO_STYLE, fontSize: 11 }}>
          {`${item.startTime ?? ''}–${item.endTime ?? ''}`}
        </span>
      ) : null}
      <div
        style={{
          alignItems: 'center',
          color: tone.text,
          display: 'flex',
          fontSize: 11,
          fontWeight: 500,
          gap: 4,
        }}
      >
        <ScheduleDot color={tone.dot} />
        <span>{readScheduleItemStatus(item)}</span>
      </div>
    </div>
  );
};

type ScheduleTableProps = {
  title: string;
  subtitle: string;
  table: ScheduleTableData;
  today: string;
  holidayByDate: Map<string, ScheduleHoliday>;
  memberFilter: string | null;
  minWidth: number;
  emptySlots?: ScheduleEmptySlot[];
  onAssignSlot?: (slot: ScheduleEmptySlot) => void;
  onEditItem?: (item: ScheduleEditItem) => void;
};

const ITEM_BUTTON_STYLE = {
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  fontFamily: 'inherit',
  padding: 0,
  textAlign: 'left',
  width: '100%',
} as const;

export const ScheduleTable = ({
  title,
  subtitle,
  table,
  today,
  holidayByDate,
  memberFilter,
  minWidth,
  emptySlots = [],
  onAssignSlot,
  onEditItem,
}: ScheduleTableProps) => (
  <section style={{ ...SCHEDULE_CARD_STYLE, overflow: 'hidden' }}>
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
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {subtitle}
      </span>
    </div>
    <div style={{ overflowX: 'auto' }}>
      <table
        style={{
          borderCollapse: 'collapse',
          minWidth,
          tableLayout: 'fixed',
          width: '100%',
        }}
      >
        <thead>
          <tr>
            <th style={{ ...HEAD_CELL_STYLE, width: 150 }}>{t('Time slot')}</th>
            {table.dates.map((date) => {
              const isToday = date === today;
              const holiday = holidayByDate.get(date);

              return (
                <th
                  key={date}
                  style={{
                    ...HEAD_CELL_STYLE,
                    ...(isToday
                      ? {
                          background: SHIFT_TOKENS.accentSoft,
                          color: SHIFT_TOKENS.accent,
                        }
                      : {}),
                  }}
                >
                  {`${readWeekdayLabel(date)} `}
                  <span
                    style={{
                      color: SHIFT_TOKENS.textTertiary,
                      fontWeight: 400,
                    }}
                  >
                    {formatDayMonth(date)}
                  </span>
                  {isToday ? (
                    <span
                      key="today"
                      style={{
                        color: SHIFT_TOKENS.accent,
                        fontSize: 11,
                        fontWeight: 600,
                        marginLeft: 4,
                      }}
                    >
                      {t('Today')}
                    </span>
                  ) : null}
                  {holiday === undefined ? null : (
                    <span
                      key="holiday"
                      title={holiday.name}
                      style={{
                        background: 'var(--t-tag-background-orange, #fdeee3)',
                        borderRadius: SHIFT_TOKENS.radiusSmall,
                        color: 'var(--t-tag-text-orange, #b45309)',
                        fontSize: 11,
                        fontWeight: 600,
                        marginLeft: 4,
                        padding: '1px 5px',
                      }}
                    >
                      {`${holiday.name} ×${holiday.multiplier}`}
                    </span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.key}>
              <td
                style={{
                  ...BODY_CELL_STYLE,
                  background: SHIFT_TOKENS.backgroundSecondary,
                  padding: 10,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  {row.templateId === null
                    ? t('OT and other shifts')
                    : row.name}
                </div>
                <div
                  style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
                >
                  {readScheduleRowDetail(row)}
                </div>
                {row.code === null ? null : (
                  <div key="code" style={MONO_STYLE}>
                    {row.code}
                  </div>
                )}
              </td>
              {row.cells.map((cell) => (
                <td
                  key={cell.date}
                  style={{
                    ...BODY_CELL_STYLE,
                    background:
                      cell.date === today
                        ? SHIFT_TOKENS.backgroundTransparentLighter
                        : undefined,
                  }}
                >
                  <div
                    style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
                  >
                    {filterScheduleItems(cell.items, memberFilter).map(
                      (item) => {
                        const slot =
                          onAssignSlot === undefined
                            ? null
                            : findItemEmptySlot({
                                item,
                                shiftTemplateId: row.templateId,
                                date: cell.date,
                                emptySlots,
                              });

                        if (slot !== null) {
                          return (
                            <button
                              key={item.key}
                              type="button"
                              title={t('Assign CS')}
                              onClick={() => onAssignSlot?.(slot)}
                              style={ITEM_BUTTON_STYLE}
                            >
                              <ScheduleItemBox item={item} />
                            </button>
                          );
                        }

                        if (
                          onEditItem === undefined ||
                          !isEditableScheduleItem(item) ||
                          item.shiftId === null ||
                          item.memberId === null ||
                          item.startTime === null ||
                          item.endTime === null
                        ) {
                          return <ScheduleItemBox key={item.key} item={item} />;
                        }

                        const editItem: ScheduleEditItem = {
                          shiftId: item.shiftId,
                          memberId: item.memberId,
                          memberName: item.memberName,
                          date: cell.date,
                          templateId: row.templateId,
                          startTime: item.startTime,
                          endTime: item.endTime,
                          source: item.source,
                        };

                        // The click closure can outlive a refresh; a new key remounts it.
                        return (
                          <button
                            key={`${item.key}|${item.memberId}|${item.startTime}|${item.endTime}`}
                            type="button"
                            title={t('Edit shift')}
                            onClick={() => onEditItem(editItem)}
                            style={ITEM_BUTTON_STYLE}
                          >
                            <ScheduleItemBox item={item} />
                          </button>
                        );
                      },
                    )}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
);

const LEGEND: { tone: ScheduleTone; label: () => string }[] = [
  { tone: 'ok', label: () => t('On time') },
  { tone: 'late', label: () => t('Late check-in (after the grace minutes)') },
  { tone: 'miss', label: () => t('Missed check-in or check-out') },
  { tone: 'live', label: () => t('On duty') },
  { tone: 'plan', label: () => t('Registered, not started yet') },
];

export const ScheduleLegend = () => (
  <div
    style={{
      color: SHIFT_TOKENS.textSecondary,
      display: 'flex',
      flexWrap: 'wrap',
      fontSize: 12,
      gap: 16,
    }}
  >
    {LEGEND.map((entry) => (
      <span
        key={entry.tone}
        style={{ alignItems: 'center', display: 'inline-flex', gap: 6 }}
      >
        <ScheduleDot color={SCHEDULE_TONE_STYLES[entry.tone].dot} />
        {entry.label()}
      </span>
    ))}
    <span style={{ alignItems: 'center', display: 'inline-flex', gap: 6 }}>
      <span
        aria-hidden
        style={{
          border: `1px dashed ${SHIFT_TOKENS.red}`,
          borderRadius: 3,
          height: 10,
          width: 14,
        }}
      />
      {t('Required shift with nobody')}
    </span>
  </div>
);
