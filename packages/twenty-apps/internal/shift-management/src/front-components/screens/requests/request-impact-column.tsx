import { t } from 'twenty-sdk/front-component';

import {
  type RequestImpact,
  type RequestImpactItem,
  type RequestView,
} from '../../../types/requests-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  MY_SHIFT_LABEL_STYLE,
  MyShiftSideCard,
} from '../my-shift/my-shift-layout';
import { formatCompactWindow } from '../my-shift/utils/my-shift-view.util';
import { readDayHeading } from '../register/register-labels';
import { formatHours } from '../register/utils/registration-status.util';
import { readRequestTypeLabel } from './requests-labels';

const ImpactItem = ({ item }: { item: RequestImpactItem }) => {
  const isOpen = item.memberId === null;

  return (
    <div
      style={{
        background: isOpen ? SHIFT_TOKENS.redSoft : SHIFT_TOKENS.background,
        border: `1px ${isOpen ? 'dashed' : 'solid'} ${
          isOpen
            ? SHIFT_TOKENS.red
            : item.isChanged
              ? SHIFT_TOKENS.accent
              : SHIFT_TOKENS.border
        }`,
        borderRadius: SHIFT_TOKENS.radiusSmall,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '6px 8px',
      }}
    >
      <span style={{ fontSize: 12, fontWeight: 600 }}>
        {`${item.templateName ?? ''} ${formatCompactWindow(item.startTime, item.endTime)}`}
      </span>
      {isOpen ? (
        <span key="open" style={{ color: SHIFT_TOKENS.redText, fontSize: 12 }}>
          {t('Empty — open for the team to take')}
        </span>
      ) : (
        <span
          key="member"
          style={{
            alignItems: 'center',
            display: 'flex',
            gap: 6,
            fontSize: 12,
          }}
        >
          <ShiftAvatar
            name={item.memberName ?? '?'}
            seed={item.memberId ?? item.key}
          />
          {item.memberName ?? '—'}
        </span>
      )}
    </div>
  );
};

const ImpactBox = ({
  title,
  items,
}: {
  title: string;
  items: RequestImpactItem[];
}) => (
  <div
    style={{
      display: 'flex',
      flex: '1 1 0',
      flexDirection: 'column',
      gap: 6,
      minWidth: 0,
    }}
  >
    <span style={MY_SHIFT_LABEL_STYLE}>{title}</span>
    {items.length === 0 ? (
      <span key="none" style={{ color: SHIFT_TOKENS.textTertiary }}>
        —
      </span>
    ) : (
      items.map((item) => <ImpactItem key={item.key} item={item} />)
    )}
  </div>
);

type RequestImpactColumnProps = {
  request: RequestView | null;
  impact: RequestImpact | null;
  takeoverMinHours: number;
};

export const RequestImpactColumn = ({
  request,
  impact,
  takeoverMinHours,
}: RequestImpactColumnProps) => (
  <>
    <MyShiftSideCard title={t('Effect on the schedule')}>
      {request === null ? (
        <span key="none" style={{ color: SHIFT_TOKENS.textSecondary }}>
          {t('Pick a request to see what approving it changes.')}
        </span>
      ) : (
        <div
          key={`impact-${request.id}`}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
            {t('Selected: {name} · {type} · {day}', {
              name: request.requesterName ?? '—',
              type: readRequestTypeLabel(request.requestType),
              day:
                request.shift === null
                  ? '—'
                  : readDayHeading(request.shift.date),
            })}
          </span>
          {impact === null ? (
            <span key="decided" style={{ color: SHIFT_TOKENS.textSecondary }}>
              {t('This request is already decided.')}
            </span>
          ) : impact.error !== null ? (
            <span
              key="error"
              style={{
                background: SHIFT_TOKENS.redSoft,
                borderRadius: SHIFT_TOKENS.radiusSmall,
                color: SHIFT_TOKENS.redText,
                padding: '6px 8px',
              }}
            >
              {t('Approving would fail: {reason}', {
                reason: t(impact.error.message, impact.error.values),
              })}
            </span>
          ) : (
            <div key="boxes" style={{ display: 'flex', gap: 10 }}>
              <ImpactBox title={t('Before')} items={impact.before} />
              <ImpactBox title={t('After approval')} items={impact.after} />
            </div>
          )}
          {impact === null
            ? null
            : impact.hours.map((hours) => {
                const isUnder =
                  hours.afterMinutes < impact.minWeeklyMinutes &&
                  hours.afterMinutes < hours.beforeMinutes;

                return (
                  <span
                    key={hours.memberId}
                    style={{
                      color: isUnder
                        ? SHIFT_TOKENS.orange
                        : SHIFT_TOKENS.textSecondary,
                      fontSize: 12,
                    }}
                  >
                    {isUnder
                      ? t(
                          '{name}: {before}h → {after}h this week (under {minimum}h)',
                          {
                            name: hours.memberName ?? '—',
                            before: formatHours(hours.beforeMinutes),
                            after: formatHours(hours.afterMinutes),
                            minimum: formatHours(impact.minWeeklyMinutes),
                          },
                        )
                      : t('{name}: {before}h → {after}h this week', {
                          name: hours.memberName ?? '—',
                          before: formatHours(hours.beforeMinutes),
                          after: formatHours(hours.afterMinutes),
                        })}
                  </span>
                );
              })}
        </div>
      )}
    </MyShiftSideCard>
    <MyShiftSideCard title={t('How a leave works')}>
      <ol
        style={{
          color: SHIFT_TOKENS.textSecondary,
          display: 'flex',
          flexDirection: 'column',
          fontSize: 12,
          gap: 6,
          lineHeight: 1.5,
          margin: 0,
          paddingLeft: 18,
        }}
      >
        <li>
          {t(
            'A CS sends a leave request for one shift. The shift turns Needs cover and the whole team is told.',
          )}
        </li>
        <li>
          {t(
            'Another CS presses Take over and picks the hours they will work: from {hours}h to the whole shift, in one block. The claim waits for approval.',
            { hours: takeoverMinHours },
          )}
        </li>
        <li>
          {t(
            'A manager approves. The claimed hours move to the substitute, who is paid for the hours they work.',
          )}
        </li>
        <li>
          {t(
            'The rest of the shift still Needs cover; someone else can take it the same way.',
          )}
        </li>
        <li>
          {t(
            'Whatever nobody takes by the deadline before the start goes to the manager and becomes Empty.',
          )}
        </li>
      </ol>
    </MyShiftSideCard>
  </>
);
