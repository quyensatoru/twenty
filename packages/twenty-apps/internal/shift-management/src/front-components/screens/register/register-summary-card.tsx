import { t } from 'twenty-sdk/front-component';

import { type RegistrationError } from '../../../types/registration-error';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { type RuleTick } from './register-labels';
import { type HoursBreakdown } from './utils/registration-check.util';
import { formatHours } from './utils/registration-status.util';

type RegisterSummaryCardProps = {
  weekNumber: number;
  totalMinutes: number;
  minimumMinutes: number;
  breakdown: HoursBreakdown;
  showsExtraNight: boolean;
  ruleTicks: RuleTick[];
  // The save would be refused; the weekly rules show as ticks above.
  isBlocked: boolean;
  // Refusals other than the weekly rules.
  formErrors: RegistrationError[];
  isFirstSubmission: boolean;
  hasWeekStarted: boolean;
  isSaving: boolean;
  savedAtTime: string | null;
  onSave: () => void;
};

// The bar runs past the minimum so a full week does not read as a full bar.
const BAR_SCALE_OVER_MINIMUM = 1.55;

const BreakdownLine = ({
  label,
  minutes,
}: {
  label: string;
  minutes: number;
}) => (
  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
    <span>{label}</span>
    <span style={{ color: SHIFT_TOKENS.textPrimary, fontWeight: 500 }}>
      {t('{hours}h', { hours: formatHours(minutes) })}
    </span>
  </div>
);

