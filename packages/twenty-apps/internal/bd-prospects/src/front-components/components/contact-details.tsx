import { type ReactElement, useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import {
  IconApps,
  IconBrandLinkedin,
  IconBriefcase,
  IconCalendarDue,
  IconTag,
  IconCreditCard,
  IconFileImport,
  IconMail,
  IconSend,
  IconInbox,
  IconMessageCircle,
  IconRefresh,
  IconUser,
  IconId,
  IconUserCircle,
  IconWorld,
} from 'twenty-ui/icon';

import { PARTNER_TYPE_OPTIONS } from '../../constants/partner-options';
import { OUR_APPS_OPTIONS } from '../../constants/registered-apps';
import { ENRICH_PROSPECT_LINKEDIN_MANUAL_ROUTE_PATH } from '../../constants/route-paths';
import { SHOPIFY_PLAN_OPTIONS } from '../../constants/shopify-plans';
import {
  type BdContact,
  type BdMember,
  type BdMerchant,
  type BdPartner,
} from '../../utils/bd-contact';
import { isPlausibleEmail } from '../../utils/is-plausible-email';
import { normalizeDomain } from '../../utils/normalize-domain';
import { saveFollowUp, updateContact } from '../../utils/save-contact-changes';
import { createBdClient } from '../utils/bd-client';
import { formatInstantDay } from '../utils/format-date';
import { toDisplayUrl, toExternalUrl } from '../utils/open-bd-record';
import { postAppRoute } from '../utils/post-app-route.util';
import { BdButton } from './bd-button';
import { BdDatePicker } from './bd-date-picker';
import { BdDetailRow, BdEditableText, BdStaticValue } from './bd-editable-text';
import { BdSection } from './bd-layout';
import { BdLink } from './bd-link';
import { BdMenu } from './bd-menu';
import { BdOptionTag } from './bd-tag';
import { BD_TOKENS, spacing } from './bd-theme';
import { FollowUpDate } from './follow-up-date';
import { MerchantDeals, type SaveChange } from './merchant-deals';
import { MerchantLeads } from './merchant-leads';
import { OwnerMenu } from './owner-menu';

const ICON_SIZE = 14;

type ContactDetailsProps<TContact extends BdContact> = {
  contact: TContact;
  members: BdMember[];
  currentMemberId: string | null;
  saveChange: SaveChange;
};

export const validateEmail = (value: string): string | null =>
  value === '' || isPlausibleEmail(value)
    ? null
    : t('This does not look like an email address');

export const validateWebsite = (value: string): string | null =>
  value === '' || normalizeDomain(value) !== null
    ? null
    : t('This does not look like a website');

const useFieldSave = (contact: BdContact, saveChange: SaveChange) => {
  const saveField = (data: Record<string, unknown>) =>
    saveChange(
      () => updateContact(createBdClient(), contact, data),
      t('Saved'),
    );

  return { saveField };
};

export const PartnerDetails = ({
  contact,
  members,
  saveChange,
}: ContactDetailsProps<BdPartner>) => {
  const { saveField } = useFieldSave(contact, saveChange);

  return (
    <>
      <BdSection title={t('Contact')}>
        <BdDetailRow icon={<IconUser size={ICON_SIZE} />} label={t('Name')}>
          <BdEditableText
            label={t('Name')}
            value={contact.contactName}
            onSave={(contactName) => saveField({ contactName })}
          />
        </BdDetailRow>
        <BdDetailRow
          icon={<IconBriefcase size={ICON_SIZE} />}
          label={t('Job title')}
        >
          <BdEditableText
            label={t('Job title')}
            value={contact.jobTitle}
            onSave={(jobTitle) => saveField({ jobTitle })}
          />
        </BdDetailRow>
        <EmailRow
          email={contact.email}
          onSave={(primaryEmail) => saveField({ email: { primaryEmail } })}
        />
        <LinkRow
          icon={<IconBrandLinkedin size={ICON_SIZE} />}
          label={t('LinkedIn')}
          url={contact.linkedinUrl}
          onSave={(primaryLinkUrl) =>
            saveField({ linkedin: { primaryLinkUrl } })
          }
        />
        <LinkRow
          icon={<IconWorld size={ICON_SIZE} />}
          label={t('Website')}
          url={contact.website}
          onSave={(primaryLinkUrl) =>
            saveField({ website: { primaryLinkUrl } })
          }
        />
      </BdSection>
      <BdSection title={t('Partnership')}>
        <BdDetailRow icon={<IconTag size={ICON_SIZE} />} label={t('Type')}>
          <BdMenu
            variant="plain"
            ariaLabel={t('Change partner type')}
            value={contact.partnerType}
            options={PARTNER_TYPE_OPTIONS.map(({ value, label, color }) => ({
              value,
              label: t(label),
              color,
            }))}
            onSelect={(partnerType) => void saveField({ partnerType })}
          >
            <BdOptionTag
              options={PARTNER_TYPE_OPTIONS}
              value={contact.partnerType}
            />
          </BdMenu>
        </BdDetailRow>
        <OwnerRow
          contact={contact}
          members={members}
          onChange={(ownerId) => void saveField({ ownerId })}
        />
        <BdDetailRow
          icon={<IconCalendarDue size={ICON_SIZE} />}
          label={t('Follow-up')}
        >
          <BdDatePicker
            canClear
            day={contact.nextFollowUpAt}
            onChange={(day) =>
              void saveChange(
                () => saveFollowUp(createBdClient(), contact, day),
                t('Follow-up updated'),
              )
            }
            renderTrigger={({ toggle }) => (
              <BdButton
                variant="ghost"
                color="neutral"
                size="sm"
                aria-label={t('Change follow-up date')}
                style={{
                  left: -1,
                  padding: `0 ${spacing(1)}`,
                  position: 'relative',
                }}
                onClick={toggle}
              >
                <FollowUpDate day={contact.nextFollowUpAt} />
              </BdButton>
            )}
          />
        </BdDetailRow>
        <BdDetailRow icon={<IconId size={ICON_SIZE} />} label={t('Program')}>
          <BdMenu
            variant="plain"
            menuWidth={180}
            ariaLabel={t('Change program status')}
            value={contact.isRegistered ? 'joined' : 'not-joined'}
            options={[
              { value: 'joined', label: t('Joined') },
              { value: 'not-joined', label: t('Not joined') },
            ]}
            onSelect={(value) =>
              void saveField({ isRegistered: value === 'joined' })
            }
          >
            {contact.isRegistered ? t('Joined') : t('Not joined')}
          </BdMenu>
        </BdDetailRow>
      </BdSection>
      <OutreachSummary contact={contact} />
    </>
  );
};

export const MerchantDetails = ({
  contact,
  members,
  currentMemberId,
  saveChange,
}: ContactDetailsProps<BdMerchant>) => {
  const locale = useLocale();
  const { saveField } = useFieldSave(contact, saveChange);
  const [isChecking, setIsChecking] = useState(false);

  const recheckLinkedin = async () => {
    setIsChecking(true);
    await saveChange(
      () =>
        postAppRoute(ENRICH_PROSPECT_LINKEDIN_MANUAL_ROUTE_PATH, {
          prospectId: contact.id,
        }),
      t('LinkedIn checked again'),
    );
    setIsChecking(false);
  };

  return (
    <>
      <MerchantDeals
        merchant={contact}
        ownerId={currentMemberId}
        saveChange={saveChange}
      />
      <MerchantLeads leads={contact.leads} />
      <BdSection title={t('Contact')}>
        <EmailRow
          email={contact.email}
          onSave={(primaryEmail) => saveField({ email: { primaryEmail } })}
        />
        <BdDetailRow
          icon={<IconUser size={ICON_SIZE} />}
          label={t('Email PIC')}
        >
          <BdStaticValue>
            {contact.crispEmail ?? (
              <span style={{ color: BD_TOKENS.textTertiary }}>
                {t('None found')}
              </span>
            )}
          </BdStaticValue>
        </BdDetailRow>
        <LinkRow
          icon={<IconBrandLinkedin size={ICON_SIZE} />}
          label={t('LinkedIn')}
          url={contact.linkedinUrl}
          onSave={(primaryLinkUrl) =>
            saveField({ linkedinPage: { primaryLinkUrl } })
          }
        />
        <BdDetailRow
          icon={<IconMessageCircle size={ICON_SIZE} />}
          label={t('Support chat')}
        >
          <BdStaticValue>
            {contact.crispChatUrl === null ? (
              <span style={{ color: BD_TOKENS.textTertiary }}>{t('None')}</span>
            ) : (
              <BdLink href={toExternalUrl(contact.crispChatUrl)}>
                {contact.crispChatLabel ?? t('Open chat')}
              </BdLink>
            )}
          </BdStaticValue>
        </BdDetailRow>
        <OwnerRow
          contact={contact}
          members={members}
          onChange={(ownerId) => void saveField({ ownerId })}
        />
        <div
          style={{
            alignItems: 'center',
            color: BD_TOKENS.textTertiary,
            display: 'flex',
            flexWrap: 'wrap',
            fontSize: BD_TOKENS.fontSizeSm,
            gap: spacing(2),
            justifyContent: 'space-between',
            marginTop: spacing(2),
          }}
        >
          {contact.linkedinCheckedAt === null
            ? t('LinkedIn never checked')
            : t('LinkedIn checked {date}', {
                date: formatInstantDay(contact.linkedinCheckedAt, locale),
              })}
          <BdButton
            variant="outline"
            color="neutral"
            size="sm"
            loading={isChecking}
            disabled={isChecking}
            startIcon={<IconRefresh size={14} />}
            onClick={() => void recheckLinkedin()}
          >
            {t('Check again')}
          </BdButton>
        </div>
      </BdSection>
      <BdSection title={t('Shop')}>
        <BdDetailRow
          icon={<IconUser size={ICON_SIZE} />}
          label={t('Shop name')}
        >
          <BdEditableText
            label={t('Shop name')}
            value={contact.shopName}
            onSave={(shopName) => saveField({ shopName })}
          />
        </BdDetailRow>
        <BdDetailRow
          icon={<IconCreditCard size={ICON_SIZE} />}
          label={t('Shopify plan')}
        >
          <BdStaticValue>
            <BdOptionTag
              options={SHOPIFY_PLAN_OPTIONS}
              value={contact.shopifyPlan}
            />
          </BdStaticValue>
        </BdDetailRow>
        <BdDetailRow icon={<IconTag size={ICON_SIZE} />} label={t('Industry')}>
          <BdEditableText
            label={t('Industry')}
            value={contact.industry}
            onSave={(industry) => saveField({ industry })}
          />
        </BdDetailRow>
        <BdDetailRow icon={<IconApps size={ICON_SIZE} />} label={t('Our apps')}>
          <span
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: spacing(1),
              padding: `0 ${spacing(1)}`,
            }}
          >
            {contact.ourApps.length === 0 ? (
              <span style={{ color: BD_TOKENS.textTertiary }}>{t('None')}</span>
            ) : (
              contact.ourApps.map((app) => (
                <BdOptionTag key={app} options={OUR_APPS_OPTIONS} value={app} />
              ))
            )}
          </span>
        </BdDetailRow>
        <BdDetailRow
          icon={<IconApps size={ICON_SIZE} />}
          label={t('Other apps')}
        >
          <span
            style={{
              overflowWrap: 'anywhere',
              padding: `${spacing(1)} ${spacing(1)}`,
            }}
          >
            {contact.otherApps.length === 0 ? (
              <span style={{ color: BD_TOKENS.textTertiary }}>{t('None')}</span>
            ) : (
              contact.otherApps.join(', ')
            )}
          </span>
        </BdDetailRow>
      </BdSection>
      <OutreachSummary contact={contact} />
    </>
  );
};

