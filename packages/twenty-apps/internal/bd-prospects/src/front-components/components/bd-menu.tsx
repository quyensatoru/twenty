import { type CSSProperties, type ReactNode, useId, useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconCheck, IconChevronDown, IconSearch } from 'twenty-ui/icon';

import { BdTextField } from './bd-text-field';
import {
  BD_TOKENS,
  ELLIPSIS_STYLE,
  readColorScale,
  spacing,
  THIN_SCROLLBAR_STYLE,
} from './bd-theme';

export type BdMenuOption = {
  value: string;
  label: string;
  color?: string;
  startElement?: ReactNode;
};

type BdMenuVariant = 'plain' | 'chip' | 'field';

type BdMenuProps = {
  value: string | null;
  options: readonly BdMenuOption[];
  onSelect: (value: string) => void;
  ariaLabel: string;
  children: ReactNode;
  variant?: BdMenuVariant;
  isActive?: boolean;
  isDisabled?: boolean;
  menuWidth?: number;
  width?: number | string;
};

const TRIGGER_HEIGHTS: Record<BdMenuVariant, number> = {
  plain: 24,
  chip: 24,
  field: 32,
};
const SEARCH_MINIMUM_OPTIONS = 9;

const getTriggerStyle = (
  variant: BdMenuVariant,
  isOpen: boolean,
  isHovered: boolean,
  isActive: boolean,
): CSSProperties =>
  variant === 'plain'
    ? {
        background: isOpen || isHovered ? BD_TOKENS.backgroundHover : 'none',
        border: 'none',
        padding: `0 ${spacing(1)}`,
      }
    : {
        background: isActive
          ? BD_TOKENS.backgroundSelected
          : isHovered
            ? BD_TOKENS.backgroundSecondary
            : BD_TOKENS.background,
        border: `1px solid ${isOpen || isActive ? BD_TOKENS.accent : BD_TOKENS.border}`,
        padding: `0 ${spacing(2)}`,
      };

