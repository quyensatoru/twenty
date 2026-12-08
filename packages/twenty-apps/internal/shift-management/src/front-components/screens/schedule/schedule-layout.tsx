import { type CSSProperties, type ReactNode } from 'react';

import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { type ScheduleTone } from './utils/schedule-view.util';

export const SCHEDULE_CARD_STYLE: CSSProperties = {
  background: SHIFT_TOKENS.background,
  border: `1px solid ${SHIFT_TOKENS.border}`,
  borderRadius: SHIFT_TOKENS.radius,
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
};

export const SCHEDULE_LABEL_STYLE: CSSProperties = {
  color: SHIFT_TOKENS.textSecondary,
  fontSize: 12,
  fontWeight: 500,
};

export const ScheduleProgressBar = ({
  percent,
  tone = 'accent',
}: {
  percent: number;
  tone?: 'accent' | 'red';
}) => (
  <div
    style={{
      background: SHIFT_TOKENS.backgroundTertiary,
      borderRadius: 3,
      height: 6,
    }}
  >
    <div
      style={{
        background: tone === 'red' ? SHIFT_TOKENS.red : SHIFT_TOKENS.accent,
        borderRadius: 3,
        height: 6,
        width: `${percent}%`,
      }}
    />
  </div>
);

// The design's cell palette; the tag variables keep it readable in dark mode.
export const SCHEDULE_TONE_STYLES: Record<
  ScheduleTone,
  { box: CSSProperties; text: string; dot: string }
> = {
  ok: {
    box: { background: 'var(--t-tag-background-green, #f4faf6)' },
    text: SHIFT_TOKENS.greenText,
    dot: SHIFT_TOKENS.green,
  },
  late: {
    box: { background: 'var(--t-tag-background-orange, #fff6eb)' },
    text: 'var(--t-tag-text-orange, #8f4300)',
    dot: SHIFT_TOKENS.orange,
  },
  miss: {
    box: { background: SHIFT_TOKENS.redSoft },
    text: SHIFT_TOKENS.redText,
    dot: SHIFT_TOKENS.red,
  },
  live: {
    box: {
      background: SHIFT_TOKENS.accentSoft,
      boxShadow: `inset 0 0 0 1px ${SHIFT_TOKENS.accent}`,
    },
    text: SHIFT_TOKENS.accent,
    dot: SHIFT_TOKENS.accent,
  },
  plan: {
    box: { background: SHIFT_TOKENS.backgroundTertiary },
    text: SHIFT_TOKENS.textSecondary,
    dot: SHIFT_TOKENS.gray,
  },
  empty: {
    box: {
      background: SHIFT_TOKENS.redSoft,
      border: `1px dashed ${SHIFT_TOKENS.red}`,
    },
    text: SHIFT_TOKENS.redText,
    dot: SHIFT_TOKENS.red,
  },
  optional: {
    box: {
      background: SHIFT_TOKENS.background,
      border: `1px dashed ${SHIFT_TOKENS.borderStrong}`,
    },
    text: SHIFT_TOKENS.textTertiary,
    dot: SHIFT_TOKENS.borderStrong,
  },
};

export const ScheduleDot = ({ color }: { color: string }) => (
  <span
    aria-hidden
    style={{
      background: color,
      borderRadius: '50%',
      flex: 'none',
      height: 8,
      width: 8,
    }}
  />
);

type ScheduleLinkButtonProps = { label: string; onClick: () => void };

export const ScheduleLinkButton = ({
  label,
  onClick,
}: ScheduleLinkButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      alignSelf: 'flex-start',
      background: 'none',
      border: 'none',
      color: SHIFT_TOKENS.accent,
      cursor: 'pointer',
      fontFamily: SHIFT_TOKENS.fontFamily,
      fontSize: 12,
      fontWeight: 500,
      padding: 0,
    }}
  >
    {label}
  </button>
);

type ScheduleBannerProps = {
  tone: 'red' | 'orange';
  icon: ReactNode;
  title: string;
  text: string;
  actions?: ReactNode;
};

export const ScheduleBanner = ({
  tone,
  icon,
  title,
  text,
  actions,
}: ScheduleBannerProps) => (
  <div
    role={tone === 'red' ? 'alert' : 'status'}
    style={{
      alignItems: 'center',
      background:
        tone === 'red' ? SHIFT_TOKENS.redSoft : SHIFT_TOKENS.backgroundOrange,
      borderRadius: SHIFT_TOKENS.radius,
      color:
        tone === 'red'
          ? SHIFT_TOKENS.redText
          : 'var(--t-tag-text-orange, #6b3300)',
      display: 'flex',
      flexWrap: 'wrap',
      gap: 10,
      padding: '10px 14px',
    }}
  >
    {icon}
    <span style={{ fontWeight: 600 }}>{title}</span>
    <span style={{ flex: '1 1 320px', minWidth: 0 }}>{text}</span>
    {actions === undefined ? null : (
      <div key="actions" style={{ display: 'flex', gap: 8 }}>
        {actions}
      </div>
    )}
  </div>
);
