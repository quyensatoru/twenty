import { Fragment } from 'react';
import { t } from 'twenty-sdk/front-component';

import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readDayHeading } from './register-labels';
import {
  RegisterCard,
  RegisterColumnHeading,
  RegisterNotice,
} from './register-layout';
import {
  RegisterSlotCell,
  type RegisterSlotHandlers,
} from './register-slot-cell';
import { type RegistrationGridRow } from './utils/registration-grid.util';

type WeekendCardProps = {
  rows: RegistrationGridRow[];
  dates: string[];
  limits: { weekendShiftsMin: number; weekendShiftsMax: number };
  lossNotice: string[];
  handlers: RegisterSlotHandlers;
};

// '· 4h a shift, 1 CS' only when every weekend slot is alike.
const readTitle = (rows: RegistrationGridRow[]): string => {
  const hours = new Set(
    rows.flatMap((row) => row.cells.map((cell) => cell.hours)),
  );
  const headcounts = new Set(rows.map((row) => row.template.headcount));

  if (rows.length === 0 || hours.size !== 1 || headcounts.size !== 1) {
    return t('Weekend');
  }

  const [hoursPerShift] = [...hours];
  const [headcount] = [...headcounts];

  return t('Weekend · {hours}h a shift, {count} CS', {
    hours: hoursPerShift,
    count: headcount,
  });
};

export const WeekendCard = ({
  rows,
  dates,
  limits,
  lossNotice,
  handlers,
}: WeekendCardProps) => (
  <RegisterCard
    title={readTitle(rows)}
    aside={
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {t(
          'Pick {minimum} – {maximum} shifts. A red border marks an open shift.',
          {
            minimum: limits.weekendShiftsMin,
            maximum: limits.weekendShiftsMax,
          },
        )}
      </span>
    }
  >
    {rows.length === 0 ? (
      <span
        key="empty"
        style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
      >
        {t('No weekend shifts are open for registration.')}
      </span>
    ) : (
      <div
        key="grid"
        style={{
          alignItems: 'stretch',
          display: 'grid',
          gap: 8,
          gridTemplateColumns: `150px repeat(${dates.length}, minmax(0, 1fr))`,
        }}
      >
        <RegisterColumnHeading text={t('Time slot')} />
        {dates.map((date) => (
          <RegisterColumnHeading key={date} text={readDayHeading(date)} />
        ))}
        {rows.map((row) => (
          <Fragment key={row.template.id}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                padding: '0 2px',
              }}
            >
              <span style={{ fontWeight: 600 }}>{row.template.name}</span>
              <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
                {`${row.template.startTime} – ${row.template.endTime}`}
              </span>
            </div>
            {row.cells.map((cell) => (
              <RegisterSlotCell
                key={`${cell.key}-${cell.status}`}
                cell={cell}
                hoursLabel={String(cell.hours)}
                isVariableLength={false}
                handlers={handlers}
              />
            ))}
          </Fragment>
        ))}
      </div>
    )}
    {lossNotice.length === 0 ? null : (
      <RegisterNotice key="loss" lines={lossNotice} tone="red" />
    )}
  </RegisterCard>
);
