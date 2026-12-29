import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconChevronLeft, IconChevronRight, IconLock } from 'twenty-ui/icon';

import { type BonusScreenOverview } from '../../../types/bonus-screen-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftTag } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { formatMonthHeading } from '../../utils/format-month-heading.util';
import { MY_SHIFT_CARD_STYLE } from '../my-shift/my-shift-layout';
import { formatDayMonthTime } from '../schedule/utils/schedule-view.util';
import {
  BONUS_STEP_KEYS,
  type BonusStepKey,
  countRemaining,
} from './utils/bonus-view.util';

export const BonusToolbar = ({
  overview,
  actions,
  onStepMonth,
}: {
  overview: BonusScreenOverview;
  actions: ReactNode;
  onStepMonth: (months: number) => void;
}) => (
  <div
    style={{ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: 12 }}
  >
    <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>{t('Payout')}</h1>
    <div style={{ alignItems: 'center', display: 'flex', gap: 4 }}>
      <ShiftButton
        ariaLabel={t('Previous month')}
        startIcon={<IconChevronLeft size={14} />}
        onClick={() => onStepMonth(-1)}
      />
      <span style={{ fontWeight: 500, padding: '0 6px' }}>
        {formatMonthHeading(overview.month)}
      </span>
      <ShiftButton
        ariaLabel={t('Next month')}
        startIcon={<IconChevronRight size={14} />}
        onClick={() => onStepMonth(1)}
      />
    </div>
    {overview.closedAt === null ? (
      <ShiftTag key="open" label={t('Provisional')} tone="yellow" />
    ) : (
      <span
        key="closed"
        style={{
          alignItems: 'center',
          color: SHIFT_TOKENS.textSecondary,
          display: 'inline-flex',
          fontSize: 12,
          gap: 5,
        }}
      >
        <IconLock size={12} />
        {overview.isImported
          ? t('Closed, copied from the old sheet')
          : t('Closed {time}', {
              time: formatDayMonthTime(overview.closedAt),
            })}
      </span>
    )}
    <div style={{ flex: 1 }} />
    {actions}
  </div>
);

const readStepLabel = (step: BonusStepKey): string => {
  switch (step) {
    case 'REVIEWS':
      return t('Assign reviews');
    case 'ITEMS':
      return t('Approve items');
    case 'DISPUTES':
      return t('Disputes');
    case 'CLOSE':
      return t('Close the month');
  }
};

export const BonusStepBar = ({
  overview,
  activeStep,
  onSelect,
}: {
  overview: BonusScreenOverview;
  activeStep: BonusStepKey;
  onSelect: (step: BonusStepKey) => void;
}) => {
  const remaining = countRemaining(overview);
  const isClosed = overview.closedAt !== null;

  return (
    <nav
      aria-label={t('Steps of the month')}
      style={{
        ...MY_SHIFT_CARD_STYLE,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 4,
        padding: 6,
      }}
    >
      {BONUS_STEP_KEYS.map((step, index) => {
        const isActive = step === activeStep;
        const count = remaining[step];
        const isDone = step === 'CLOSE' ? isClosed : count === 0;

        return (
          <button
            key={step}
            type="button"
            aria-current={isActive ? 'step' : undefined}
            onClick={() => onSelect(step)}
            style={{
              alignItems: 'center',
              background: isActive ? SHIFT_TOKENS.accentSoft : 'transparent',
              border: 'none',
              borderRadius: SHIFT_TOKENS.radiusSmall,
              color: SHIFT_TOKENS.textPrimary,
              cursor: 'pointer',
              display: 'flex',
              flex: '1 1 180px',
              fontFamily: SHIFT_TOKENS.fontFamily,
              fontSize: 13,
              fontWeight: isActive ? 600 : 500,
              gap: 8,
              height: 40,
              padding: '0 12px',
              textAlign: 'left',
            }}
          >
            <span
              style={{
                alignItems: 'center',
                background: isDone
                  ? SHIFT_TOKENS.green
                  : isActive
                    ? SHIFT_TOKENS.accent
                    : SHIFT_TOKENS.backgroundTertiary,
                borderRadius: '50%',
                color:
                  isDone || isActive ? '#ffffff' : SHIFT_TOKENS.textSecondary,
                display: 'inline-flex',
                flex: 'none',
                fontSize: 12,
                fontWeight: 600,
                height: 22,
                justifyContent: 'center',
                width: 22,
              }}
            >
              {isDone ? '✓' : index + 1}
            </span>
            <span>{readStepLabel(step)}</span>
            {count === 0 ? null : (
              <ShiftTag
                key="count"
                label={t('{count} left', { count })}
                tone="orange"
              />
            )}
          </button>
        );
      })}
    </nav>
  );
};
