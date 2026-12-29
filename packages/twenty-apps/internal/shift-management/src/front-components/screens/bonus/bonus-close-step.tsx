import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconDownload, IconLock, IconLockOpen } from 'twenty-ui/icon';

import { type BonusScreenOverview } from '../../../types/bonus-screen-overview';
import {
  type BonusColumn,
  type BonusMemberSheet,
} from '../../../types/bonus-sheet';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftButton } from '../../components/shift-button';
import { ShiftTag } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { MY_SHIFT_CARD_STYLE } from '../my-shift/my-shift-layout';
import { readMemberNotes } from './bonus-labels';
import {
  BODY_CELL_STYLE,
  BonusSection,
  HEADER_CELL_STYLE,
  readAmountColor,
} from './bonus-layout';
import { BonusReconcileTable } from './bonus-reconcile-table';
import {
  type BonusStepKey,
  countRemaining,
  formatFhrtSeconds,
  formatMoney,
  isReviewUnsettled,
  sumMembers,
} from './utils/bonus-view.util';

type AmountColumn = {
  key: string;
  label: string;
  isTotal: boolean;
  read: (member: BonusMemberSheet) => number;
};

const readColumns = (): AmountColumn[] => {
  const column = (key: BonusColumn, label: string): AmountColumn => ({
    key,
    label,
    isTotal: false,
    read: (member) => member.columns[key],
  });

  return [
    column('REVIEW', t('5★ review')),
    column('FHRT', t('Top FHRT')),
    column('UPSELL', t('Upsell')),
    column('TESTIMONIAL', t('Testimonial')),
    column('BAD_REVIEW_HANDLING', t('Bad review handling')),
    {
      key: 'BONUS',
      label: t('Total bonus'),
      isTotal: true,
      read: (member) => member.totalBonus,
    },
    column('BAD_REVIEW', t('Bad review')),
    column('VIOLATION', t('Process violation')),
    {
      key: 'DEDUCTION',
      label: t('Total deduction'),
      isTotal: true,
      read: (member) => member.totalDeduction,
    },
    {
      key: 'NET',
      label: t('Net'),
      isTotal: true,
      read: (member) => member.net,
    },
  ];
};

const AmountCell = ({
  amount,
  isTotal,
}: {
  amount: number;
  isTotal: boolean;
}) => (
  <td
    style={{
      ...BODY_CELL_STYLE,
      color:
        amount > 0 && !isTotal
          ? SHIFT_TOKENS.textPrimary
          : readAmountColor(amount),
      fontWeight: isTotal ? 600 : 400,
    }}
  >
    {amount === 0 ? '—' : formatMoney(amount)}
  </td>
);

const PayoutTable = ({
  members,
  onOpenMember,
}: {
  members: BonusMemberSheet[];
  onOpenMember: (memberId: string) => void;
}) => {
  const columns = readColumns();

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>CS</th>
            {columns.map((column) => (
              <th key={column.key} style={HEADER_CELL_STYLE}>
                {column.label}
              </th>
            ))}
            <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>
              {t('Notes')}
            </th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => {
            const name = member.memberName ?? '—';

            return (
              <tr key={member.memberId}>
                <td style={{ ...BODY_CELL_STYLE, textAlign: 'left' }}>
                  <button
                    type="button"
                    title={t('See every line of {name}', { name })}
                    onClick={() => onOpenMember(member.memberId)}
                    style={{
                      alignItems: 'center',
                      background: 'transparent',
                      border: 'none',
                      color: SHIFT_TOKENS.accent,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      fontFamily: SHIFT_TOKENS.fontFamily,
                      fontSize: 13,
                      fontWeight: 600,
                      gap: 8,
                      padding: 0,
                    }}
                  >
                    <ShiftAvatar name={name} seed={member.memberId} />
                    {name}
                    {member.isBc ? (
                      <ShiftTag key="bc" label="BC" tone="blue" />
                    ) : null}
                  </button>
                </td>
                {columns.map((column) => (
                  <AmountCell
                    key={column.key}
                    amount={column.read(member)}
                    isTotal={column.isTotal}
                  />
                ))}
                <td
                  style={{
                    ...BODY_CELL_STYLE,
                    color: SHIFT_TOKENS.textSecondary,
                    fontSize: 12,
                    minWidth: 140,
                    textAlign: 'left',
                    whiteSpace: 'normal',
                  }}
                >
                  {[
                    ...(member.averageSeconds === null
                      ? []
                      : [`FHRT ${formatFhrtSeconds(member.averageSeconds)}`]),
                    ...readMemberNotes(member),
                  ].join(' · ')}
                </td>
              </tr>
            );
          })}
          <tr key="total">
            <td
              style={{ ...BODY_CELL_STYLE, fontWeight: 600, textAlign: 'left' }}
            >
              {t('Total')}
            </td>
            {columns.map((column) => (
              <AmountCell
                key={column.key}
                amount={sumMembers(members, column.read)}
                isTotal
              />
            ))}
            <td style={BODY_CELL_STYLE} />
          </tr>
        </tbody>
      </table>
    </div>
  );
};