// twenty-ui's Select opens through pointer handling the sandbox cannot proxy,
// so the list is drawn here and floats in a host overlay.
export const BdMenu = ({
  value,
  options,
  onSelect,
  ariaLabel,
  children,
  variant = 'field',
  isActive = false,
  isDisabled = false,
  menuWidth = 220,
  width,
}: BdMenuProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = useId();
  const hasSearch = options.length >= SEARCH_MINIMUM_OPTIONS;
  const visibleOptions = options.filter(({ label }) =>
    label.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const height = TRIGGER_HEIGHTS[variant];

  const open = () => {
    setSearch('');
    setActiveIndex(
      Math.max(
        0,
        options.findIndex((option) => option.value === value),
      ),
    );
    setIsOpen(true);
  };
  const choose = (option: BdMenuOption | undefined) => {
    if (option !== undefined) {
      setIsOpen(false);
      onSelect(option.value);
    }
  };

  return (
    <span
      // Menus sit inside clickable rows, and events of the floating list
      // bubble through React to the row.
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (!isOpen) {
          return;
        }

        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setActiveIndex(
            (current) =>
              (current +
                (event.key === 'ArrowDown' ? 1 : -1) +
                visibleOptions.length) %
              Math.max(1, visibleOptions.length),
          );
        } else if (event.key === 'Escape') {
          event.stopPropagation();
          setIsOpen(false);
        }
      }}
      style={{
        display: 'inline-flex',
        maxWidth: '100%',
        minWidth: 0,
        position: 'relative',
        width: width ?? (variant === 'field' ? '100%' : undefined),
      }}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-activedescendant={isOpen ? `${listId}-${activeIndex}` : undefined}
        title={ariaLabel}
        disabled={isDisabled}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={(event) => {
          if (!isOpen) {
            open();
          } else if (event.detail === 0) {
            choose(visibleOptions[activeIndex]);
          } else {
            setIsOpen(false);
          }
        }}
        style={{
          alignItems: 'center',
          borderRadius: BD_TOKENS.radiusSmall,
          boxSizing: 'border-box',
          color: isActive ? BD_TOKENS.accent : BD_TOKENS.textPrimary,
          cursor: isDisabled ? 'not-allowed' : 'pointer',
          display: 'inline-flex',
          fontFamily: BD_TOKENS.fontFamily,
          fontSize: BD_TOKENS.fontSizeMd,
          gap: spacing(1),
          height,
          justifyContent: 'space-between',
          maxWidth: '100%',
          minWidth: 0,
          opacity: isDisabled ? 0.5 : 1,
          textAlign: 'left',
          whiteSpace: 'nowrap',
          width: variant === 'field' ? '100%' : undefined,
          ...getTriggerStyle(variant, isOpen, isHovered, isActive),
        }}
      >
        <span style={{ ...ELLIPSIS_STYLE, display: 'inline-block' }}>
          {children}
        </span>
        <IconChevronDown size={14} color={BD_TOKENS.textTertiary} />
      </button>
      {isOpen && (
        <twenty-overlay offsetY={height + 4} onClose={() => setIsOpen(false)}>
          <div
            style={{
              background: BD_TOKENS.background,
              border: `1px solid ${BD_TOKENS.border}`,
              borderRadius: BD_TOKENS.radius,
              boxShadow: BD_TOKENS.shadow,
              boxSizing: 'border-box',
              fontFamily: BD_TOKENS.fontFamily,
              fontSize: BD_TOKENS.fontSizeMd,
              width: menuWidth,
            }}
          >
            {hasSearch && (
              <div
                style={{ borderBottom: `1px solid ${BD_TOKENS.borderLight}` }}
              >
                <BdTextField
                  isBare
                  shouldAutoFocus
                  type="search"
                  value={search}
                  ariaLabel={t('Search')}
                  placeholder={t('Search')}
                  startElement={<IconSearch size={14} />}
                  onChange={(nextSearch) => {
                    setSearch(nextSearch);
                    setActiveIndex(0);
                  }}
                  onEnter={() => choose(visibleOptions[activeIndex])}
                />
              </div>
            )}
            <div
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              style={{
                maxHeight: 288,
                overflowY: 'auto',
                padding: spacing(1),
                ...THIN_SCROLLBAR_STYLE,
              }}
            >
              {visibleOptions.length === 0 && (
                <div
                  style={{
                    color: BD_TOKENS.textTertiary,
                    padding: spacing(2),
                  }}
                >
                  {t('No match')}
                </div>
              )}
              {visibleOptions.map((option, index) => (
                <button
                  key={option.value}
                  id={`${listId}-${index}`}
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(option)}
                  style={{
                    alignItems: 'center',
                    background:
                      index === activeIndex
                        ? BD_TOKENS.backgroundHover
                        : 'transparent',
                    border: 'none',
                    borderRadius: BD_TOKENS.radiusSmall,
                    boxSizing: 'border-box',
                    color: BD_TOKENS.textPrimary,
                    cursor: 'pointer',
                    display: 'flex',
                    fontFamily: BD_TOKENS.fontFamily,
                    fontSize: BD_TOKENS.fontSizeMd,
                    gap: spacing(2),
                    height: 32,
                    padding: `0 ${spacing(2)}`,
                    textAlign: 'left',
                    width: '100%',
                  }}
                >
                  {option.startElement}
                  {option.color !== undefined && (
                    <span
                      aria-hidden="true"
                      style={{
                        background: readColorScale(option.color).solid,
                        borderRadius: '50%',
                        flexShrink: 0,
                        height: 8,
                        width: 8,
                      }}
                    />
                  )}
                  <span style={{ ...ELLIPSIS_STYLE, flex: 1 }}>
                    {option.label}
                  </span>
                  {option.value === value && (
                    <IconCheck size={14} color={BD_TOKENS.accent} />
                  )}
                </button>
              ))}
            </div>
          </div>
        </twenty-overlay>
      )}
    </span>
  );
};
