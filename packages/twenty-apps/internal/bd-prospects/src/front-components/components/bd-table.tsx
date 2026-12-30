import { type CSSProperties, type ReactNode, useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconArrowDown, IconArrowUp } from 'twenty-ui/icon';

import { BdButton } from './bd-button';
import { BD_TOKENS, spacing, THIN_SCROLLBAR_STYLE } from './bd-theme';

export type BdColumn<TItem> = {
  key: string;
  label: string;
  render: (item: TItem) => ReactNode;
  width?: number;
  // Called with the direction to sort in.
  sort?: {
    isActive: boolean;
    isDescending: boolean;
    onSort: () => void;
  };
};

type BdTableProps<TItem> = {
  columns: BdColumn<TItem>[];
  items: TItem[];
  getKey: (item: TItem) => string;
  getLabel: (item: TItem) => string;
  selectedKey: string | null;
  onOpen: (item: TItem) => void;
  totalCount: number;
  onLoadMore: () => void;
  isLoadingMore: boolean;
};

const CELL_STYLE: CSSProperties = {
  borderBottom: `1px solid ${BD_TOKENS.borderLight}`,
  height: 40,
  maxWidth: 280,
  overflow: 'hidden',
  padding: `0 ${spacing(3)}`,
  textAlign: 'left',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

export const BdTable = <TItem,>({
  columns,
  items,
  getKey,
  getLabel,
  selectedKey,
  onOpen,
  totalCount,
  onLoadMore,
  isLoadingMore,
}: BdTableProps<TItem>) => (
  <div
    style={{
      flex: 1,
      minHeight: 0,
      minWidth: 0,
      overflow: 'auto',
      ...THIN_SCROLLBAR_STYLE,
    }}
  >
    <table
      style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%' }}
    >
      <thead>
        <tr>
          {columns.map(({ key, label, sort, width }) => (
            <th
              key={key}
              scope="col"
              aria-sort={
                sort?.isActive === true
                  ? sort.isDescending
                    ? 'descending'
                    : 'ascending'
                  : undefined
              }
              style={{
                ...CELL_STYLE,
                background: BD_TOKENS.background,
                color: BD_TOKENS.textTertiary,
                fontWeight: BD_TOKENS.fontWeightMedium,
                height: 32,
                position: 'sticky',
                top: 0,
                width,
                zIndex: 1,
              }}
            >
              {sort === undefined ? (
                label
              ) : (
                <button
                  type="button"
                  title={t('Sort by {column}', { column: label })}
                  onClick={sort.onSort}
                  style={{
                    alignItems: 'center',
                    background: 'none',
                    border: 'none',
                    color: sort.isActive ? BD_TOKENS.textPrimary : 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    fontFamily: BD_TOKENS.fontFamily,
                    fontSize: BD_TOKENS.fontSizeMd,
                    fontWeight: BD_TOKENS.fontWeightMedium,
                    gap: spacing(1),
                    padding: 0,
                  }}
                >
                  {label}
                  {sort.isActive &&
                    (sort.isDescending ? (
                      <IconArrowDown size={12} />
                    ) : (
                      <IconArrowUp size={12} />
                    ))}
                </button>
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <BdTableRow
            key={getKey(item)}
            columns={columns}
            item={item}
            label={getLabel(item)}
            isSelected={getKey(item) === selectedKey}
            onOpen={() => onOpen(item)}
          />
        ))}
      </tbody>
    </table>
    {items.length > 0 && (
      <div
        style={{
          alignItems: 'center',
          color: BD_TOKENS.textTertiary,
          display: 'flex',
          gap: spacing(3),
          padding: spacing(3),
        }}
      >
        {t('{shown} of {total}', {
          shown: items.length.toLocaleString(),
          total: totalCount.toLocaleString(),
        })}
        {items.length < totalCount && (
          <BdButton
            variant="outline"
            color="neutral"
            size="sm"
            loading={isLoadingMore}
            disabled={isLoadingMore}
            onClick={onLoadMore}
          >
            {t('Load more')}
          </BdButton>
        )}
      </div>
    )}
  </div>
);

type BdTableRowProps<TItem> = {
  columns: BdColumn<TItem>[];
  item: TItem;
  label: string;
  isSelected: boolean;
  onOpen: () => void;
};

const BdTableRow = <TItem,>({
  columns,
  item,
  label,
  isSelected,
  onOpen,
}: BdTableRowProps<TItem>) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <tr
      tabIndex={0}
      aria-label={label}
      aria-selected={isSelected}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) {
          onOpen();
        }
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        background: isSelected
          ? BD_TOKENS.backgroundSelected
          : isHovered
            ? BD_TOKENS.backgroundSecondary
            : undefined,
        cursor: 'pointer',
      }}
    >
      {columns.map(({ key, render }) => (
        <td key={key} style={CELL_STYLE}>
          {render(item)}
        </td>
      ))}
    </tr>
  );
};

export const BdMutedValue = ({ children }: { children: ReactNode }) => (
  <span style={{ color: BD_TOKENS.textTertiary }}>{children}</span>
);
