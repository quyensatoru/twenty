import { type ReactNode, useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import { IconCheck, IconPencil } from 'twenty-ui/icon';

import { CALL_STATUS_OPTIONS } from '../../constants/call-options';
import { SHOPIFY_PLAN_OPTIONS } from '../../constants/shopify-plans';
import { type BdContact, getFollowUpDay } from '../../utils/bd-contact';
import { type CallLogItem } from '../../utils/fetch-activity-logs';
import { fetchMyDay, type MyDay } from '../../utils/fetch-my-day';
import {
  markAnswered,
  saveFollowUp,
  updateCall,
} from '../../utils/save-contact-changes';
import { type LinkedContact } from '../../utils/linked-contact';
import { useBdMembers } from '../hooks/use-bd-members';
import { useIsMobile } from '../hooks/use-is-mobile';
import { useLoad } from '../hooks/use-load';
import { useSave } from '../hooks/use-save';
import { createBdClient } from '../utils/bd-client';
import { formatInstantDay, formatTime } from '../utils/format-date';
import { openContactPage } from '../utils/open-bd-record';
import { toCalendarDay } from '../../utils/calendar-day';
import { BdButton } from './bd-button';
import {
  BdEmptyState,
  BdErrorState,
  BdHeading,
  BdSection,
  BdSegments,
  BdSkeleton,
  BdToolbar,
} from './bd-layout';
import { BdMenu } from './bd-menu';
import { BdAvatar, BdOptionTag, findOption } from './bd-tag';
import { BdThemeRoot } from './bd-theme-root';
import {
  BD_TOKENS,
  ELLIPSIS_STYLE,
  spacing,
  THIN_SCROLLBAR_STYLE,
} from './bd-theme';
import { ContactPanel } from './contact-panel';
import { FollowUpButton, FollowUpDate } from './follow-up-date';
import { type SaveChange } from './merchant-deals';
import { MonthTargets } from './month-targets';

type Scope = 'mine' | 'everyone';

export const MyDayPage = () => (
  <BdThemeRoot>
    <MyDayContent />
  </BdThemeRoot>
);

const MyDayContent = () => {
  const isMobile = useIsMobile();
  const { currentMemberId, isLoaded } = useBdMembers();
  const { save } = useSave();
  const [scope, setScope] = useState<Scope>('mine');
  const [openedContact, setOpenedContact] = useState<LinkedContact | null>(
    null,
  );
  const memberId = scope === 'mine' ? currentMemberId : null;
  const { result, errorMessage, reload } = useLoad(
    `${isLoaded}:${memberId}`,
    // Waits for the member list: without it "mine" would read as everyone.
    async () =>
      isLoaded ? fetchMyDay(createBdClient(), memberId, new Date()) : null,
    { shouldKeepPrevious: true },
  );
  const saveChange: SaveChange = async (write, successMessage) => {
    const isSaved = await save(write, successMessage);

    if (isSaved) {
      reload();
    }

    return isSaved;
  };
  const open = ({ type, id, name }: LinkedContact) =>
    setOpenedContact({ type, id, name });

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div
        style={{
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          minWidth: 0,
        }}
      >
        <BdToolbar>
          <BdSegments
            ariaLabel={t('Whose work')}
            value={scope}
            onChange={setScope}
            segments={[
              { value: 'mine', label: t('Mine and unowned') },
              { value: 'everyone', label: t('Everyone') },
            ]}
          />
        </BdToolbar>
        <div
          style={{
            alignContent: 'flex-start',
            display: 'flex',
            flex: 1,
            flexWrap: 'wrap',
            minHeight: 0,
            overflowY: 'auto',
            ...THIN_SCROLLBAR_STYLE,
          }}
        >
          <div
            style={{
              boxSizing: 'border-box',
              flex: '999 1 480px',
              minWidth: 0,
              padding: `${spacing(4)} ${spacing(6)}`,
            }}
          >
            {errorMessage !== null && (
              <BdErrorState message={errorMessage} onRetry={reload} />
            )}
            {result === null && errorMessage === null && (
              <BdSkeleton rows={8} rowHeight={48} />
            )}
            {result !== null && (
              <MyDayGroups day={result} saveChange={saveChange} onOpen={open} />
            )}
          </div>
          <aside
            style={{
              borderLeft: `1px solid ${BD_TOKENS.borderLight}`,
              boxSizing: 'border-box',
              flex: '1 1 304px',
              minHeight: '100%',
              minWidth: 0,
              padding: `${spacing(4)} ${spacing(5)}`,
            }}
          >
            {result !== null && (
              <CallsSection
                calls={result.calls}
                saveChange={saveChange}
                onOpen={open}
              />
            )}
            <MonthTargets />
          </aside>
        </div>
      </div>
      {openedContact !== null && (
        <ContactPanel
          key={openedContact.id}
          linkedContact={openedContact}
          currentMemberId={currentMemberId}
          isFullWidth={isMobile}
          onClose={() => setOpenedContact(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
};

const getOutreachHint = (contact: BdContact, locale: string): string => {
  if (contact.lastRepliedAt !== null) {
    return t('Last reply {date}', {
      date: formatInstantDay(contact.lastRepliedAt, locale),
    });
  }

  if (contact.emailsSent === 0) {
    return t('No email sent yet');
  }

  return contact.emailsSent === 1
    ? t('1 email, no reply yet')
    : t('{count} emails, no reply yet', { count: contact.emailsSent });
};

type MyDayGroupsProps = {
  day: MyDay;
  saveChange: SaveChange;
  onOpen: (contact: LinkedContact) => void;
};

const MyDayGroups = ({ day, saveChange, onOpen }: MyDayGroupsProps) => {
  const locale = useLocale();

  if (day.waiting.length + day.due.length + day.bounced.length === 0) {
    return (
      <BdEmptyState>
        {t(
          'Nothing to answer or follow up today. Set follow-up dates on partners and deals to see them here.',
        )}
      </BdEmptyState>
    );
  }

  return (
    <>
      <DayGroup title={t('Waiting for your answer')} count={day.waiting.length}>
        {day.waiting.map(({ contact, receivedAt, subject }) => (
          <DayRow
            key={contact.id}
            contact={contact}
            hint={subject || t('No subject')}
            when={formatInstantDay(receivedAt, locale)}
            onOpen={onOpen}
          >
            <BdButton
              variant="outline"
              color="neutral"
              size="sm"
              title={t('For an answer given outside Gmail')}
              startIcon={<IconCheck size={14} />}
              onClick={() =>
                void saveChange(
                  () => markAnswered(createBdClient(), contact, new Date()),
                  t('Marked as answered'),
                )
              }
            >
              {t('Answered')}
            </BdButton>
          </DayRow>
        ))}
      </DayGroup>
      <DayGroup title={t('Follow-ups due')} count={day.due.length}>
        {day.due.map((contact) => (
          <DayRow
            key={contact.id}
            contact={contact}
            hint={getOutreachHint(contact, locale)}
            when={<FollowUpDate day={getFollowUpDay(contact)} />}
            onOpen={onOpen}
          >
            <FollowUpButton
              size="sm"
              label={t('Move')}
              day={getFollowUpDay(contact)}
              onChange={(day) =>
                void saveChange(
                  () => saveFollowUp(createBdClient(), contact, day),
                  t('Follow-up updated'),
                )
              }
            />
          </DayRow>
        ))}
      </DayGroup>
      <DayGroup title={t('Email bounced')} count={day.bounced.length}>
        {day.bounced.map((contact) => (
          <DayRow
            key={contact.id}
            contact={contact}
            hint={contact.email ?? t('No email address')}
            when={
              contact.lastEmailedAt === null
                ? ''
                : formatInstantDay(contact.lastEmailedAt, locale)
            }
            onOpen={onOpen}
          >
            <BdButton
              variant="outline"
              color="neutral"
              size="sm"
              startIcon={<IconPencil size={14} />}
              onClick={() => openContactPage(contact.type, contact.id)}
            >
              {t('Fix email')}
            </BdButton>
          </DayRow>
        ))}
      </DayGroup>
    </>
  );
};

type DayGroupProps = { title: string; count: number; children: ReactNode };

const DayGroup = ({ title, count, children }: DayGroupProps) =>
  count === 0 ? null : (
    <section aria-label={title} style={{ marginBottom: spacing(6) }}>
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          gap: spacing(2),
          marginBottom: spacing(1),
        }}
      >
        <BdHeading>{title}</BdHeading>
        <span style={{ color: BD_TOKENS.textTertiary }}>{count}</span>
      </div>
      {children}
    </section>
  );

type DayRowProps = {
  contact: BdContact;
  hint: string;
  when: ReactNode;
  onOpen: (contact: LinkedContact) => void;
  children: ReactNode;
};

const getContactCaption = (contact: BdContact): string => {
  if (contact.type === 'partner') {
    return contact.contactName === null
      ? t('Partner')
      : `${t('Partner')}, ${contact.contactName}`;
  }

  const plan = findOption(SHOPIFY_PLAN_OPTIONS, contact.shopifyPlan);

  return plan === undefined
    ? t('Merchant')
    : `${t('Merchant')}, ${t(plan.label)}`;
};

const DayRow = ({ contact, hint, when, onOpen, children }: DayRowProps) => {
  const isMobile = useIsMobile();
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        alignItems: 'center',
        background: isHovered ? BD_TOKENS.backgroundSecondary : undefined,
        borderBottom: `1px solid ${BD_TOKENS.borderLight}`,
        display: 'flex',
        flexWrap: isMobile ? 'wrap' : 'nowrap',
        gap: isMobile ? `0 ${spacing(3)}` : spacing(3),
        minHeight: 48,
        padding: isMobile ? `${spacing(1)} 0 ${spacing(2)}` : `0 ${spacing(2)}`,
      }}
    >
      <button
        type="button"
        onClick={() => onOpen(contact)}
        style={{
          alignItems: 'center',
          alignSelf: 'stretch',
          background: 'none',
          border: 'none',
          color: BD_TOKENS.textPrimary,
          cursor: 'pointer',
          display: 'flex',
          flex: isMobile ? '1 1 100%' : 1,
          flexWrap: 'wrap',
          fontFamily: BD_TOKENS.fontFamily,
          fontSize: BD_TOKENS.fontSizeMd,
          gap: `0 ${spacing(3)}`,
          minWidth: 0,
          padding: `${spacing(1)} 0`,
          textAlign: 'left',
        }}
      >
        <span
          style={{
            alignItems: 'center',
            display: 'flex',
            flex: '1 1 180px',
            gap: spacing(3),
            minWidth: 0,
          }}
        >
          <BdAvatar name={contact.name} />
          <span style={{ lineHeight: 1.35, minWidth: 0 }}>
            <span
              style={{
                ...ELLIPSIS_STYLE,
                display: 'block',
                fontWeight: BD_TOKENS.fontWeightMedium,
              }}
            >
              {contact.name}
            </span>
            <span
              style={{
                ...ELLIPSIS_STYLE,
                color: BD_TOKENS.textTertiary,
                display: 'block',
                fontSize: BD_TOKENS.fontSizeSm,
              }}
            >
              {getContactCaption(contact)}
            </span>
          </span>
        </span>
        <span
          style={{
            ...ELLIPSIS_STYLE,
            color: BD_TOKENS.textSecondary,
            flex: '1.4 1 180px',
          }}
        >
          {hint}
        </span>
      </button>
      <span
        style={
          isMobile
            ? { flex: 1 }
            : { flexShrink: 0, textAlign: 'right', width: 80 }
        }
      >
        {when}
      </span>
      <span
        style={{
          display: 'flex',
          flexShrink: 0,
          justifyContent: 'flex-end',
          minWidth: 104,
        }}
      >
        {children}
      </span>
    </div>
  );
};

