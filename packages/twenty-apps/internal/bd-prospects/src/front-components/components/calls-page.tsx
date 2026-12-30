import { t, useLocale } from 'twenty-sdk/front-component';
import { IconExternalLink } from 'twenty-ui/icon';

import { CALL_STATUS_OPTIONS } from '../../constants/call-options';
import {
  type CallLogItem,
  type CallSegment,
  fetchCallLog,
} from '../../utils/fetch-activity-logs';
import { updateCall } from '../../utils/save-contact-changes';
import { useSave } from '../hooks/use-save';
import { createBdClient } from '../utils/bd-client';
import { formatInstant } from '../utils/format-date';
import { ActivityLogPage, LinkedContactCell } from './activity-log-page';
import { BdLink } from './bd-link';
import { BdMenu } from './bd-menu';
import { type BdColumn, BdMutedValue } from './bd-table';
import { BdOptionTag } from './bd-tag';
import { BdThemeRoot } from './bd-theme-root';

export const CallsPage = () => (
  <BdThemeRoot>
    <CallLog />
  </BdThemeRoot>
);

const CallLog = () => {
  const locale = useLocale();
  const { save } = useSave();
  const setStatus = async (
    callId: string,
    status: string,
    reload: () => void,
  ) => {
    if (
      await save(
        () => updateCall(createBdClient(), callId, { status }),
        t('Call updated'),
      )
    ) {
      reload();
    }
  };
  const getColumns = (reload: () => void): BdColumn<CallLogItem>[] => [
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
      render: ({ linkedContact, guest }) =>
        linkedContact === null && guest !== null ? (
          <BdMutedValue>{guest}</BdMutedValue>
        ) : (
          <LinkedContactCell linkedContact={linkedContact} />
        ),
    },
    {
      key: 'status',
      label: t('Status'),
      render: ({ entry }) => (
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
          onSelect={(status) => void setStatus(entry.id, status, reload)}
        >
          <BdOptionTag options={CALL_STATUS_OPTIONS} value={entry.status} />
        </BdMenu>
      ),
    },
    {
      key: 'summary',
      label: t('Summary'),
      render: ({ entry }) =>
        entry.summary === '' ? (
          <BdMutedValue>{t('None')}</BdMutedValue>
        ) : (
          <span title={entry.summary}>{entry.summary}</span>
        ),
    },
    {
      key: 'nextStep',
      label: t('Next step'),
      render: ({ entry }) =>
        entry.nextStep === '' ? (
          <BdMutedValue>{t('None')}</BdMutedValue>
        ) : (
          <span title={entry.nextStep}>{entry.nextStep}</span>
        ),
    },
    {
      key: 'owner',
      label: t('Owner'),
      render: ({ ownerName }) =>
        ownerName ?? <BdMutedValue>{t('No owner')}</BdMutedValue>,
    },
    {
      key: 'source',
      label: t('Source'),
      width: 120,
      render: ({ leadHubUrl }) =>
        leadHubUrl === null ? (
          <BdMutedValue>{t('Logged in CRM')}</BdMutedValue>
        ) : (
          <BdLink href={leadHubUrl} icon={<IconExternalLink size={14} />}>
            {t('Lead Hub')}
          </BdLink>
        ),
    },
  ];

  return (
    <ActivityLogPage<CallLogItem, CallSegment>
      ariaLabel={t('Filter calls')}
      segments={[
        { value: 'upcoming', label: t('Upcoming') },
        { value: 'needsOutcome', label: t('Needs an outcome') },
        { value: 'held', label: t('Held') },
        { value: 'noShow', label: t('No show') },
        { value: 'all', label: t('All') },
      ]}
      load={(options) =>
        fetchCallLog(createBdClient(), { ...options, now: new Date() })
      }
      getColumns={getColumns}
      emptyText={t(
        'No call yet. Open a partner or a merchant and press Log call to plan or record one.',
      )}
    />
  );
};
