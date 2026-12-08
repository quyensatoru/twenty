import { t } from 'twenty-sdk/front-component';

import { type CrispWaitView } from '../../../types/crisp-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftButton } from '../../components/shift-button';
import { ShiftExternalLink } from '../../components/shift-external-link';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readAppLabel } from '../../utils/app-label.util';
import {
  MY_SHIFT_MONO_STYLE,
  MyShiftChip,
  MyShiftSideCard,
} from '../my-shift/my-shift-layout';
import { readStoreLabel } from '../my-shift/utils/my-shift-view.util';
import { formatIctTime } from '../schedule/utils/schedule-view.util';
import { readWaitMemberNames, readWaitShiftLabel } from './crisp-sections';

const readEndText = (wait: CrispWaitView): string => {
  const endedAt = formatIctTime(wait.endedAt);

  if (endedAt === null) {
    return t('not answered yet');
  }

  return wait.endedBy === 'CLOSED'
    ? t('closed {time}', { time: endedAt })
    : t('CS replied {time}', { time: endedAt });
};

type CrispWaitItemProps = {
  wait: CrispWaitView;
  tone: 'red' | 'orange' | 'gray';
  canIgnore: boolean;
  isBusy: boolean;
  onIgnore: (waitId: string) => void;
};

const CrispWaitItem = ({
  wait,
  tone,
  canIgnore,
  isBusy,
  onIgnore,
}: CrispWaitItemProps) => {
  const [firstMember] = wait.members;

  return (
    <div
      style={{
        borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        paddingBottom: 12,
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
        {firstMember === undefined ? null : (
          <ShiftAvatar
            key="avatar"
            name={firstMember.name ?? '?'}
            seed={firstMember.memberId}
          />
        )}
        <span style={{ fontWeight: 600 }}>{readWaitMemberNames(wait)}</span>
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {readWaitShiftLabel(wait)}
        </span>
        <div style={{ marginLeft: 'auto' }}>
          <MyShiftChip
            tone={tone}
            hasDot={false}
            label={t('waited {minutes} min', {
              minutes: wait.waitMinutes ?? '?',
            })}
          />
        </div>
      </div>
      <div style={{ fontSize: 12 }}>
        <b style={{ fontWeight: 600 }}>
          {readStoreLabel(wait.shopDomain, wait.appName)}
        </b>
        {` · ${readAppLabel(wait.appName)} · ${t('customer wrote')} `}
        <span style={MY_SHIFT_MONO_STYLE}>
          {formatIctTime(wait.customerMessageAt) ?? '—'}
        </span>
        {` · ${readEndText(wait)}`}
      </div>
      {wait.crispUrl === null && !canIgnore ? null : (
        <div key="actions" style={{ display: 'flex', gap: 6 }}>
          {wait.crispUrl === null ? null : (
            <ShiftExternalLink
              key="open"
              href={wait.crispUrl}
              label={t('Open conversation')}
            />
          )}
          {canIgnore ? (
            <ShiftButton
              key="ignore"
              isDisabled={isBusy}
              onClick={() => onIgnore(wait.id)}
            >
              {t('Ignore this once')}
            </ShiftButton>
          ) : null}
        </div>
      )}
    </div>
  );
};

const CountBadge = ({ count }: { count: number }) => (
  <span
    style={{
      alignItems: 'center',
      background: SHIFT_TOKENS.redSoft,
      borderRadius: 9,
      boxSizing: 'border-box',
      color: SHIFT_TOKENS.redText,
      display: 'inline-flex',
      fontSize: 11,
      fontWeight: 600,
      height: 18,
      justifyContent: 'center',
      minWidth: 18,
      padding: '0 5px',
    }}
  >
    {count}
  </span>
);

const LinkButton = ({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      background: 'transparent',
      border: 'none',
      color: SHIFT_TOKENS.accent,
      cursor: 'pointer',
      fontFamily: SHIFT_TOKENS.fontFamily,
      fontSize: 12,
      fontWeight: 500,
      padding: 0,
      textAlign: 'left',
    }}
  >
    {label}
  </button>
);

type CrispWaitListsProps = {
  verySlowWaits: CrispWaitView[];
  slowWaits: CrispWaitView[];
  outsideShiftWaits: CrispWaitView[];
  slowReplyMinutes: number;
  verySlowReplyMinutes: number;
  canIgnore: boolean;
  isBusy: boolean;
  isSlowListOpen: boolean;
  isOutsideListOpen: boolean;
  onToggleSlowList: () => void;
  onToggleOutsideList: () => void;
  onIgnore: (waitId: string) => void;
};

export const CrispWaitLists = ({
  verySlowWaits,
  slowWaits,
  outsideShiftWaits,
  slowReplyMinutes,
  verySlowReplyMinutes,
  canIgnore,
  isBusy,
  isSlowListOpen,
  isOutsideListOpen,
  onToggleSlowList,
  onToggleOutsideList,
  onIgnore,
}: CrispWaitListsProps) => (
  <>
    <MyShiftSideCard
      title={t('Very slow replies this week')}
      aside={<CountBadge count={verySlowWaits.length} />}
    >
      {verySlowWaits.length === 0 ? (
        <span key="none" style={{ color: SHIFT_TOKENS.textSecondary }}>
          {t('No wait over {minutes} min.', { minutes: verySlowReplyMinutes })}
        </span>
      ) : (
        verySlowWaits.map((wait) => (
          <CrispWaitItem
            key={wait.id}
            wait={wait}
            tone="red"
            canIgnore={canIgnore}
            isBusy={isBusy}
            onIgnore={onIgnore}
          />
        ))
      )}
      {slowWaits.length === 0 ? null : (
        <LinkButton
          key="slow-toggle"
          label={
            isSlowListOpen
              ? t('Hide the slow replies')
              : t('See {count} slow replies ({from} – {to} min)', {
                  count: slowWaits.length,
                  from: slowReplyMinutes,
                  to: verySlowReplyMinutes,
                })
          }
          onClick={onToggleSlowList}
        />
      )}
      {isSlowListOpen
        ? slowWaits.map((wait) => (
            <CrispWaitItem
              key={`slow-${wait.id}`}
              wait={wait}
              tone="orange"
              canIgnore={canIgnore}
              isBusy={isBusy}
              onIgnore={onIgnore}
            />
          ))
        : null}
    </MyShiftSideCard>
    <MyShiftSideCard
      title={t('Outside shifts')}
      aside={
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {outsideShiftWaits.length}
        </span>
      }
    >
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {t(
          'Messages that came in when nobody was on shift. They count for nobody.',
        )}
      </span>
      {outsideShiftWaits.length === 0 ? null : (
        <LinkButton
          key="outside-toggle"
          label={
            isOutsideListOpen
              ? t('Hide the list')
              : t('See the list ({count})', {
                  count: outsideShiftWaits.length,
                })
          }
          onClick={onToggleOutsideList}
        />
      )}
      {isOutsideListOpen
        ? outsideShiftWaits.map((wait) => (
            <CrispWaitItem
              key={`outside-${wait.id}`}
              wait={wait}
              tone="gray"
              canIgnore={false}
              isBusy={isBusy}
              onIgnore={onIgnore}
            />
          ))
        : null}
    </MyShiftSideCard>
  </>
);
