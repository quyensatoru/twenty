import { useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import { IconArrowRight } from 'twenty-ui/icon';

import { CALL_STATUS_OPTIONS } from '../../constants/call-options';
import {
  type ActivityEntry,
  type BdContact,
  type CallEntry,
} from '../../utils/bd-contact';
import {
  type ActivityFilter,
  filterActivity,
} from '../../utils/contact-activity';
import {
  getActivityDisplay,
  getContactFirstName,
} from '../utils/activity-display';
import { formatInstant } from '../utils/format-date';
import { ActivityDot } from './activity-dot';
import { BdEmptyState, BdHeading, BdSegments } from './bd-layout';
import { BdMenu } from './bd-menu';
import { BdOptionTag } from './bd-tag';
import { BD_TOKENS, spacing } from './bd-theme';

const FILTERS: { value: ActivityFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'message', label: 'Messages' },
  { value: 'call', label: 'Calls' },
  { value: 'note', label: 'Notes' },
];

type ContactActivityFeedProps = {
  contact: BdContact;
  entries: ActivityEntry[];
  isPartial: boolean;
  onCallStatusChange: (call: CallEntry, status: string) => void;
};

export const ContactActivityFeed = ({
  contact,
  entries,
  isPartial,
  onCallStatusChange,
}: ContactActivityFeedProps) => {
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const shown = filterActivity(entries, filter);

  return (
    <section aria-label={t('Activity')}>
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: spacing(2),
          justifyContent: 'space-between',
          marginBottom: spacing(1),
        }}
      >
        <BdHeading>{t('Activity')}</BdHeading>
        <BdSegments
          size="small"
          ariaLabel={t('Filter activity')}
          value={filter}
          onChange={setFilter}
          segments={FILTERS.map(({ value, label }) => ({
            value,
            label: t(label),
          }))}
        />
      </div>
      {shown.length === 0 ? (
        <BdEmptyState>
          {entries.length === 0
            ? t(
                'No contact yet. Emails you send from a connected Gmail show up here on their own.',
              )
            : t('Nothing of this kind yet.')}
        </BdEmptyState>
      ) : (
        shown.map((entry, index) => (
          <ActivityItem
            key={entry.id}
            entry={entry}
            contactName={getContactFirstName(contact)}
            isLast={index === shown.length - 1}
            onCallStatusChange={onCallStatusChange}
          />
        ))
      )}
      {isPartial && (
        <p style={{ color: BD_TOKENS.textTertiary, margin: 0 }}>
          {t('Showing the latest 100 of each kind.')}
        </p>
      )}
    </section>
  );
};

// A note's title is its first line, so it only adds something when the body
// starts differently.
const getEntryText = (entry: ActivityEntry): string => {
  if (entry.type === 'message') {
    return entry.subject;
  }

  if (entry.type === 'call') {
    return entry.summary;
  }

  if (entry.body.trim() === '') {
    return entry.title;
  }

  return entry.title === '' ||
    entry.body.startsWith(entry.title.replace(/\.\.\.$/, ''))
    ? entry.body
    : `${entry.title}\n${entry.body}`;
};

type ActivityItemProps = {
  entry: ActivityEntry;
  contactName: string;
  isLast: boolean;
  onCallStatusChange?: (call: CallEntry, status: string) => void;
};

export const ActivityItem = ({
  entry,
  contactName,
  isLast,
  onCallStatusChange,
}: ActivityItemProps) => {
  const locale = useLocale();
  const { Icon, color, title } = getActivityDisplay(entry, contactName);
  const text = getEntryText(entry);
  const hasStatusMenu =
    entry.type === 'call' && onCallStatusChange !== undefined;

  return (
    <div style={{ display: 'flex', gap: spacing(3) }}>
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexDirection: 'column',
          paddingTop: spacing(2),
        }}
      >
        <ActivityDot Icon={Icon} color={color} />
        {!isLast && (
          <span
            aria-hidden="true"
            style={{
              background: BD_TOKENS.border,
              flex: 1,
              marginTop: spacing(1),
              width: 1,
            }}
          />
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0, padding: `${spacing(2)} 0` }}>
        <div
          style={{
            alignItems: 'center',
            display: 'flex',
            flexWrap: 'wrap',
            gap: `0 ${spacing(2)}`,
            justifyContent: 'space-between',
            minHeight: 20,
          }}
        >
          <span
            style={{
              alignItems: 'center',
              display: 'inline-flex',
              gap: spacing(2),
            }}
          >
            <span style={{ fontWeight: BD_TOKENS.fontWeightMedium }}>
              {hasStatusMenu ? t('Call') : title}
            </span>
            {hasStatusMenu && (
              <BdMenu
                variant="plain"
                menuWidth={180}
                ariaLabel={t('Change call status')}
                value={entry.status}
                options={CALL_STATUS_OPTIONS.map((option) => ({
                  value: option.value,
                  label: t(option.label),
                  color: option.color,
                }))}
                onSelect={(status) => onCallStatusChange(entry, status)}
              >
                <BdOptionTag
                  options={CALL_STATUS_OPTIONS}
                  value={entry.status}
                />
              </BdMenu>
            )}
          </span>
          <span style={{ color: BD_TOKENS.textTertiary }}>
            {entry.at === null ? t('No date') : formatInstant(entry.at, locale)}
          </span>
        </div>
        {text !== '' && (
          <p
            style={{
              color: BD_TOKENS.textSecondary,
              margin: 0,
              overflowWrap: 'anywhere',
              whiteSpace: 'pre-wrap',
            }}
          >
            {text}
          </p>
        )}
        {entry.type === 'call' && entry.nextStep !== '' && (
          <span
            title={t('Next step')}
            style={{
              alignItems: 'center',
              background: BD_TOKENS.backgroundSecondary,
              border: `1px solid ${BD_TOKENS.borderLight}`,
              borderRadius: BD_TOKENS.radiusSmall,
              display: 'inline-flex',
              gap: spacing(1),
              marginTop: spacing(1),
              padding: `${spacing(1)} ${spacing(2)}`,
            }}
          >
            <IconArrowRight size={14} color={BD_TOKENS.textTertiary} />
            {entry.nextStep}
          </span>
        )}
      </div>
    </div>
  );
};
