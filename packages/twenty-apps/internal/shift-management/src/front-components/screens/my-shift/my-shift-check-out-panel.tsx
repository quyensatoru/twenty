import { t } from 'twenty-sdk/front-component';

import {
  type MyShiftConversation,
  type MyShiftNextTeam,
} from '../../../types/my-shift-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftCheckbox } from '../../components/shift-checkbox';
import { ShiftTextArea } from '../../components/shift-text-area';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { MY_SHIFT_LABEL_STYLE, MyShiftChip } from './my-shift-layout';
import { formatIctClock, readStoreLabel } from './utils/my-shift-view.util';

type MyShiftCheckOutPanelProps = {
  now: string;
  conversations: MyShiftConversation[];
  requireCrispNote: boolean;
  isNoted: boolean;
  handoverNote: string;
  // Bumped to clear the note: the field keeps typed text until it remounts.
  handoverFieldKey: number;
  nextTeam: MyShiftNextTeam | null;
  // False once the shift ended: the panel is all that is left to do.
  canGoBack: boolean;
  isBusy: boolean;
  onToggleNoted: () => void;
  onChangeHandover: (value: string) => void;
  onConfirm: () => void;
  onBack: () => void;
};

const readHandoverLabel = (nextTeam: MyShiftNextTeam | null): string => {
  if (nextTeam === null) {
    return t('Handover note for the next shift');
  }

  const shiftName = nextTeam.templateName ?? '';

  return nextTeam.memberNames.length === 0
    ? t('Handover note for the {shiftName} shift', { shiftName })
    : t('Handover note for the {shiftName} shift ({names})', {
        shiftName,
        names: nextTeam.memberNames.join(', '),
      });
};

export const MyShiftCheckOutPanel = ({
  now,
  conversations,
  requireCrispNote,
  isNoted,
  handoverNote,
  handoverFieldKey,
  nextTeam,
  canGoBack,
  isBusy,
  onToggleNoted,
  onChangeHandover,
  onConfirm,
  onBack,
}: MyShiftCheckOutPanelProps) => (
  <div
    key="check-out"
    style={{
      borderTop: `1px solid ${SHIFT_TOKENS.border}`,
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      paddingTop: 16,
    }}
  >
    <span style={{ fontSize: 15, fontWeight: 600 }}>
      {t('Before you check out · {time}', { time: formatIctClock(now) })}
    </span>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={MY_SHIFT_LABEL_STYLE}>
        {t('Your Chatwoot conversations still open in this shift ({count})', {
          count: conversations.length,
        })}
      </span>
      {conversations.length === 0 ? (
        <span key="none" style={{ color: SHIFT_TOKENS.textSecondary }}>
          {t('No conversation from this shift is still open.')}
        </span>
      ) : (
        conversations.map((conversation) => (
          <div
            key={conversation.waitId}
            style={{
              alignItems: 'center',
              border: `1px solid ${SHIFT_TOKENS.border}`,
              borderRadius: 6,
              display: 'flex',
              gap: 10,
              minWidth: 0,
              padding: '8px 12px',
            }}
          >
            {conversation.crispUrl === null ? (
              <span key="store" style={{ fontWeight: 500 }}>
                {readStoreLabel(conversation.shopDomain, conversation.appName)}
              </span>
            ) : (
              <a
                key="store-link"
                href={conversation.crispUrl}
                target="_blank"
                rel="noreferrer"
                style={{
                  color: SHIFT_TOKENS.textPrimary,
                  fontWeight: 500,
                  textDecoration: 'none',
                }}
              >
                {readStoreLabel(conversation.shopDomain, conversation.appName)}
              </a>
            )}
            <span
              style={{
                color: SHIFT_TOKENS.textSecondary,
                fontSize: 12,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {conversation.excerpt ??
                (conversation.isAwaitingReply
                  ? t('waiting since {time}', {
                      time: formatIctClock(conversation.customerMessageAt),
                    })
                  : t('Answered, still open'))}
            </span>
            <div style={{ marginLeft: 'auto' }}>
              <MyShiftChip
                hasDot={false}
                label={conversation.isNoted ? t('Noted') : t('Not noted')}
                tone={conversation.isNoted ? 'green' : 'orange'}
              />
            </div>
          </div>
        ))
      )}
    </div>
    <div style={{ alignItems: 'center', display: 'flex', gap: 10 }}>
      <ShiftCheckbox
        checked={isNoted}
        ariaLabel={t('I have noted the pending conversations in Chatwoot')}
        onChange={onToggleNoted}
      />
      <span onClick={onToggleNoted} style={{ cursor: 'pointer' }}>
        {t('I have noted the pending conversations in Chatwoot')}
      </span>
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={MY_SHIFT_LABEL_STYLE}>{readHandoverLabel(nextTeam)}</span>
      <ShiftTextArea
        key={handoverFieldKey}
        value={handoverNote}
        rows={2}
        ariaLabel={readHandoverLabel(nextTeam)}
        onChange={onChangeHandover}
      />
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
      <ShiftButton
        variant="primary"
        size="large"
        isDisabled={isBusy || (requireCrispNote && !isNoted)}
        onClick={onConfirm}
      >
        {t('Confirm check-out')}
      </ShiftButton>
      {canGoBack ? (
        <ShiftButton key="back" size="large" onClick={onBack}>
          {t('Back')}
        </ShiftButton>
      ) : null}
    </div>
  </div>
);
