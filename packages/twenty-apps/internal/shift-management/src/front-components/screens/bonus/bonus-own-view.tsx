import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type BonusScreenOverview } from '../../../types/bonus-screen-overview';
import { type BonusLine } from '../../../types/bonus-sheet';
import { ShiftButton } from '../../components/shift-button';
import { ShiftStatCard } from '../../components/shift-stat-card';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { MY_SHIFT_CARD_STYLE } from '../my-shift/my-shift-layout';
import { type BonusLineAction } from './bonus-item-step';
import { readMemberNotes } from './bonus-labels';
import { BonusEmpty, BonusSection, readAmountColor } from './bonus-layout';
import { BonusLineRow } from './bonus-line-row';
import {
  formatFhrtSeconds,
  formatMoney,
  sortLines,
} from './utils/bonus-view.util';

export const BonusOwnView = ({
  overview,
  isBusy,
  onLineAction,
}: {
  overview: BonusScreenOverview;
  isBusy: boolean;
  onLineAction: (action: BonusLineAction, line: BonusLine) => void;
}) => {
  const member = overview.members[0];
  const isOpen = overview.closedAt === null;
  const bonuses = sortLines(
    overview.lines.filter((line) => line.baseAmount >= 0),
  );
  const deductions = sortLines(
    overview.lines.filter((line) => line.baseAmount < 0),
  );
  const notes = member === undefined ? [] : readMemberNotes(member);

  const renderBonusActions = (line: BonusLine): ReactNode => {
    if (!isOpen) {
      return null;
    }

    switch (line.itemStatus) {
      case 'PENDING':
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
              onClick={() => onLineAction('CANCEL', line)}
            >
              {t('Withdraw')}
            </ShiftButton>
          </>
        );
      case 'REJECTED':
        return (
          <ShiftButton
            isDisabled={isBusy}
            onClick={() => onLineAction('EDIT', line)}
          >
            {t('Correct & send again')}
          </ShiftButton>
        );
      default:
        return null;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        style={{
          display: 'grid',
          gap: 12,
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        }}
      >
        <ShiftStatCard
          label={t('Total bonus')}
          value={formatMoney(member?.totalBonus ?? 0)}
        />
        <ShiftStatCard
          label={t('Total deduction')}
          value={formatMoney(member?.totalDeduction ?? 0)}
          valueColor={
            (member?.totalDeduction ?? 0) < 0
              ? SHIFT_TOKENS.redText
              : SHIFT_TOKENS.textPrimary
          }
        />
        <ShiftStatCard
          label={isOpen ? t('Net, provisional') : t('Net')}
          value={formatMoney(member?.net ?? 0)}
          valueColor={readAmountColor(member?.net ?? 0)}
        />
        <ShiftStatCard
          label={t('Monthly FHRT')}
          value={formatFhrtSeconds(member?.averageSeconds ?? null) || '—'}
        />
      </div>
      {notes.length === 0 ? null : (
        <section
          key="notes"
          style={{
            ...MY_SHIFT_CARD_STYLE,
            background: SHIFT_TOKENS.backgroundOrange,
            gap: 4,
            padding: '12px 16px',
          }}
        >
          {notes.map((note) => (
            <span key={note}>{note}</span>
          ))}
        </section>
      )}
      <BonusSection
        title={t('Bonuses ({count})', { count: bonuses.length })}
        hint={t(
          'Reviews appear by themselves. Submit upsells, testimonials and handled bad reviews.',
        )}
      >
        {bonuses.length === 0 ? (
          <BonusEmpty key="empty" message={t('No bonus this month yet.')} />
        ) : null}
        {bonuses.map((line) => (
          <BonusLineRow
            key={line.key}
            line={line}
            actions={renderBonusActions(line)}
          />
        ))}
      </BonusSection>
      <BonusSection
        title={t('Deductions ({count})', { count: deductions.length })}
        hint={
          isOpen
            ? t('Not right? Dispute it before the month is closed.')
            : t('The month is closed, deductions can no longer be disputed.')
        }
      >
        {deductions.length === 0 ? (
          <BonusEmpty key="empty" message={t('No deduction this month.')} />
        ) : null}
        {deductions.map((line) => (
          <BonusLineRow
            key={line.key}
            line={line}
            actions={
              isOpen && line.dispute === null && line.amount < 0 ? (
                <ShiftButton
                  isDisabled={isBusy}
                  onClick={() => onLineAction('DISPUTE', line)}
                >
                  {t('Dispute')}
                </ShiftButton>
              ) : null
            }
          />
        ))}
      </BonusSection>
    </div>
  );
};
