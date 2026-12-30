import { useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import { IconPlus, IconSearch } from 'twenty-ui/icon';

import {
  PARTNER_STATUS_OPTIONS,
  PARTNER_TYPE_OPTIONS,
} from '../../constants/partner-options';
import { UPSELL_DEAL_STAGE_OPTIONS } from '../../constants/pipeline-stages';
import { SHOPIFY_PLAN_OPTIONS } from '../../constants/shopify-plans';
import {
  type BdContactType,
  getFollowUpDay,
  getLastContactAt,
} from '../../utils/bd-contact';
import { toCalendarDay } from '../../utils/calendar-day';
import {
  CONTACT_SEGMENTS,
  type ContactListFilters,
  type ContactSegment,
  type ContactSort,
  type ContactSortKey,
  DEFAULT_CONTACT_FILTERS,
} from '../../utils/contact-list-query';
import {
  type ContactListItem,
  fetchContactList,
} from '../../utils/fetch-contact-list';
import { type LinkedContact } from '../../utils/linked-contact';
import { useBdMembers } from '../hooks/use-bd-members';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useIsMobile } from '../hooks/use-is-mobile';
import { useLoad } from '../hooks/use-load';
import { createBdClient } from '../utils/bd-client';
import { formatInstantDay } from '../utils/format-date';
import { BdButton } from './bd-button';
import { AddContactPanel } from './add-contact-panel';
import {
  BdEmptyState,
  BdErrorState,
  BdSegments,
  BdSkeleton,
  BdToolbar,
} from './bd-layout';
import { type BdColumn, BdMutedValue, BdTable } from './bd-table';
import { BdAvatar, BdOptionTag } from './bd-tag';
import { BdTextField } from './bd-text-field';
import { BdThemeRoot } from './bd-theme-root';
import { BD_TOKENS, ELLIPSIS_STYLE, spacing } from './bd-theme';
import { ContactListFilterMenus } from './contact-list-filters';
import { ContactPanel } from './contact-panel';
import { FollowUpDate } from './follow-up-date';
import { OutreachDots } from './outreach-dots';

const PAGE_SIZE = 50;
const SEARCH_DELAY_MS = 300;

const SEGMENT_LABELS: Record<ContactSegment, string> = {
  all: 'All',
  due: 'Due now',
  replied: 'Replied',
  noReply: 'No reply',
  bounced: 'Bounced',
};

type Panel = { kind: 'contact'; contact: LinkedContact } | { kind: 'add' };

type ContactListPageProps = { type: BdContactType };

export const ContactListPage = ({ type }: ContactListPageProps) => (
  <BdThemeRoot>
    <ContactList type={type} />
  </BdThemeRoot>
);

