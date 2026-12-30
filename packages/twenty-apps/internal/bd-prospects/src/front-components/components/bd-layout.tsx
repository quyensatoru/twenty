import { type ReactNode, useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconX } from 'twenty-ui/icon';
import { Banner } from 'twenty-ui/primitives/feedback';

import { BdButton } from './bd-button';
import {
  BD_TOKENS,
  ELLIPSIS_STYLE,
  spacing,
  THIN_SCROLLBAR_STYLE,
} from './bd-theme';

type BdToolbarProps = { children: ReactNode; actions?: ReactNode };

export const BdToolbar = ({ children, actions }: BdToolbarProps) => (
  <header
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
    {children}
    {actions !== undefined && (
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: spacing(2),
          marginLeft: 'auto',
        }}
      >
        {actions}
      </div>
    )}
  </header>
);

type BdSegmentsProps<TValue extends string> = {
  value: TValue;
  segments: { value: TValue; label: string; count?: number | null }[];
  onChange: (value: TValue) => void;
  ariaLabel: string;
  size?: 'small' | 'medium';
};

export const BdSegments = <TValue extends string>({
  value,
  segments,
  onChange,
  ariaLabel,
  size = 'medium',
}: BdSegmentsProps<TValue>) => {
  const [hoveredValue, setHoveredValue] = useState<TValue | null>(null);

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      style={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}
    >
      {segments.map((segment) => {
        const isSelected = segment.value === value;

        return (
          <button
            key={segment.value}
            type="button"
            aria-pressed={isSelected}
            onMouseEnter={() => setHoveredValue(segment.value)}
            onMouseLeave={() => setHoveredValue(null)}
            onClick={() => onChange(segment.value)}
            style={{
              background: isSelected
                ? BD_TOKENS.backgroundTertiary
                : hoveredValue === segment.value
                  ? BD_TOKENS.backgroundHover
                  : 'transparent',
              border: 'none',
              borderRadius: BD_TOKENS.radiusSmall,
              color: isSelected
                ? BD_TOKENS.textPrimary
                : BD_TOKENS.textSecondary,
              cursor: 'pointer',
              fontFamily: BD_TOKENS.fontFamily,
              fontSize: BD_TOKENS.fontSizeMd,
              fontWeight: BD_TOKENS.fontWeightMedium,
              height: size === 'small' ? 24 : 28,
              padding: `0 ${spacing(2)}`,
              whiteSpace: 'nowrap',
            }}
          >
            {segment.label}
            {typeof segment.count === 'number' && (
              <span
                style={{
                  color: BD_TOKENS.textTertiary,
                  fontWeight: 400,
                  marginLeft: 4,
                }}
              >
                {segment.count.toLocaleString()}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

type BdSectionProps = {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  isLast?: boolean;
};

export const BdSection = ({
  title,
  action,
  children,
  isLast = false,
}: BdSectionProps) => (
  <section
    aria-label={title}
    style={{
      borderBottom: isLast ? 'none' : `1px solid ${BD_TOKENS.borderLight}`,
      marginBottom: spacing(3),
      minWidth: 0,
      paddingBottom: spacing(3),
    }}
  >
    <div
      style={{
        alignItems: 'center',
        display: 'flex',
        gap: spacing(2),
        justifyContent: 'space-between',
        marginBottom: spacing(1),
        minHeight: 24,
      }}
    >
      <BdHeading>{title}</BdHeading>
      {action}
    </div>
    {children}
  </section>
);

export const BdHeading = ({ children }: { children: ReactNode }) => (
  <h3
    style={{
      fontSize: BD_TOKENS.fontSizeMd,
      fontWeight: BD_TOKENS.fontWeightSemiBold,
      margin: 0,
    }}
  >
    {children}
  </h3>
);

type BdEmptyStateProps = { children: ReactNode; action?: ReactNode };

export const BdEmptyState = ({ children, action }: BdEmptyStateProps) => (
  <div
    style={{
      alignItems: 'center',
      color: BD_TOKENS.textTertiary,
      display: 'flex',
      flexDirection: 'column',
      gap: spacing(3),
      padding: `${spacing(10)} ${spacing(4)}`,
      textAlign: 'center',
    }}
  >
    <span style={{ maxWidth: 420 }}>{children}</span>
    {action}
  </div>
);

type BdErrorStateProps = { message: string; onRetry: () => void };

export const BdErrorState = ({ message, onRetry }: BdErrorStateProps) => (
  <div role="alert" style={{ padding: spacing(4) }}>
    <Banner color="red" variant="soft">
      <span
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: spacing(2),
        }}
      >
        {message}
        <BdButton variant="outline" color="neutral" size="sm" onClick={onRetry}>
          {t('Try again')}
        </BdButton>
      </span>
    </Banner>
  </div>
);

const SKELETON_WIDTHS = ['72%', '90%', '58%', '81%', '66%', '87%'];

type BdSkeletonProps = { rows?: number; rowHeight?: number };

export const BdSkeleton = ({ rows = 6, rowHeight = 40 }: BdSkeletonProps) => (
  <div role="status" aria-label={t('Loading')}>
    {Array.from({ length: rows }, (_, index) => (
      <div
        key={index}
        style={{
          alignItems: 'center',
          display: 'flex',
          height: rowHeight,
          padding: `0 ${spacing(3)}`,
        }}
      >
        <span
          style={{
            background: BD_TOKENS.backgroundTertiary,
            borderRadius: BD_TOKENS.radiusSmall,
            height: 12,
            width: SKELETON_WIDTHS[index % SKELETON_WIDTHS.length],
          }}
        />
      </div>
    ))}
  </div>
);

type BdSidePanelProps = {
  title: ReactNode;
  ariaLabel: string;
  onClose: () => void;
  footer?: ReactNode;
  isFullWidth: boolean;
  children: ReactNode;
};

const SIDE_PANEL_WIDTH = 380;

// Docked like Twenty's own side panel, so the list keeps its scroll position
// and filters while it is open. It covers the list on a phone.
export const BdSidePanel = ({
  title,
  ariaLabel,
  onClose,
  footer,
  isFullWidth,
  children,
}: BdSidePanelProps) => (
  <aside
    aria-label={ariaLabel}
    onKeyDown={(event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    }}
    style={{
      background: BD_TOKENS.background,
      borderLeft: isFullWidth ? 'none' : `1px solid ${BD_TOKENS.border}`,
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      minHeight: 0,
      ...(isFullWidth
        ? { inset: 0, position: 'absolute', zIndex: 3 }
        : { height: '100%', width: SIDE_PANEL_WIDTH }),
    }}
  >
    <header
      style={{
        alignItems: 'center',
        borderBottom: `1px solid ${BD_TOKENS.borderLight}`,
        display: 'flex',
        flexShrink: 0,
        gap: spacing(2),
        height: 48,
        padding: `0 ${spacing(2)} 0 ${spacing(4)}`,
      }}
    >
      <span
        style={{
          ...ELLIPSIS_STYLE,
          alignItems: 'center',
          display: 'flex',
          flex: 1,
          fontWeight: BD_TOKENS.fontWeightSemiBold,
          gap: spacing(2),
        }}
      >
        {title}
      </span>
      <BdButton
        variant="ghost"
        color="neutral"
        size="sm"
        aria-label={t('Close')}
        startIcon={<IconX size={16} />}
        onClick={onClose}
      />
    </header>
    <div
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        padding: spacing(4),
        ...THIN_SCROLLBAR_STYLE,
      }}
    >
      {children}
    </div>
    {footer !== undefined && (
      <footer
        style={{
          alignItems: 'center',
          borderTop: `1px solid ${BD_TOKENS.borderLight}`,
          display: 'flex',
          flexShrink: 0,
          flexWrap: 'wrap',
          gap: spacing(2),
          padding: `${spacing(2)} ${spacing(3)}`,
        }}
      >
        {footer}
      </footer>
    )}
  </aside>
);