type CallsSectionProps = {
  calls: CallLogItem[];
  saveChange: SaveChange;
  onOpen: (contact: LinkedContact) => void;
};

const CallsSection = ({ calls, saveChange, onOpen }: CallsSectionProps) => {
  const locale = useLocale();
  const today = toCalendarDay(new Date());

  return (
    <BdSection title={t('Calls today')}>
      {calls.length === 0 && (
        <span style={{ color: BD_TOKENS.textTertiary }}>
          {t('No call planned today.')}
        </span>
      )}
      {calls.map(({ entry, linkedContact }) => {
        const isEarlierDay =
          entry.at !== null && toCalendarDay(new Date(entry.at)) < today;

        return (
          <div
            key={entry.id}
            style={{
              alignItems: 'center',
              display: 'flex',
              gap: spacing(2),
              minHeight: 32,
            }}
          >
            <span
              title={isEarlierDay ? t('Set how this call went') : undefined}
              style={{
                color: isEarlierDay ? BD_TOKENS.danger : undefined,
                flexShrink: 0,
                fontWeight: BD_TOKENS.fontWeightMedium,
                whiteSpace: 'nowrap',
                width: 72,
              }}
            >
              {entry.at === null
                ? ''
                : isEarlierDay
                  ? formatInstantDay(entry.at, locale)
                  : formatTime(entry.at, locale)}
            </span>
            <button
              type="button"
              disabled={linkedContact === null}
              onClick={() => linkedContact !== null && onOpen(linkedContact)}
              style={{
                ...ELLIPSIS_STYLE,
                background: 'none',
                border: 'none',
                color: BD_TOKENS.textPrimary,
                cursor: 'pointer',
                flex: 1,
                fontFamily: BD_TOKENS.fontFamily,
                fontSize: BD_TOKENS.fontSizeMd,
                padding: 0,
                textAlign: 'left',
              }}
            >
              {linkedContact?.name ?? entry.title}
            </button>
            <BdMenu
              variant="plain"
              menuWidth={180}
              ariaLabel={t('Change call status')}
              value={entry.status}
              options={CALL_STATUS_OPTIONS.map(({ value, label, color }) => ({
                value,
                label: t(label),
                color,
              }))}
              onSelect={(status) =>
                void saveChange(
                  () => updateCall(createBdClient(), entry.id, { status }),
                  t('Call updated'),
                )
              }
            >
              <BdOptionTag options={CALL_STATUS_OPTIONS} value={entry.status} />
            </BdMenu>
          </div>
        );
      })}
    </BdSection>
  );
};
