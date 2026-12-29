import { t } from 'twenty-sdk/front-component';

import { type BonusScreenOverview } from '../../../types/bonus-screen-overview';
import { type BonusLine } from '../../../types/bonus-sheet';
import { ShiftButton } from '../../components/shift-button';
import { type BonusLineAction } from './bonus-item-step';
import { BonusEmpty, BonusSection } from './bonus-layout';
import { BonusLineRow } from './bonus-line-row';
import { sortLines } from './utils/bonus-view.util';

export const BonusDisputeStep = ({
  overview,
  canEdit,
  isBusy,
  onLineAction,
}: {
  overview: BonusScreenOverview;
  canEdit: boolean;
  isBusy: boolean;
  onLineAction: (action: BonusLineAction, line: BonusLine) => void;
}) => {
  const nameById = new Map(
    overview.people.map((person) => [person.memberId, person.memberName]),
  );
  const disputed = sortLines(
    overview.lines.filter((line) => line.dispute !== null),
  );
  const pending = disputed.filter((line) => line.dispute?.status === 'PENDING');
  const answered = disputed.filter(
    (line) => line.dispute?.status !== 'PENDING',
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <BonusSection
        title={t('Waiting for your answer ({count})', {
          count: pending.length,
        })}
        hint={t('A CS disputes a deduction from their own Payout tab.')}
      >
        {pending.length === 0 ? (
          <BonusEmpty key="empty" message={t('No open dispute.')} />
        ) : null}
        {pending.map((line) => (
          <BonusLineRow
            key={line.key}
            line={line}
            memberName={nameById.get(line.memberId) ?? null}
            actions={
              canEdit ? (
                <>
                  <ShiftButton
                    isDisabled={isBusy}
                    onClick={() => onLineAction('KEEP', line)}
                  >
                    {t('Keep deduction')}
                  </ShiftButton>
                  <ShiftButton
                    variant="primary"
                    isDisabled={isBusy}
                    onClick={() => onLineAction('WAIVE', line)}
                  >
                    {t('Drop deduction')}
                  </ShiftButton>
                </>
              ) : null
            }
          />
        ))}
      </BonusSection>
      {answered.length === 0 ? null : (
        <BonusSection
          key="answered"
          title={t('Answered ({count})', { count: answered.length })}
        >
          {answered.map((line) => (
            <BonusLineRow
              key={line.key}
              line={line}
              memberName={nameById.get(line.memberId) ?? null}
              actions={
                !canEdit ? null : line.dispute?.status === 'ACCEPTED' ? (
                  <ShiftButton
                    key="keep"
                    isDisabled={isBusy}
                    onClick={() => onLineAction('KEEP', line)}
                  >
                    {t('Deduct again')}
                  </ShiftButton>
                ) : (
                  <ShiftButton
                    key="waive"
                    isDisabled={isBusy}
                    onClick={() => onLineAction('WAIVE', line)}
                  >
                    {t('Drop deduction')}
                  </ShiftButton>
                )
              }
            />
          ))}
        </BonusSection>
      )}
    </div>
  );
};
