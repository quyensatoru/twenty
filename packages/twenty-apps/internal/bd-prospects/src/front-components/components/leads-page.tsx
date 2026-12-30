import { t, useLocale } from 'twenty-sdk/front-component';

import { LEAD_STATUS_OPTIONS } from '../../constants/lead-options';
import {
  fetchLeadLog,
  type LeadLogItem,
  type LeadSegment,
} from '../../utils/fetch-lead-log';
import { useBdMembers } from '../hooks/use-bd-members';
import { createBdClient } from '../utils/bd-client';
import { formatDay, formatInstantDay } from '../utils/format-date';
import { ActivityLogPage, LinkedContactCell } from './activity-log-page';
import { BdSkeleton } from './bd-layout';
import { type BdColumn, BdMutedValue } from './bd-table';
import { BdOptionTag } from './bd-tag';
import { BdThemeRoot } from './bd-theme-root';

export const LeadsPage = () => (
  <BdThemeRoot>
    <LeadLog />
  </BdThemeRoot>
);

const LeadLog = () => {
  const locale = useLocale();
  const { currentMemberId, isLoaded } = useBdMembers();

  if (!isLoaded) {
    return <BdSkeleton rows={12} rowHeight={41} />;
  }

  const renderDay = (instant: string | null) =>
    instant === null ? (
      <BdMutedValue>{t('None')}</BdMutedValue>
    ) : (
      formatInstantDay(instant, locale)
    );
  const getColumns = (): BdColumn<LeadLogItem>[] => [
    {
      key: 'shop',
      label: t('Merchant'),
      render: ({ entry, linkedContact }) =>
        linkedContact === null ? (
          (entry.shop ?? <BdMutedValue>{t('Not linked')}</BdMutedValue>)
        ) : (
          <LinkedContactCell linkedContact={linkedContact} />
        ),
    },
    {
      key: 'app',
      label: t('App'),
      width: 110,
      render: ({ entry }) =>
        entry.app ?? <BdMutedValue>{t('None')}</BdMutedValue>,
    },
    {
      key: 'status',
      label: t('Status'),
      width: 150,
      render: ({ entry }) => (
        <BdOptionTag options={LEAD_STATUS_OPTIONS} value={entry.status} />
      ),
    },
    {
      key: 'holder',
      label: t('Owner'),
      render: ({ entry }) =>
        entry.holderName ?? <BdMutedValue>{t('No owner')}</BdMutedValue>,
    },
    {
      key: 'lastContact',
      label: t('Last contact'),
      width: 130,
      render: ({ entry }) => renderDay(entry.lastContactAt),
    },
    {
      key: 'reachLater',
      label: t('Reach later'),
      width: 130,
      render: ({ entry }) =>
        entry.reachLaterUntil === null ? (
          <BdMutedValue>{t('None')}</BdMutedValue>
        ) : (
          formatDay(entry.reachLaterUntil, locale)
        ),
    },
    {
      key: 'claimed',
      label: t('Claimed'),
      width: 130,
      render: ({ entry }) => renderDay(entry.claimedAt),
    },
  ];

  return (
    <ActivityLogPage<LeadLogItem, LeadSegment>
      ariaLabel={t('Filter leads')}
      segments={[
        { value: 'mine', label: t('My open leads') },
        { value: 'open', label: t('Open') },
        { value: 'installed', label: t('Installed') },
        { value: 'closed', label: t('Closed') },
        { value: 'all', label: t('All') },
      ]}
      load={(options) =>
        fetchLeadLog(createBdClient(), { ...options, currentMemberId })
      }
      getColumns={getColumns}
      emptyText={t(
        'No lead yet. Leads appear here once the Lead Hub sync has run.',
      )}
    />
  );
};