export const RegisterSummaryCard = ({
  weekNumber,
  totalMinutes,
  minimumMinutes,
  breakdown,
  showsExtraNight,
  ruleTicks,
  isBlocked,
  formErrors,
  isFirstSubmission,
  hasWeekStarted,
  isSaving,
  savedAtTime,
  onSave,
}: RegisterSummaryCardProps) => {
  const isMinimumMet = totalMinutes >= minimumMinutes;
  const scaleMinutes = Math.max(
    minimumMinutes * BAR_SCALE_OVER_MINIMUM,
    totalMinutes,
    1,
  );

  return (
    <section
      style={{
        background: SHIFT_TOKENS.background,
        border: `1px solid ${SHIFT_TOKENS.border}`,
        borderRadius: SHIFT_TOKENS.radius,
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        padding: 16,
      }}
    >
      <span
        style={{
          color: SHIFT_TOKENS.textSecondary,
          fontSize: 12,
          fontWeight: 500,
        }}
      >
        {t('Total hours, week {weekNumber}', { weekNumber })}
      </span>
      <div style={{ alignItems: 'baseline', display: 'flex', gap: 6 }}>
        <span
          style={{
            color: isMinimumMet
              ? SHIFT_TOKENS.textPrimary
              : SHIFT_TOKENS.redText,
            fontSize: 32,
            fontWeight: 600,
          }}
        >
          {t('{hours}h', { hours: formatHours(totalMinutes) })}
        </span>
        <span style={{ color: SHIFT_TOKENS.textSecondary }}>
          {t('/ minimum {minimumHours}h', {
            minimumHours: formatHours(minimumMinutes),
          })}
        </span>
      </div>
      <div
        style={{
          background: SHIFT_TOKENS.backgroundTertiary,
          borderRadius: 4,
          height: 8,
          position: 'relative',
        }}
      >
        <div
          style={{
            background: isMinimumMet ? SHIFT_TOKENS.accent : SHIFT_TOKENS.red,
            borderRadius: 4,
            height: 8,
            width: `${Math.round((totalMinutes / scaleMinutes) * 100)}%`,
          }}
        />
        <div
          style={{
            background: SHIFT_TOKENS.textPrimary,
            height: 14,
            left: `${Math.round((minimumMinutes / scaleMinutes) * 100)}%`,
            position: 'absolute',
            top: -3,
            width: 2,
          }}
        />
      </div>
      <div
        style={{
          color: SHIFT_TOKENS.textSecondary,
          display: 'flex',
          flexDirection: 'column',
          fontSize: 12,
          gap: 4,
        }}
      >
        <BreakdownLine
          label={t('Fixed shifts Mon – Fri')}
          minutes={breakdown.fixedMinutes}
        />
        {showsExtraNight ? (
          <BreakdownLine
            key="extra-night"
            label={t('Extra night')}
            minutes={breakdown.extraNightMinutes}
          />
        ) : null}
        <BreakdownLine
          label={t('Weekend')}
          minutes={breakdown.weekendMinutes}
        />
        {breakdown.otherMinutes > 0 ? (
          <BreakdownLine
            key="other"
            label={t('Other shifts')}
            minutes={breakdown.otherMinutes}
          />
        ) : null}
      </div>
      <div
        style={{
          borderTop: `1px solid ${SHIFT_TOKENS.borderLight}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          paddingTop: 12,
        }}
      >
        {ruleTicks.map((rule) => (
          <div
            key={`${rule.key}-${rule.isOk}`}
            style={{
              alignItems: 'flex-start',
              display: 'flex',
              gap: 8,
              lineHeight: 1.4,
            }}
          >
            <span
              aria-hidden
              style={{
                alignItems: 'center',
                background: rule.isOk
                  ? SHIFT_TOKENS.greenSoft
                  : SHIFT_TOKENS.redSoft,
                borderRadius: '50%',
                color: rule.isOk
                  ? SHIFT_TOKENS.greenText
                  : SHIFT_TOKENS.redText,
                display: 'inline-flex',
                flex: 'none',
                fontSize: 11,
                fontWeight: 700,
                height: 18,
                justifyContent: 'center',
                width: 18,
              }}
            >
              {rule.isOk ? '✓' : '!'}
            </span>
            <span
              style={{
                color: rule.isOk
                  ? SHIFT_TOKENS.textPrimary
                  : SHIFT_TOKENS.redText,
                fontWeight: rule.isOk ? 400 : 500,
              }}
            >
              {rule.text}
            </span>
          </div>
        ))}
      </div>
      {hasWeekStarted ? (
        <span
          key="week-started"
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
        >
          {t(
            'This week has started: you can only drop or shorten shifts that have not started.',
          )}
        </span>
      ) : null}
      <button
        key={`save-${isBlocked || isSaving}`}
        type="button"
        disabled={isBlocked || isSaving}
        onClick={onSave}
        style={{
          background: SHIFT_TOKENS.accent,
          border: `1px solid ${SHIFT_TOKENS.accent}`,
          borderRadius: 6,
          color: '#ffffff',
          cursor: isBlocked || isSaving ? 'not-allowed' : 'pointer',
          fontFamily: SHIFT_TOKENS.fontFamily,
          fontSize: 14,
          fontWeight: 500,
          height: 40,
          opacity: isBlocked || isSaving ? 0.45 : 1,
        }}
      >
        {isFirstSubmission
          ? t('Submit registration')
          : t('Update registration')}
      </button>
      {isBlocked ? (
        <div
          key="blocked"
          role="alert"
          style={{
            color: SHIFT_TOKENS.redText,
            display: 'flex',
            flexDirection: 'column',
            fontSize: 12,
            gap: 4,
            textAlign: 'center',
          }}
        >
          <span>{t('Not ready to submit yet.')}</span>
          {formErrors.map((error, index) => (
            <span key={`${index}-${error.message}`}>
              {t(error.message, error.values)}
            </span>
          ))}
        </div>
      ) : savedAtTime === null ? null : (
        <span
          key="saved"
          style={{
            color: SHIFT_TOKENS.greenText,
            fontSize: 12,
            textAlign: 'center',
          }}
        >
          {t('Saved at {time}. Managers see the new version right away.', {
            time: savedAtTime,
          })}
        </span>
      )}
    </section>
  );
};
