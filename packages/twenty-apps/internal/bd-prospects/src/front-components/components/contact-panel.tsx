import { useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import {
  IconCalendarDue,
  IconMail,
  IconTag,
  IconUser,
  IconUserCircle,
  IconWorld,
} from 'twenty-ui/icon';

import { PARTNER_TYPE_OPTIONS } from '../../constants/partner-options';
import { SHOPIFY_PLAN_OPTIONS } from '../../constants/shopify-plans';
import { type BdContact, getFollowUpDay } from '../../utils/bd-contact';
import { getNextStep } from '../../utils/contact-next-step';
import { type LinkedContact } from '../../utils/linked-contact';
import { useBdContact } from '../hooks/use-bd-contact';
import { useSave } from '../hooks/use-save';
import { getContactFirstName } from '../utils/activity-display';
import { formatDay } from '../utils/format-date';
import {
  openContactPage,
  toDisplayUrl,
  toExternalUrl,
} from '../utils/open-bd-record';
import { BdButton } from './bd-button';
import { BdDetailRow, BdStaticValue } from './bd-editable-text';
import {
  BdEmptyState,
  BdErrorState,
  BdHeading,
  BdSidePanel,
  BdSkeleton,
} from './bd-layout';
import { BdLink } from './bd-link';
import { BdMutedValue } from './bd-table';
import { BdAvatar, BdOptionTag } from './bd-tag';
import { BD_TOKENS, ELLIPSIS_STYLE, spacing } from './bd-theme';
import { ActivityItem } from './contact-activity-feed';
import { ContactActions, ContactStatus } from './contact-header';
import { ContactLogger, type LogType } from './contact-logger';
import { getNextStepLabel } from './contact-trail';
import { FollowUpDate } from './follow-up-date';
import { type SaveChange } from './merchant-deals';

const LATEST_ENTRY_COUNT = 5;

type ContactPanelProps = {
  linkedContact: LinkedContact;
  currentMemberId: string | null;
  isFullWidth: boolean;
  onClose: () => void;
  // The list behind shows some of the same values.
  onChanged: () => void;
};

export const ContactPanel = ({
  linkedContact,
  currentMemberId,
  isFullWidth,
  onClose,
  onChanged,
}: ContactPanelProps) => {
  const { type, id, name } = linkedContact;
  const { result, errorMessage, reload } = useBdContact(type, id);
  const { save } = useSave();
  const [isLogging, setIsLogging] = useState(false);
  const [logType, setLogType] = useState<LogType>('call');
  const contact = result?.contact ?? null;

  const refresh = () => {
    reload();
    onChanged();
  };
  const saveChange: SaveChange = async (write, successMessage) => {
    const isSaved = await save(write, successMessage);

    if (isSaved) {
      refresh();
    }

    return isSaved;
  };

  return (
    <BdSidePanel
      isFullWidth={isFullWidth}
      ariaLabel={name}
      onClose={onClose}
      title={
        <>
          <BdAvatar name={contact?.name ?? name} />
          <span style={ELLIPSIS_STYLE}>{contact?.name ?? name}</span>
        </>
      }
      footer={
        contact !== null && (
          <>
            <ContactActions
              contact={contact}
              saveChange={saveChange}
              onLogCall={() => {
                setLogType('call');
                setIsLogging(true);
              }}
            />
            <BdButton
              variant="outline"
              color="neutral"
              onClick={() => openContactPage(type, id)}
            >
              {t('Open page')}
            </BdButton>
          </>
        )
      }
    >
      {errorMessage !== null && (
        <BdErrorState message={errorMessage} onRetry={reload} />
      )}
      {result === null && errorMessage === null && <BdSkeleton rows={6} />}
      {result !== null && contact === null && (
        <BdEmptyState>
          {t('This record was deleted, or you do not have access to it.')}
        </BdEmptyState>
      )}
      {result !== null && contact !== null && (
        <>
          <div
            style={{
              alignItems: 'center',
              display: 'flex',
              flexWrap: 'wrap',
              gap: spacing(1),
              marginBottom: spacing(2),
            }}
          >
            <ContactStatus contact={contact} saveChange={saveChange} />
          </div>
          <PanelDetails contact={contact} entries={result.entries} />
          <div style={{ marginTop: spacing(5) }}>
            {isLogging && (
              <ContactLogger
                focusRequest={1}
                contact={contact}
                ownerId={currentMemberId}
                type={logType}
                onTypeChange={setLogType}
                onSaved={() => {
                  setIsLogging(false);
                  refresh();
                }}
              />
            )}
            <BdHeading>{t('Latest activity')}</BdHeading>
            {result.entries.length === 0 ? (
              <p style={{ color: BD_TOKENS.textTertiary }}>
                {t(
                  'No contact yet. Emails you send from a connected Gmail show up here on their own.',
                )}
              </p>
            ) : (
              result.entries
                .slice(0, LATEST_ENTRY_COUNT)
                .map((entry, index, shown) => (
                  <ActivityItem
                    key={entry.id}
                    entry={entry}
                    contactName={getContactFirstName(contact)}
                    isLast={index === shown.length - 1}
                  />
                ))
            )}
          </div>
        </>
      )}
    </BdSidePanel>
  );
};

type PanelDetailsProps = {
  contact: BdContact;
  entries: Parameters<typeof getNextStep>[1];
};

const PanelDetails = ({ contact, entries }: PanelDetailsProps) => {
  const locale = useLocale();
  const nextStep = getNextStep(contact, entries, new Date());

  return (
    <>
      {nextStep !== null && (
        <BdDetailRow
          icon={<IconCalendarDue size={14} />}
          label={t('Next step')}
        >
          <BdStaticValue>
            {getNextStepLabel(nextStep.kind)}
            {nextStep.kind === 'CALL' && nextStep.dueDay !== null
              ? `, ${formatDay(nextStep.dueDay, locale)}`
              : ''}
          </BdStaticValue>
        </BdDetailRow>
      )}
      <BdDetailRow icon={<IconCalendarDue size={14} />} label={t('Follow-up')}>
        <BdStaticValue>
          <FollowUpDate day={getFollowUpDay(contact)} />
        </BdStaticValue>
      </BdDetailRow>
      {contact.type === 'partner' && (
        <BdDetailRow icon={<IconUser size={14} />} label={t('Contact')}>
          <BdStaticValue>
            {contact.contactName === null ? (
              <BdMutedValue>{t('Not set')}</BdMutedValue>
            ) : (
              [contact.contactName, contact.jobTitle]
                .filter((part) => part !== null)
                .join(', ')
            )}
          </BdStaticValue>
        </BdDetailRow>
      )}
      <BdDetailRow icon={<IconMail size={14} />} label={t('Email')}>
        <BdStaticValue>
          {contact.email === null ? (
            <BdMutedValue>{t('Not set')}</BdMutedValue>
          ) : (
            <BdLink href={`mailto:${contact.email}`}>{contact.email}</BdLink>
          )}
        </BdStaticValue>
      </BdDetailRow>
      <BdDetailRow icon={<IconWorld size={14} />} label={t('Website')}>
        <BdStaticValue>
          {contact.website === null ? (
            <BdMutedValue>{t('Not set')}</BdMutedValue>
          ) : (
            <BdLink href={toExternalUrl(contact.website)}>
              {toDisplayUrl(contact.website)}
            </BdLink>
          )}
        </BdStaticValue>
      </BdDetailRow>
      <BdDetailRow
        icon={<IconTag size={14} />}
        label={contact.type === 'partner' ? t('Type') : t('Shopify plan')}
      >
        <BdStaticValue>
          {contact.type === 'partner' ? (
            <BdOptionTag
              options={PARTNER_TYPE_OPTIONS}
              value={contact.partnerType}
            />
          ) : (
            <BdOptionTag
              options={SHOPIFY_PLAN_OPTIONS}
              value={contact.shopifyPlan}
            />
          )}
        </BdStaticValue>
      </BdDetailRow>
      <BdDetailRow icon={<IconUserCircle size={14} />} label={t('Owner')}>
        <BdStaticValue>
          {contact.ownerName ?? <BdMutedValue>{t('No owner')}</BdMutedValue>}
        </BdStaticValue>
      </BdDetailRow>
    </>
  );
};
