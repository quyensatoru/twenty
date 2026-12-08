import { t } from 'twenty-sdk/front-component';
import { IconChevronLeft, IconChevronRight, IconPlus } from 'twenty-ui/icon';

import { type ScheduleMemberOption } from '../../../types/schedule-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftSelect } from '../../components/shift-select';
import { SHIFT_TOKENS } from '../../components/shift-tokens';

export const ALL_MEMBERS_FILTER = 'all';

type ScheduleToolbarProps = {
  heading: string;
  rangeText: string;
  mode: 'WEEK' | 'MONTH';
  members: ScheduleMemberOption[];
  memberFilter: string;
  canManage: boolean;
  registrationWeekNumber: number;
  onStep: (delta: number) => void;
  onCurrent: () => void;
  onSelectMode: (mode: 'WEEK' | 'MONTH') => void;
  onFilter: (memberId: string) => void;
  onAddOt: () => void;
  onViewRegistration: () => void;
};

const ModeButton = ({
  label,
  isActive,
  hasDivider,
  onClick,
}: {
  label: string;
  isActive: boolean;
  hasDivider: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    aria-pressed={isActive}
    onClick={onClick}
    style={{
      background: isActive
        ? SHIFT_TOKENS.backgroundTertiary
        : SHIFT_TOKENS.background,
      border: 'none',
      borderLeft: hasDivider ? `1px solid ${SHIFT_TOKENS.border}` : 'none',
      color: isActive ? SHIFT_TOKENS.textPrimary : SHIFT_TOKENS.textSecondary,
      cursor: 'pointer',
      fontFamily: SHIFT_TOKENS.fontFamily,
      fontSize: 13,
      fontWeight: 500,
      height: 26,
      padding: '0 12px',
    }}
  >
    {label}
  </button>
);

export const ScheduleToolbar = ({
  heading,
  rangeText,
  mode,
  members,
  memberFilter,
  canManage,
  registrationWeekNumber,
  onStep,
  onCurrent,
  onSelectMode,
  onFilter,
  onAddOt,
  onViewRegistration,
}: ScheduleToolbarProps) => (
  <div
    style={{ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: 12 }}
  >
    <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>{heading}</h1>
    <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 14 }}>
      {rangeText}
    </span>
    <div style={{ display: 'flex', gap: 4 }}>
      <ShiftButton
        ariaLabel={mode === 'WEEK' ? t('Previous week') : t('Previous month')}
        startIcon={<IconChevronLeft size={14} />}
        onClick={() => onStep(-1)}
      />
      <ShiftButton onClick={onCurrent}>
        {mode === 'WEEK' ? t('This week') : t('This month')}
      </ShiftButton>
      <ShiftButton
        ariaLabel={mode === 'WEEK' ? t('Next week') : t('Next month')}
        startIcon={<IconChevronRight size={14} />}
        onClick={() => onStep(1)}
      />
    </div>
    <div style={{ flex: 1 }} />
    <div
      style={{
        border: `1px solid ${SHIFT_TOKENS.border}`,
        borderRadius: SHIFT_TOKENS.radiusSmall,
        display: 'inline-flex',
        overflow: 'hidden',
      }}
    >
      <ModeButton
        label={t('Week')}
        isActive={mode === 'WEEK'}
        hasDivider={false}
        onClick={() => onSelectMode('WEEK')}
      />
      <ModeButton
        label={t('Month')}
        isActive={mode === 'MONTH'}
        hasDivider
        onClick={() => onSelectMode('MONTH')}
      />
    </div>
    <div style={{ width: 180 }}>
      <ShiftSelect
        ariaLabel={t('Filter by CS')}
        value={memberFilter}
        options={[
          { value: ALL_MEMBERS_FILTER, label: t('All CS') },
          ...members.map((member) => ({
            value: member.memberId,
            label: member.memberName ?? member.memberId,
          })),
        ]}
        onChange={onFilter}
      />
    </div>
    {canManage ? (
      <ShiftButton
        key="add-ot"
        startIcon={<IconPlus size={14} />}
        onClick={onAddOt}
      >
        {t('Add OT shift')}
      </ShiftButton>
    ) : null}
    <ShiftButton variant="primary" onClick={onViewRegistration}>
      {t('View registration, week {weekNumber}', {
        weekNumber: registrationWeekNumber,
      })}
    </ShiftButton>
  </div>
);
