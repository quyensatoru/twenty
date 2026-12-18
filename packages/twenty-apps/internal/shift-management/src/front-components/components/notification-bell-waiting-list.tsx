import { t } from 'twenty-sdk/front-component';

import { type CrispWaitingCustomer } from '../../types/crisp-overview';
import {
  readWaitMemberNames,
  readWaitShiftLabel,
} from '../screens/crisp/crisp-sections';
import { readStoreLabel } from '../screens/my-shift/utils/my-shift-view.util';
import { readAppLabel } from '../utils/app-label.util';
import { SHIFT_TOKENS } from './shift-tokens';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

const readWaitedLabel = (minutes: number): string => {
  if (minutes < MINUTES_PER_HOUR) {
    return t('Waiting {minutes} min', { minutes });
  }

  if (minutes < MINUTES_PER_DAY) {
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    const restMinutes = minutes % MINUTES_PER_HOUR;

    return restMinutes === 0
      ? t('Waiting {hours}h', { hours })
      : t('Waiting {hours}h {minutes}m', { hours, minutes: restMinutes });
  }

  const days = Math.floor(minutes / MINUTES_PER_DAY);
  const restHours = Math.floor((minutes % MINUTES_PER_DAY) / MINUTES_PER_HOUR);

  return restHours === 0
    ? t('Waiting {days}d', { days })
    : t('Waiting {days}d {hours}h', { days, hours: restHours });
};

type NotificationBellWaitingListProps = {
  waiting: CrispWaitingCustomer[];
  slowReplyMinutes: number;
  verySlowReplyMinutes: number;
};

export const NotificationBellWaitingList = ({
  waiting,
  slowReplyMinutes,
  verySlowReplyMinutes,
}: NotificationBellWaitingListProps) => (
  <div style={{ borderBottom: `1px solid ${SHIFT_TOKENS.border}` }}>
    <div
      style={{
        color: SHIFT_TOKENS.redText,
        fontSize: 11,
        fontWeight: 600,
        padding: '8px 12px 4px',
        textTransform: 'uppercase',
      }}
    >
      {t('Customers waiting now ({count})', { count: waiting.length })}
    </div>
    {waiting.map((customer) => {
      const color =
        customer.waitedMinutes >= verySlowReplyMinutes
          ? SHIFT_TOKENS.red
          : customer.waitedMinutes >= slowReplyMinutes
            ? SHIFT_TOKENS.orange
            : SHIFT_TOKENS.green;

      return (
        <div
          key={customer.id}
          style={{
            borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            padding: '8px 12px',
          }}
        >
          <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
            <span
              style={{
                background: color,
                borderRadius: '50%',
                flexShrink: 0,
                height: 8,
                width: 8,
              }}
            />
            <span style={{ color, fontWeight: 600 }}>
              {readWaitedLabel(customer.waitedMinutes)}
            </span>
            <span
              style={{
                color: SHIFT_TOKENS.textPrimary,
                flex: 1,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {readStoreLabel(customer.shopDomain, customer.appName)}
            </span>
            {customer.crispUrl === null ? null : (
              <a
                key="open"
                href={customer.crispUrl}
                target="_blank"
                rel="noreferrer"
                style={{
                  color: SHIFT_TOKENS.accent,
                  flexShrink: 0,
                  fontSize: 12,
                  textDecoration: 'none',
                }}
              >
                {t('Open conversation')}
              </a>
            )}
          </div>
          <span
            style={{
              color: SHIFT_TOKENS.textSecondary,
              fontSize: 12,
              overflowWrap: 'anywhere',
              paddingLeft: 16,
            }}
          >
            {[
              readAppLabel(customer.appName),
              readWaitShiftLabel(customer),
              readWaitMemberNames(customer),
            ].join(' · ')}
          </span>
        </div>
      );
    })}
  </div>
);