type EmailRowProps = {
  email: string | null;
  onSave: (email: string) => Promise<unknown>;
};

const EmailRow = ({ email, onSave }: EmailRowProps) => (
  <BdDetailRow icon={<IconMail size={ICON_SIZE} />} label={t('Email')}>
    <BdEditableText
      label={t('Email')}
      value={email}
      validate={validateEmail}
      onSave={onSave}
    />
  </BdDetailRow>
);

type LinkRowProps = {
  icon: ReactElement;
  label: string;
  url: string | null;
  onSave: (url: string) => Promise<unknown>;
};

const LinkRow = ({ icon, label, url, onSave }: LinkRowProps) => (
  <BdDetailRow icon={icon} label={label}>
    <BdEditableText
      label={label}
      value={url}
      validate={validateWebsite}
      formatValue={toDisplayUrl}
      onSave={(value) => onSave(value === '' ? '' : toExternalUrl(value))}
    />
  </BdDetailRow>
);

type OwnerRowProps = {
  contact: BdContact;
  members: BdMember[];
  onChange: (ownerId: string | null) => void;
};

const OwnerRow = ({ contact, members, onChange }: OwnerRowProps) => (
  <BdDetailRow icon={<IconUserCircle size={ICON_SIZE} />} label={t('Owner')}>
    <OwnerMenu
      ownerId={contact.ownerId}
      ownerName={contact.ownerName}
      members={members}
      onChange={onChange}
    />
  </BdDetailRow>
);

const OutreachSummary = ({ contact }: { contact: BdContact }) => {
  const locale = useLocale();
  const formatOptional = (instant: string | null) =>
    instant === null ? (
      <span style={{ color: BD_TOKENS.textTertiary }}>{t('Never')}</span>
    ) : (
      formatInstantDay(instant, locale)
    );

  return (
    <BdSection isLast title={t('Outreach')}>
      <BdDetailRow
        icon={<IconSend size={ICON_SIZE} />}
        label={t('Emails sent')}
      >
        <BdStaticValue>{contact.emailsSent}</BdStaticValue>
      </BdDetailRow>
      <BdDetailRow
        icon={<IconInbox size={ICON_SIZE} />}
        label={t('Last reply')}
      >
        <BdStaticValue>{formatOptional(contact.lastRepliedAt)}</BdStaticValue>
      </BdDetailRow>
      <BdDetailRow
        icon={<IconFileImport size={ICON_SIZE} />}
        label={t('Imported')}
      >
        <BdStaticValue>{formatOptional(contact.importedAt)}</BdStaticValue>
      </BdDetailRow>
    </BdSection>
  );
};
