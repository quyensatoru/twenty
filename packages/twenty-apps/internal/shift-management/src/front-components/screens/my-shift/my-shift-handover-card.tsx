import { t } from 'twenty-sdk/front-component';

import { type MyShiftHandover } from '../../../types/my-shift-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { MY_SHIFT_CARD_STYLE } from './my-shift-layout';
import { formatIctClock } from './utils/my-shift-view.util';

type MyShiftHandoverCardProps = { handover: MyShiftHandover };

export const MyShiftHandoverCard = ({ handover }: MyShiftHandoverCardProps) => {
  const name = handover.memberName ?? '?';

  return (
    <div
      style={{
        ...MY_SHIFT_CARD_STYLE,
        alignItems: 'flex-start',
        flexDirection: 'row',
        gap: 12,
        padding: '14px 16px',
      }}
    >
      <ShiftAvatar name={name} seed={handover.memberId ?? name} />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          minWidth: 0,
        }}
      >
        <span>
          <b style={{ fontWeight: 600 }}>
            {t('Handover from the {shiftName} shift', {
              shiftName: handover.templateName ?? '',
            })}
          </b>{' '}
          <span style={{ color: SHIFT_TOKENS.textSecondary }}>
            {t('· {name} · check-out {time}', {
              name,
              time: formatIctClock(handover.checkOutAt),
            })}
          </span>
        </span>
        <span
          style={{
            color: SHIFT_TOKENS.textPrimary,
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
          }}
        >
          {`"${handover.note}"`}
        </span>
      </div>
    </div>
  );
};
