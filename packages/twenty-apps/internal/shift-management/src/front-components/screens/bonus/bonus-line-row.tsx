import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type BonusLine } from '../../../types/bonus-sheet';
import { ShiftExternalLink } from '../../components/shift-external-link';
import { ShiftTag } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  readDisputeTag,
  readLineDetail,
  readLineKindLabel,
  readUnpaidTag,
} from './bonus-labels';
import { BonusAmount, BonusRow } from './bonus-layout';
import { formatSignedMoney } from './utils/bonus-view.util';

type BonusLineRowProps = {
  line: BonusLine;
  memberName?: string | null;
  actions?: ReactNode;
};

export const BonusLineRow = ({
  line,
  memberName,
  actions,
}: BonusLineRowProps) => {
  const tags = [readUnpaidTag(line), readDisputeTag(line)].filter(
    (tag) => tag !== null,
  );
  const remarks = [
    line.note,
    line.dispute === null || line.dispute.reason === null
      ? null
      : t('Dispute: {reason}', { reason: line.dispute.reason }),
    line.dispute === null || line.dispute.reply === null
      ? null
      : t('Manager: {reply}', { reply: line.dispute.reply }),
  ].filter((remark) => remark !== null);

  return (
    <BonusRow>
      <div
        style={{
          display: 'flex',
          flex: '1 1 320px',
          flexDirection: 'column',
          gap: 4,
          minWidth: 0,
        }}
      >
        <div
          style={{
            alignItems: 'center',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <span style={{ fontWeight: 600 }}>
            {memberName === undefined
              ? readLineKindLabel(line.kind)
              : `${memberName ?? '—'} · ${readLineKindLabel(line.kind)}`}
          </span>
          {tags.map((tag) => (
            <ShiftTag key={tag.label} label={tag.label} tone={tag.tone} />
          ))}
        </div>
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {readLineDetail(line)}
        </span>
        {remarks.map((remark) => (
          <span key={remark} style={{ fontSize: 12, lineHeight: 1.5 }}>
            {remark}
          </span>
        ))}
      </div>
      {line.amount === line.baseAmount ? null : (
        <span
          key="base"
          style={{
            color: SHIFT_TOKENS.textTertiary,
            textDecoration:
              line.unpaidReason === 'PENDING' ? undefined : 'line-through',
          }}
        >
          {formatSignedMoney(line.baseAmount)}
        </span>
      )}
      {line.unpaidReason === 'PENDING' ? null : (
        <BonusAmount key="amount" amount={line.amount} />
      )}
      {line.url === null ? null : (
        <ShiftExternalLink
          key="link"
          href={line.url}
          label={line.itemId === null ? t('Open review') : t('Open chat')}
        />
      )}
      {actions}
    </BonusRow>
  );
};