const ContactList = ({ type }: ContactListPageProps) => {
  const isMobile = useIsMobile();
  const { members, currentMemberId, isLoaded } = useBdMembers();
  const [segment, setSegment] = useState<ContactSegment>('all');
  const [filters, setFilters] = useState<ContactListFilters>(
    DEFAULT_CONTACT_FILTERS,
  );
  const [sort, setSort] = useState<ContactSort>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [panel, setPanel] = useState<Panel | null>(null);
  const search = useDebouncedValue(filters.search, SEARCH_DELAY_MS);
  const query = {
    segment,
    filters: { ...filters, search },
    sort,
    limit,
    today: toCalendarDay(new Date()),
  };
  const { result, errorMessage, reload, isLoadingNewKey } = useLoad(
    JSON.stringify(query),
    () => fetchContactList(createBdClient(), type, query),
    { shouldKeepPrevious: true },
  );
  const columns = useContactColumns(type, sort, (key) => {
    setSort((current) => {
      if (current?.key !== key) {
        return { key, isDescending: false };
      }

      return current.isDescending ? null : { key, isDescending: true };
    });
  });

  const isFiltered =
    search.trim() !== '' ||
    segment !== 'all' ||
    Object.entries(filters).some(
      ([key, value]) =>
        key !== 'search' &&
        value !== DEFAULT_CONTACT_FILTERS[key as keyof ContactListFilters],
    );
  const changeFilters = (change: Partial<ContactListFilters>) => {
    setFilters((current) => ({ ...current, ...change }));
    setLimit(PAGE_SIZE);
  };
  const isPartner = type === 'partner';
  const searchLabel = isPartner ? t('Search partners') : t('Search merchants');
  const addLabel = isPartner ? t('Add partner') : t('Add merchant');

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
        <BdToolbar
          actions={
            <>
              <BdTextField
                type="search"
                width={200}
                value={filters.search}
                ariaLabel={searchLabel}
                placeholder={searchLabel}
                startElement={<IconSearch size={14} />}
                onChange={(value) => changeFilters({ search: value })}
              />
              <BdButton
                variant="solid"
                color="accent"
                startIcon={<IconPlus size={16} />}
                disabled={!isLoaded}
                onClick={() => setPanel({ kind: 'add' })}
              >
                {addLabel}
              </BdButton>
            </>
          }
        >
          <BdSegments
            ariaLabel={t('Outreach state')}
            value={segment}
            onChange={(value) => {
              setSegment(value);
              setLimit(PAGE_SIZE);
            }}
            segments={CONTACT_SEGMENTS.map((value) => ({
              value,
              label: t(SEGMENT_LABELS[value]),
              count: result?.counts[value] ?? null,
            }))}
          />
        </BdToolbar>
        <div
          style={{
            alignItems: 'center',
            borderBottom: `1px solid ${BD_TOKENS.borderLight}`,
            display: 'flex',
            flexShrink: 0,
            flexWrap: 'wrap',
            gap: spacing(2),
            padding: `${spacing(2)} ${spacing(3)}`,
          }}
        >
          <ContactListFilterMenus
            type={type}
            filters={filters}
            members={members}
            onChange={changeFilters}
          />
          {isFiltered && (
            <BdButton
              variant="ghost"
              color="neutral"
              size="sm"
              onClick={() => {
                setSegment('all');
                changeFilters(DEFAULT_CONTACT_FILTERS);
              }}
            >
              {t('Clear filters')}
            </BdButton>
          )}
        </div>
        {errorMessage !== null && (
          <BdErrorState message={errorMessage} onRetry={reload} />
        )}
        {result === null && errorMessage === null && (
          <BdSkeleton rows={12} rowHeight={41} />
        )}
        {result !== null && result.items.length === 0 && !isLoadingNewKey && (
          <BdEmptyState>
            {isFiltered
              ? t('Nothing matches. Clear the filters or try another search.')
              : isPartner
                ? t('No partner yet. Add one, or import the sheet from More.')
                : t(
                    'No Advanced or Plus merchant yet. The nightly sync adds them, or pick another plan.',
                  )}
          </BdEmptyState>
        )}
        {result !== null && result.items.length > 0 && (
          <BdTable
            columns={columns}
            items={result.items}
            getKey={({ contact }) => contact.id}
            getLabel={({ contact }) => contact.name}
            selectedKey={panel?.kind === 'contact' ? panel.contact.id : null}
            onOpen={({ contact: { id, name } }) =>
              setPanel({ kind: 'contact', contact: { type, id, name } })
            }
            totalCount={result.totalCount}
            onLoadMore={() => setLimit(limit + PAGE_SIZE)}
            isLoadingMore={isLoadingNewKey}
          />
        )}
      </div>
      {panel?.kind === 'contact' && (
        <ContactPanel
          key={panel.contact.id}
          linkedContact={panel.contact}
          currentMemberId={currentMemberId}
          isFullWidth={isMobile}
          onClose={() => setPanel(null)}
          onChanged={reload}
        />
      )}
      {panel?.kind === 'add' && (
        <AddContactPanel
          type={type}
          members={members}
          currentMemberId={currentMemberId}
          isFullWidth={isMobile}
          onClose={() => setPanel(null)}
          onAdded={(contact) => {
            setPanel({ kind: 'contact', contact });
            reload();
          }}
        />
      )}
    </div>
  );
};

