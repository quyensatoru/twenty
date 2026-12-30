import { t } from 'twenty-sdk/front-component';
import {
  IconBrandLinkedin,
  IconCheck,
  IconMail,
  IconPhone,
  IconUserCircle,
  IconWorld,
} from 'twenty-ui/icon';

import { PARTNER_STATUS_OPTIONS } from '../../constants/partner-options';
import { UPSELL_DEAL_STAGE_OPTIONS } from '../../constants/pipeline-stages';
import {
  type BdContact,
  getFollowUpDay,
  getLeadDeal,
  isWaitingForAnswer,
} from '../../utils/bd-contact';
import {
  markAnswered,
  saveFollowUp,
  updateContact,
} from '../../utils/save-contact-changes';
import { createBdClient } from '../utils/bd-client';
import { toDisplayUrl, toExternalUrl } from '../utils/open-bd-record';
import { BdButton } from './bd-button';
import { BdLink } from './bd-link';
import { BdMenu } from './bd-menu';
import { BdAvatar, BdOptionTag } from './bd-tag';
import { BD_TOKENS, spacing } from './bd-theme';
import { FollowUpButton } from './follow-up-date';
import { type SaveChange } from './merchant-deals';

type ContactHeaderProps = {
  contact: BdContact;
  saveChange: SaveChange;
  onLogCall: () => void;
};

export const ContactHeader = ({
  contact,
  saveChange,
  onLogCall,
}: ContactHeaderProps) => (
  <header
    style={{
      alignItems: 'flex-start',
      display: 'flex',
      flexShrink: 0,
      flexWrap: 'wrap',
      gap: spacing(3),
      padding: `${spacing(5)} ${spacing(6)} ${spacing(4)}`,
    }}
  >
    <BdAvatar name={contact.name} size={40} />
    <div style={{ flex: '1 1 260px', minWidth: 0 }}>
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: `${spacing(1)} ${spacing(2)}`,
        }}
      >
        <h2
          style={{
            fontSize: BD_TOKENS.fontSizeXl,
            fontWeight: BD_TOKENS.fontWeightSemiBold,
            lineHeight: 1.2,
            margin: 0,
            overflowWrap: 'anywhere',
          }}
        >
          {contact.name}
        </h2>
        <ContactStatus contact={contact} saveChange={saveChange} />
      </div>
      <div
        style={{
          color: BD_TOKENS.textSecondary,
          display: 'flex',
          flexWrap: 'wrap',
          gap: `${spacing(1)} ${spacing(4)}`,
          marginTop: spacing(1.5),
        }}
      >
        {contact.website !== null && (
          <BdLink
            href={toExternalUrl(contact.website)}
            icon={<IconWorld size={14} color={BD_TOKENS.textTertiary} />}
          >
            {toDisplayUrl(contact.website)}
          </BdLink>
        )}
        {contact.email !== null && (
          <BdLink
            href={`mailto:${contact.email}`}
            icon={<IconMail size={14} color={BD_TOKENS.textTertiary} />}
          >
            {contact.email}
          </BdLink>
        )}
        {contact.linkedinUrl !== null && (
          <BdLink
            href={toExternalUrl(contact.linkedinUrl)}
            icon={
              <IconBrandLinkedin size={14} color={BD_TOKENS.textTertiary} />
            }
          >
            {t('LinkedIn')}
          </BdLink>
        )}
        <span
          style={{
            alignItems: 'center',
            display: 'inline-flex',
            gap: spacing(1),
          }}
        >
          <IconUserCircle size={14} color={BD_TOKENS.textTertiary} />
          {contact.ownerName === null
            ? t('No owner')
            : t('Owner: {name}', { name: contact.ownerName })}
        </span>
      </div>
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing(2) }}>
      <ContactActions
        contact={contact}
        saveChange={saveChange}
        onLogCall={onLogCall}
      />
    </div>
  </header>
);

type ContactStatusProps = { contact: BdContact; saveChange: SaveChange };

// A merchant has no status of its own, its deals do.
export const ContactStatus = ({ contact, saveChange }: ContactStatusProps) =>
  contact.type === 'partner' ? (
    <BdMenu
      variant="plain"
      ariaLabel={t('Change status')}
      value={contact.status}
      options={PARTNER_STATUS_OPTIONS.map(({ value, label, color }) => ({
        value,
        label: t(label),
        color,
      }))}
      onSelect={(status) =>
        void saveChange(
          () => updateContact(createBdClient(), contact, { status }),
          t('Status updated'),
        )
      }
    >
      <BdOptionTag options={PARTNER_STATUS_OPTIONS} value={contact.status} />
    </BdMenu>
  ) : (
    <>
      {contact.deals.map((deal) => (
        <BdOptionTag
          key={deal.id}
          options={UPSELL_DEAL_STAGE_OPTIONS}
          value={deal.stage}
          prefix={deal.appName ?? t('Unknown app')}
        />
      ))}
    </>
  );

type ContactActionsProps = ContactHeaderProps;

export const ContactActions = ({
  contact,
  saveChange,
  onLogCall,
}: ContactActionsProps) => {
  const leadDeal =
    contact.type === 'prospect' ? getLeadDeal(contact.deals) : null;
  const canSetFollowUp = contact.type === 'partner' || leadDeal !== null;

  return (
    <>
      {isWaitingForAnswer(contact) && (
        <BdButton
          variant="outline"
          color="neutral"
          title={t('For an answer given outside Gmail')}
          startIcon={<IconCheck size={16} />}
          onClick={() =>
            void saveChange(
              () => markAnswered(createBdClient(), contact, new Date()),
              t('Marked as answered'),
            )
          }
        >
          {t('Answered')}
        </BdButton>
      )}
      {canSetFollowUp && (
        <FollowUpButton
          day={getFollowUpDay(contact)}
          title={
            leadDeal === null
              ? undefined
              : t('Kept on the {app} deal', { app: leadDeal.appName ?? '' })
          }
          onChange={(day) =>
            void saveChange(
              () => saveFollowUp(createBdClient(), contact, day),
              t('Follow-up updated'),
            )
          }
        />
      )}
      <BdButton
        variant="solid"
        color="accent"
        startIcon={<IconPhone size={16} />}
        onClick={onLogCall}
      >
        {t('Log call')}
      </BdButton>
    </>
  );
};
