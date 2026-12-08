import { t } from 'twenty-sdk/front-component';
import { IconLock } from 'twenty-ui/icon';

import { readRowMinutes } from '../../../utils/registration-rows.util';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readDayHeading } from './register-labels';
import {
  REGISTER_CELL_STYLE,
  REGISTER_MONO_STYLE,
  RegisterCard,
  RegisterColumnHeading,
  RegisterLinkButton,
} from './register-layout';
import { type FixedDay } from './utils/registration-grid.util';
import { formatHours } from './utils/registration-status.util';

type FixedShiftsCardProps = {
  fixedDays: FixedDay[];
  sharedShift: {
    templateName: string | null;
    templateCode: string | null;
    startTime: string | null;
    endTime: string | null;
  } | null;
  onRequestLeave: () => void;
};

const formatWindow = (startTime: string | null, endTime: string | null) =>
  `${startTime ?? '?'} – ${endTime ?? '?'}`;

export const FixedShiftsCard = ({
  fixedDays,
  sharedShift,
  onRequestLeave,
}: FixedShiftsCardProps) => (
  <RegisterCard
    title={
      sharedShift === null
        ? t('Fixed shifts Mon – Fri')
        : `${t('Fixed shifts Mon – Fri')} · ${sharedShift.templateName ?? ''} ${formatWindow(sharedShift.startTime, sharedShift.endTime)}`
    }
    badges={
      <>
        {sharedShift?.templateCode ? (
          <span key="code" style={REGISTER_MONO_STYLE}>
            {sharedShift.templateCode}
          </span>
        ) : null}
        <span
          style={{
            alignItems: 'center',
            background: SHIFT_TOKENS.backgroundTertiary,
            borderRadius: SHIFT_TOKENS.radiusSmall,
            color: SHIFT_TOKENS.textPrimary,
            display: 'inline-flex',
            fontSize: 12,
            fontWeight: 500,
            gap: 5,
            height: 22,
            padding: '0 8px',
            whiteSpace: 'nowrap',
          }}
        >
          <IconLock size={12} />
          {t('Fixed, cannot be changed')}
        </span>
      </>
    }
    aside={
      <RegisterLinkButton
        label={t('Need a day off? Send a leave request / ask someone to cover')}
        onClick={onRequestLeave}
      />
    }
  >
    <div
      style={{
        display: 'grid',
        gap: 8,
        gridTemplateColumns: `repeat(${fixedDays.length}, minmax(0, 1fr))`,
      }}
    >
      {fixedDays.map((day) => (
        <div
          key={day.date}
          style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
        >
          <RegisterColumnHeading text={readDayHeading(day.date)} />
          {day.rows.length === 0 ? (
            <div
              key="empty"
              style={{
                ...REGISTER_CELL_STYLE,
                border: `1px dashed ${SHIFT_TOKENS.border}`,
                color: SHIFT_TOKENS.textTertiary,
                fontWeight: 400,
              }}
            >
              {t('No fixed shift')}
            </div>
          ) : (
            day.rows.map((row) => (
              <div
                key={row.id}
                style={{
                  ...REGISTER_CELL_STYLE,
                  background: SHIFT_TOKENS.backgroundTertiary,
                  color: SHIFT_TOKENS.textPrimary,
                }}
              >
                <span style={{ fontWeight: 600 }}>
                  {t('{hours}h', { hours: formatHours(readRowMinutes(row)) })}
                </span>
                <span
                  style={{ color: SHIFT_TOKENS.textSecondary, fontWeight: 400 }}
                >
                  {sharedShift === null
                    ? `${row.templateName ?? ''} ${formatWindow(row.startTime, row.endTime)}`
                    : formatWindow(row.startTime, row.endTime)}
                </span>
              </div>
            ))
          )}
        </div>
      ))}
    </div>
  </RegisterCard>
);
