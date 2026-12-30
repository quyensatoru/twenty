import { t, useLocale } from 'twenty-sdk/front-component';

import {
  fetchOutreachLog,
  type OutreachLogItem,
  type OutreachSegment,
} from '../../utils/fetch-activity-logs';
import { getActivityDisplay } from '../utils/activity-display';
import { createBdClient } from '../utils/bd-client';
import { formatInstant } from '../utils/format-date';
import { ActivityDot } from './activity-dot';
import { ActivityLogPage, LinkedContactCell } from './activity-log-page';
import { type BdColumn, BdMutedValue } from './bd-table';
import { BdThemeRoot } from './bd-theme-root';
import { spacing } from './bd-theme';

export const OutreachLogPage = () => {
  const locale = useLocale();
  const getColumns = (): BdColumn<OutreachLogItem>[] => [
    {
      key: 'date',
      label: t('Date'),
      width: 150,
      render: ({ entry }) =>
        entry.at === null ? (
          <BdMutedValue>{t('No date')}</BdMutedValue>
        ) : (
          formatInstant(entry.at, locale)
        ),
    },
    {
      key: 'contact',
      label: t('With'),
      render: ({ linkedContact }) => (
        <LinkedContactCell linkedContact={linkedContact} />
      ),
    },
    {
      key: 'kind',
      label: t('Message'),
      render: ({ entry, linkedContact }) => {
        const { Icon, color, title } = getActivityDisplay(
          entry,
          linkedContact?.name ?? '',
        );

        return (
          <span
            style={{ alignItems: 'center', display: 'flex', gap: spacing(2) }}
          >
            <ActivityDot Icon={Icon} color={color} />
            {title}
          </span>
        );
      },
    },
    {
      key: 'subject',
      label: t('Subject'),
      render: ({ entry }) =>
        entry.subject === '' ? (
          <BdMutedValue>{t('No subject')}</BdMutedValue>
        ) : (
          <span title={entry.subject}>{entry.subject}</span>
        ),
    },
  ];

  return (
    <BdThemeRoot>
      <ActivityLogPage<OutreachLogItem, OutreachSegment>
        ariaLabel={t('Filter messages')}
        segments={[
          { value: 'all', label: t('All') },
          { value: 'firstContact', label: t('First contact') },
          { value: 'followUp', label: t('Follow-ups') },
          { value: 'reply', label: t('Replies') },
          { value: 'linkedin', label: t('LinkedIn') },
          { value: 'bounced', label: t('Bounced') },
        ]}
        load={(options) => fetchOutreachLog(createBdClient(), options)}
        getColumns={getColumns}
        emptyText={t(
          'No message yet. Connect a Gmail account in Settings, Accounts and the emails you send to partners and merchants show up here on their own.',
        )}
      />
    </BdThemeRoot>
  );
};
