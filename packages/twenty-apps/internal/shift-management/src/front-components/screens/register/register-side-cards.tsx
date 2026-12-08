import { t } from 'twenty-sdk/front-component';

import { type RegistrationOverviewRow } from '../../../types/registration-overview';
import { ShiftTag } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readCarriedSourceLabel, readDayHeading } from './register-labels';
import { RegisterCard, RegisterLinkButton } from './register-layout';

type RegisterTeamCardProps = {
  weekNumber: number;
  openWeekendSeats: number;
  onOpenTeamSchedule: () => void;
};

export const RegisterTeamCard = ({
  weekNumber,
  openWeekendSeats,
  onOpenTeamSchedule,
}: RegisterTeamCardProps) => (
  <section
    style={{
      background: SHIFT_TOKENS.background,
      border: `1px solid ${SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radius,
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      padding: '14px 16px',
    }}
  >
    <span style={{ fontSize: 14, fontWeight: 600 }}>
      {t('Team, week {weekNumber}', { weekNumber })}
    </span>
    <div
      style={{
        color: SHIFT_TOKENS.textSecondary,
        display: 'flex',
        justifyContent: 'space-between',
      }}
    >
      <span>{t('Open weekend shifts')}</span>
      <span
        style={{
          color:
            openWeekendSeats > 0
              ? SHIFT_TOKENS.redText
              : SHIFT_TOKENS.textPrimary,
          fontWeight: 500,
        }}
      >
        {openWeekendSeats}
      </span>
    </div>
    <RegisterLinkButton
      label={t('See the team schedule')}
      onClick={onOpenTeamSchedule}
    />
  </section>
);

type CarriedShiftsCardProps = { rows: RegistrationOverviewRow[] };

// Takeover pieces, OT and assigned rows count toward the week but are not
// registered here, so they are only listed.
export const CarriedShiftsCard = ({ rows }: CarriedShiftsCardProps) => (
  <RegisterCard
    title={t('Other shifts this week')}
    aside={
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {t('Counted in your hours (OT is not). To change one, send a request.')}
      </span>
    }
  >
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rows.map((row) => (
        <div
          key={row.id}
          style={{ alignItems: 'center', display: 'flex', gap: 8 }}
        >
          <span style={{ fontWeight: 500, minWidth: 72 }}>
            {readDayHeading(row.date)}
          </span>
          <span>{row.templateName ?? row.templateCode ?? ''}</span>
          <span style={{ color: SHIFT_TOKENS.textSecondary }}>
            {`${row.startTime ?? '?'} – ${row.endTime ?? '?'}`}
          </span>
          <ShiftTag label={readCarriedSourceLabel(row.source)} tone="gray" />
        </div>
      ))}
    </div>
  </RegisterCard>
);
