import { type ReactNode, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type ActivityLog } from '../../utils/fetch-activity-logs';
import { type LinkedContact } from '../../utils/linked-contact';
import { useBdMembers } from '../hooks/use-bd-members';
import { useIsMobile } from '../hooks/use-is-mobile';
import { useLoad } from '../hooks/use-load';
import {
  BdEmptyState,
  BdErrorState,
  BdSegments,
  BdSkeleton,
  BdToolbar,
} from './bd-layout';
import { type BdColumn, BdMutedValue, BdTable } from './bd-table';
import { BdAvatar } from './bd-tag';
import { BD_TOKENS, ELLIPSIS_STYLE, spacing } from './bd-theme';
import { ContactPanel } from './contact-panel';

const PAGE_SIZE = 50;

type LogItem = { entry: { id: string }; linkedContact: LinkedContact | null };

type ActivityLogPageProps<TItem extends LogItem, TSegment extends string> = {
  ariaLabel: string;
  segments: { value: TSegment; label: string }[];
  load: (options: {
    segment: TSegment;
    limit: number;
  }) => Promise<ActivityLog<TItem, TSegment>>;
  getColumns: (reload: () => void) => BdColumn<TItem>[];
  emptyText: ReactNode;
};

// The calls and the outreach log: segments, a table, and the partner or
// merchant of the row beside it.
export const ActivityLogPage = <
  TItem extends LogItem,
  TSegment extends string,
>({
  ariaLabel,
  segments,
  load,
  getColumns,
  emptyText,
}: ActivityLogPageProps<TItem, TSegment>) => {
  const isMobile = useIsMobile();
  const { currentMemberId } = useBdMembers();
  const [segment, setSegment] = useState<TSegment>(segments[0].value);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [openedItem, setOpenedItem] = useState<TItem | null>(null);
  const { result, errorMessage, reload, isLoadingNewKey } = useLoad(
    `${segment}:${limit}`,
    () => load({ segment, limit }),
    { shouldKeepPrevious: true },
  );
  const openedContact = openedItem?.linkedContact ?? null;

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
            ariaLabel={ariaLabel}
            value={segment}
            onChange={(value) => {
              setSegment(value);
              setLimit(PAGE_SIZE);
            }}
            segments={segments.map(({ value, label }) => ({
              value,
              label,
              count: result?.counts[value] ?? null,
            }))}
          />
        </BdToolbar>
        {errorMessage !== null && (
          <BdErrorState message={errorMessage} onRetry={reload} />
        )}
        {result === null && errorMessage === null && (
          <BdSkeleton rows={12} rowHeight={41} />
        )}
        {result !== null && result.items.length === 0 && !isLoadingNewKey && (
          <BdEmptyState>
            {Object.values(result.counts).every((count) => count === 0)
              ? emptyText
              : t('Nothing of this kind yet.')}
          </BdEmptyState>
        )}
        {result !== null && result.items.length > 0 && (
          <BdTable
            columns={getColumns(reload)}
            items={result.items}
            getKey={({ entry }) => entry.id}
            getLabel={({ linkedContact }) =>
              linkedContact?.name ?? t('Not linked')
            }
            selectedKey={openedItem?.entry.id ?? null}
            onOpen={setOpenedItem}
            totalCount={result.totalCount}
            onLoadMore={() => setLimit(limit + PAGE_SIZE)}
            isLoadingMore={isLoadingNewKey}
          />
        )}
      </div>
      {openedContact !== null && (
        <ContactPanel
          key={openedContact.id}
          linkedContact={openedContact}
          currentMemberId={currentMemberId}
          isFullWidth={isMobile}
          onClose={() => setOpenedItem(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
};

type LinkedContactCellProps = { linkedContact: LinkedContact | null };

export const LinkedContactCell = ({ linkedContact }: LinkedContactCellProps) =>
  linkedContact === null ? (
    <BdMutedValue>{t('Not linked')}</BdMutedValue>
  ) : (
    <span style={{ alignItems: 'center', display: 'flex', gap: spacing(2) }}>
      <BdAvatar name={linkedContact.name} />
      <span
        style={{
          ...ELLIPSIS_STYLE,
          fontWeight: BD_TOKENS.fontWeightMedium,
        }}
      >
        {linkedContact.name}
      </span>
      <BdMutedValue>
        {linkedContact.type === 'partner' ? t('Partner') : t('Merchant')}
      </BdMutedValue>
    </span>
  );