export const BonusCloseStep = ({
  overview,
  isBusy,
  download,
  onGoTo,
  onClose,
  onReopen,
  onExport,
  onOpenMember,
}: {
  overview: BonusScreenOverview;
  isBusy: boolean;
  download: ReactNode;
  onGoTo: (step: BonusStepKey) => void;
  onClose: () => void;
  onReopen: () => void;
  onExport: () => void;
  onOpenMember: (memberId: string) => void;
}) => {
  const { todo } = overview;
  const isClosed = overview.closedAt !== null;
  const remaining = countRemaining(overview);
  const blockers: { key: string; step: BonusStepKey | null; label: string }[] =
    [
      ...(overview.hasMonthEnded
        ? []
        : [
            {
              key: 'month',
              step: null,
              label: t('The month has not ended yet'),
            },
          ]),
      ...(remaining.REVIEWS === 0
        ? []
        : [
            {
              key: 'reviews',
              step: 'REVIEWS' as const,
              label: t('{count} reviews without a CS or an app', {
                count: remaining.REVIEWS,
              }),
            },
          ]),
      ...(todo === null || todo.pendingItemCount === 0
        ? []
        : [
            {
              key: 'items',
              step: 'ITEMS' as const,
              label: t('{count} items waiting for approval', {
                count: todo.pendingItemCount,
              }),
            },
          ]),
      ...(todo === null || todo.absentShifts.length === 0
        ? []
        : [
            {
              key: 'absent',
              step: 'ITEMS' as const,
              label: t('{count} absent shifts to settle', {
                count: todo.absentShifts.length,
              }),
            },
          ]),
      ...(todo === null || todo.missingFhrtMemberIds.length === 0
        ? []
        : [
            {
              key: 'fhrt',
              step: 'ITEMS' as const,
              label: t('{count} CS without FHRT', {
                count: todo.missingFhrtMemberIds.length,
              }),
            },
          ]),
      ...(remaining.DISPUTES === 0
        ? []
        : [
            {
              key: 'disputes',
              step: 'DISPUTES' as const,
              label: t('{count} disputes to answer', {
                count: remaining.DISPUTES,
              }),
            },
          ]),
    ];
  const lateReviewCount =
    isClosed && !overview.isImported
      ? overview.reviews.filter(isReviewUnsettled).length
      : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {!isClosed && blockers.length > 0 ? (
        <section
          key="blockers"
          style={{
            ...MY_SHIFT_CARD_STYLE,
            background: SHIFT_TOKENS.backgroundOrange,
            gap: 8,
            padding: '14px 16px',
          }}
        >
          <span style={{ fontWeight: 600 }}>
            {t('Before you can close the month')}
          </span>
          {blockers.map(({ key, step, label }) => (
            <div
              key={key}
              style={{ alignItems: 'center', display: 'flex', gap: 10 }}
            >
              <span>{`• ${label}`}</span>
              {step === null ? null : (
                <ShiftButton key="go" onClick={() => onGoTo(step)}>
                  {t('Go there')}
                </ShiftButton>
              )}
            </div>
          ))}
        </section>
      ) : null}
      {lateReviewCount === 0 ? null : (
        <section
          key="late"
          style={{
            ...MY_SHIFT_CARD_STYLE,
            background: SHIFT_TOKENS.backgroundOrange,
            padding: '14px 16px',
          }}
        >
          {t(
            '{count} reviews of this month arrived after it was closed. Reopen the month to count them.',
            { count: lateReviewCount },
          )}
        </section>
      )}
      <BonusSection
        title={isClosed ? t('Payout (closed)') : t('Payout (provisional)')}
        hint={t('Click a name to see every line behind the figures.')}
        actions={
          <>
            {download}
            <ShiftButton
              isDisabled={isBusy || overview.members.length === 0}
              startIcon={<IconDownload size={14} />}
              onClick={onExport}
            >
              {t('Export CSV')}
            </ShiftButton>
            {overview.isImported ? null : isClosed ? (
              <ShiftButton
                key="reopen"
                isDisabled={isBusy}
                startIcon={<IconLockOpen size={14} />}
                onClick={onReopen}
              >
                {t('Reopen the month')}
              </ShiftButton>
            ) : (
              <ShiftButton
                key="close"
                variant="primary"
                isDisabled={isBusy || blockers.length > 0}
                startIcon={<IconLock size={14} />}
                onClick={onClose}
              >
                {t('Close the month')}
              </ShiftButton>
            )}
          </>
        }
      >
        <PayoutTable members={overview.members} onOpenMember={onOpenMember} />
      </BonusSection>
      <BonusSection
        title={t('Figures to check against')}
        hint={t('How many of each the amounts above come from.')}
      >
        <BonusReconcileTable overview={overview} />
      </BonusSection>
    </div>
  );
};
