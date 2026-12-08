import { t } from 'twenty-sdk/front-component';

import { type RegistrationOverviewTemplate } from '../../../types/registration-overview';
import { readDayHeading } from './register-labels';
import {
  REGISTER_MONO_STYLE,
  RegisterCard,
  RegisterColumnHeading,
  RegisterNotice,
} from './register-layout';
import {
  RegisterSlotCell,
  type RegisterSlotHandlers,
} from './register-slot-cell';
import { type RegistrationGridRow } from './utils/registration-grid.util';

type ExtraNightCardProps = {
  row: RegistrationGridRow;
  // Lines of the red notice shown when saved night hours are given back.
  lossNotice: string[];
  handlers: RegisterSlotHandlers;
};

const NIGHT_START_TIME = '00:00';

const readTitle = (template: RegistrationOverviewTemplate): string =>
  template.startTime === NIGHT_START_TIME
    ? t('Extra registration · Night {startTime} – {endTime}', {
        startTime: template.startTime,
        endTime: template.endTime,
      })
    : t('Extra registration · {name} {startTime} – {endTime}', {
        name: template.name,
        startTime: template.startTime,
        endTime: template.endTime,
      });

export const ExtraNightCard = ({
  row,
  lossNotice,
  handlers,
}: ExtraNightCardProps) => {
  const { template } = row;
  const minimumHours = template.minHours ?? 0;
  const maximumHours = template.maxHours ?? 0;

  return (
    <RegisterCard
      title={readTitle(template)}
      badges={<span style={REGISTER_MONO_STYLE}>{template.code}</span>}
      aside={
        <span style={{ fontSize: 12 }}>
          {t('Pick {minimum}h – {maximum}h a night.', {
            minimum: minimumHours,
            maximum: maximumHours,
          })}
        </span>
      }
    >
      <div
        style={{
          display: 'grid',
          gap: 8,
          gridTemplateColumns: `repeat(${row.cells.length}, minmax(0, 1fr))`,
        }}
      >
        {row.cells.map((cell) => (
          <div
            key={cell.date}
            style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
          >
            <RegisterColumnHeading text={readDayHeading(cell.date)} />
            <RegisterSlotCell
              key={`${cell.key}-${cell.status}`}
              cell={cell}
              hoursLabel={`${minimumHours} – ${maximumHours}`}
              isVariableLength
              handlers={handlers}
            />
          </div>
        ))}
      </div>
      {lossNotice.length === 0 ? null : (
        <RegisterNotice key="loss" lines={lossNotice} tone="red" />
      )}
    </RegisterCard>
  );
};
