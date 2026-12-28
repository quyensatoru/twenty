import { t } from 'twenty-sdk/front-component';
import { IconPlus } from 'twenty-ui/icon';

import { type BonusMemberInput } from '../../../types/bonus-rows';
import { type BonusScreenOverview } from '../../../types/bonus-screen-overview';
import {
  type BonusAbsentShift,
  type BonusLine,
} from '../../../types/bonus-sheet';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { ShiftButton } from '../../components/shift-button';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { BonusFhrtCard } from './bonus-fhrt-card';
import { BonusEmpty, BonusRow, BonusSection } from './bonus-layout';
import { BonusLineRow } from './bonus-line-row';
import { formatMoney, sortLines } from './utils/bonus-view.util';

export type BonusLineAction =
  | 'APPROVE'
  | 'REJECT'
  | 'EDIT'
  | 'CANCEL'
  | 'WAIVE'
  | 'KEEP'
  | 'DISPUTE';

const ATTENDANCE_KINDS: readonly string[] = ['LATE_CHECK_IN', 'NO_CHECK_OUT'];

export const BonusItemStep = ({
  overview,
  canEdit,
  isBusy,
  onSaveFhrt,
  onLineAction,
  onAdd,
  onLogAbsence,
  onWaiveAbsence,
}: {
  overview: BonusScreenOverview;
  canEdit: boolean;
  isBusy: boolean;
  onSaveFhrt: (
    memberInputs: Record<string, BonusMemberInput>,
    onSaved: () => void,
  ) => void;
  onLineAction: (action: BonusLineAction, line: BonusLine) => void;
  onAdd: (group: 'BONUS' | 'VIOLATION') => void;
  onLogAbsence: (shift: BonusAbsentShift) => void;
  onWaiveAbsence: (shift: BonusAbsentShift) => void;
}) => {
  const nameById = new Map(
    overview.people.map((person) => [person.memberId, person.memberName]),
  );
  const pending = overview.lines.filter(
    (line) => line.itemStatus === 'PENDING',
  );
  const absentShifts = canEdit ? (overview.todo?.absentShifts ?? []) : [];
  const settled = sortLines(
    overview.lines.filter(
      (line) =>
        (line.itemId !== null && line.itemStatus !== 'PENDING') ||
        ATTENDANCE_KINDS.includes(line.kind),
    ),
  );

  const renderActions = (line: BonusLine) => {
    if (!canEdit || line.itemStatus === 'CANCELLED') {
      return null;
    }

    if (line.itemStatus === 'PENDING') {
      return (
        <>
          <ShiftButton
            isDisabled={isBusy}
            onClick={() => onLineAction('EDIT', line)}
          >
            {t('Edit')}
          </ShiftButton>
          <ShiftButton
            isDisabled={isBusy}
            onClick={() => onLineAction('REJECT', line)}
          >
            {t('Reject')}
          </ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy}
            onClick={() => onLineAction('APPROVE', line)}
          >
            {t('Approve')}
          </ShiftButton>
        </>
      );
    }

    if (line.itemId !== null) {
      return (
        <>
          <ShiftButton
            isDisabled={isBusy}
            onClick={() => onLineAction('EDIT', line)}
          >
            {t('Edit')}
          </ShiftButton>
          {line.itemStatus === 'REJECTED' ? (
            <ShiftButton
              key="approve"
              isDisabled={isBusy}
              onClick={() => onLineAction('APPROVE', line)}
            >
              {t('Approve')}
            </ShiftButton>
          ) : (
            <ShiftButton
              key="cancel"
              isDisabled={isBusy}
              onClick={() => onLineAction('CANCEL', line)}
            >
              {t('Cancel item')}
            </ShiftButton>
          )}
        </>
      );
    }

    return line.unpaidReason === 'DISPUTE_ACCEPTED' ? null : (
      <ShiftButton
        isDisabled={isBusy}
        onClick={() => onLineAction('WAIVE', line)}
      >
        {t('Drop deduction')}
      </ShiftButton>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <BonusSection
        title={t('Submitted by CS ({count} waiting)', {
          count: pending.length,
        })}
        hint={t('Open the chat to check, then approve or reject.')}
        actions={
          canEdit ? (
            <ShiftButton
              key="add"
              startIcon={<IconPlus size={14} />}
              onClick={() => onAdd('BONUS')}
            >
              {t('Add a bonus item')}
            </ShiftButton>
          ) : null
        }
      >
        {pending.length === 0 ? (
          <BonusEmpty
            key="empty"
            message={t('Nothing waiting for approval.')}
          />
        ) : null}
        {pending.map((line) => (
          <BonusLineRow
            key={line.key}
            line={line}
            memberName={nameById.get(line.memberId) ?? null}
            actions={renderActions(line)}
          />
        ))}
      </BonusSection>
      {absentShifts.length === 0 ? null : (
        <BonusSection
          key="absent"
          title={t('Absent shifts to settle ({count})', {
            count: absentShifts.length,
          })}
          hint={t(
            'Absence without notice costs 100% of that shift. Skip it when the CS had told you.',
          )}
        >
          {absentShifts.map((shift) => (
            <BonusRow key={shift.shiftId}>
              <div
                style={{
                  display: 'flex',
                  flex: '1 1 320px',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span style={{ fontWeight: 600 }}>
                  {nameById.get(shift.memberId) ?? '—'}
                </span>
                <span
                  style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
                >
                  {`${formatDayMonth(shift.date)} · ${shift.label}`}
                </span>
              </div>
              <span style={{ color: SHIFT_TOKENS.textSecondary }}>
                {shift.suggestedAmount === null
                  ? t('Pay not set')
                  : t('Shift pay {amount}', {
                      amount: formatMoney(shift.suggestedAmount),
                    })}
              </span>
              <ShiftButton
                isDisabled={isBusy}
                onClick={() => onWaiveAbsence(shift)}
              >
                {t('Do not deduct')}
              </ShiftButton>
              <ShiftButton
                variant="primary"
                isDisabled={isBusy}
                onClick={() => onLogAbsence(shift)}
              >
                {t('Deduct')}
              </ShiftButton>
            </BonusRow>
          ))}
        </BonusSection>
      )}
      <BonusFhrtCard
        members={overview.members}
        canEdit={canEdit}
        isBusy={isBusy}
        onSave={onSaveFhrt}
      />
      <BonusSection
        title={t('Counted this month ({count})', { count: settled.length })}
        hint={t(
          'Late check-ins and missing check-outs come from Attendance by themselves.',
        )}
        actions={
          canEdit ? (
            <ShiftButton
              key="add"
              startIcon={<IconPlus size={14} />}
              onClick={() => onAdd('VIOLATION')}
            >
              {t('Log a deduction')}
            </ShiftButton>
          ) : null
        }
      >
        {settled.length === 0 ? (
          <BonusEmpty key="empty" message={t('Nothing yet.')} />
        ) : null}
        {settled.map((line) => (
          <BonusLineRow
            key={line.key}
            line={line}
            memberName={nameById.get(line.memberId) ?? null}
            actions={renderActions(line)}
          />
        ))}
      </BonusSection>
    </div>
  );
};