const useContactColumns = (
  type: BdContactType,
  sort: ContactSort,
  onSort: (key: ContactSortKey) => void,
): BdColumn<ContactListItem>[] => {
  const locale = useLocale();
  const getSort = (key: ContactSortKey) => ({
    isActive: sort?.key === key,
    isDescending: sort?.isDescending ?? false,
    onSort: () => onSort(key),
  });
  const name: BdColumn<ContactListItem> = {
    key: 'name',
    label: type === 'partner' ? t('Company') : t('Merchant'),
    sort: getSort('name'),
    render: ({ contact }) => (
      <span
        style={{
          alignItems: 'center',
          display: 'flex',
          fontWeight: BD_TOKENS.fontWeightMedium,
          gap: spacing(2),
        }}
      >
        <BdAvatar name={contact.name} />
        <span style={ELLIPSIS_STYLE}>{contact.name}</span>
      </span>
    ),
  };
  const outreach: BdColumn<ContactListItem>[] = [
    {
      key: 'outreach',
      label: t('Outreach'),
      render: ({ recentKinds }) => <OutreachDots kinds={recentKinds} />,
    },
    {
      key: 'lastContact',
      label: t('Last contact'),
      sort: getSort('lastEmailedAt'),
      render: ({ contact }) => {
        const lastContactAt = getLastContactAt(contact);

        return lastContactAt === null ? (
          <BdMutedValue>{t('Never')}</BdMutedValue>
        ) : (
          formatInstantDay(lastContactAt, locale)
        );
      },
    },
    {
      key: 'followUp',
      label: t('Follow-up'),
      // Kept on the deals for a merchant, which the list cannot sort by.
      sort: type === 'partner' ? getSort('nextFollowUpAt') : undefined,
      render: ({ contact }) => <FollowUpDate day={getFollowUpDay(contact)} />,
    },
  ];
  const owner: BdColumn<ContactListItem> = {
    key: 'owner',
    label: t('Owner'),
    render: ({ contact }) =>
      contact.ownerName ?? <BdMutedValue>{t('No owner')}</BdMutedValue>,
  };

  if (type === 'partner') {
    return [
      name,
      {
        key: 'status',
        label: t('Status'),
        render: ({ contact }) =>
          contact.type === 'partner' && (
            <BdOptionTag
              options={PARTNER_STATUS_OPTIONS}
              value={contact.status}
            />
          ),
      },
      ...outreach,
      {
        key: 'type',
        label: t('Type'),
        render: ({ contact }) =>
          contact.type === 'partner' && (
            <BdOptionTag
              options={PARTNER_TYPE_OPTIONS}
              value={contact.partnerType}
            />
          ),
      },
      {
        key: 'contact',
        label: t('Contact'),
        render: ({ contact }) =>
          (contact.type === 'partner' ? contact.contactName : null) ??
          contact.email ?? <BdMutedValue>{t('Not set')}</BdMutedValue>,
      },
      owner,
    ];
  }

  return [
    name,
    {
      key: 'plan',
      label: t('Plan'),
      render: ({ contact }) =>
        contact.type === 'prospect' && (
          <BdOptionTag
            options={SHOPIFY_PLAN_OPTIONS}
            value={contact.shopifyPlan}
          />
        ),
    },
    {
      key: 'deals',
      label: t('Deals'),
      render: ({ contact }) =>
        contact.type === 'prospect' && contact.deals.length > 0 ? (
          <span style={{ display: 'inline-flex', gap: spacing(1) }}>
            {contact.deals.map(({ id, stage, appName }) => (
              <BdOptionTag
                key={id}
                options={UPSELL_DEAL_STAGE_OPTIONS}
                value={stage}
                prefix={appName ?? undefined}
              />
            ))}
          </span>
        ) : (
          <BdMutedValue>{t('No deal yet')}</BdMutedValue>
        ),
    },
    ...outreach,
    {
      key: 'apps',
      label: t('Our apps'),
      render: ({ contact }) =>
        contact.type === 'prospect' && contact.ourApps.length > 0 ? (
          contact.ourApps.join(', ')
        ) : (
          <BdMutedValue>{t('None')}</BdMutedValue>
        ),
    },
    owner,
  ];
};
