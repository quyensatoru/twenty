import { t } from 'twenty-sdk/front-component';

import {
  type BonusLine,
  type BonusMemberSheet,
} from '../../../types/bonus-sheet';
import { ShiftButton } from '../../components/shift-button';
import { ShiftModal } from '../../components/shift-modal';
import { readMemberNotes } from './bonus-labels';
import { BonusEmpty } from './bonus-layout';
import { BonusLineRow } from './bonus-line-row';
import { formatMoney, sortLines } from './utils/bonus-view.util';

export const BonusMemberModal = ({
  member,
  lines,
  onClose,
}: {
  member: BonusMemberSheet;
  lines: BonusLine[];
  onClose: () => void;
}) => (
  <ShiftModal
    title={member.memberName ?? '—'}
    subtitle={[
      t('Bonus {amount}', { amount: formatMoney(member.totalBonus) }),
      t('Deduction {amount}', { amount: formatMoney(member.totalDeduction) }),
      t('Net {amount}', { amount: formatMoney(member.net) }),
      ...readMemberNotes(member),
    ].join(' · ')}
    width={760}
    onClose={onClose}
    footer={<ShiftButton onClick={onClose}>{t('Close')}</ShiftButton>}
  >
    {lines.length === 0 ? (
      <BonusEmpty key="empty" message={t('Nothing yet.')} />
    ) : null}
    <div>
      {sortLines(lines).map((line) => (
        <BonusLineRow key={line.key} line={line} />
      ))}
    </div>
  </ShiftModal>
);
