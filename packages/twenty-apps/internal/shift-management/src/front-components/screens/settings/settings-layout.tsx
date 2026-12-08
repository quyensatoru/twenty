import { type CSSProperties, type ReactNode } from 'react';
import { IconAlertTriangle } from 'twenty-ui/icon';

import { SHIFT_TOKENS } from '../../components/shift-tokens';

type SettingsSectionProps = {
  title: string;
  note?: string;
  actions?: ReactNode;
  children: ReactNode;
};

// One block of the design's right column: heading row, then its card.
export const SettingsSection = ({
  title,
  note,
  actions,
  children,
}: SettingsSectionProps) => (
  <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div
      style={{
        alignItems: 'center',
        display: 'flex',
        flexWrap: 'wrap',
        gap: 12,
        minHeight: 32,
      }}
    >
      <h2 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>{title}</h2>
      {note === undefined ? null : (
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {note}
        </span>
      )}
      <div style={{ flex: 1 }} />
      {actions}
    </div>
    {children}
  </section>
);

export const SettingsCard = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: CSSProperties;
}) => (
  <div
    style={{
      background: SHIFT_TOKENS.background,
      border: `1px solid ${SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radius,
      ...style,
    }}
  >
    {children}
  </div>
);

type SettingsTableProps = {
  headers: string[];
  minWidth: number;
  children: ReactNode;
};

export const SettingsTable = ({
  headers,
  minWidth,
  children,
}: SettingsTableProps) => (
  <SettingsCard style={{ overflowX: 'auto' }}>
    <table style={{ borderCollapse: 'collapse', minWidth, width: '100%' }}>
      <thead>
        <tr>
          {headers.map((header, index) => (
            <th
              key={`${index}-${header}`}
              style={{
                background: SHIFT_TOKENS.backgroundSecondary,
                borderBottom: `1px solid ${SHIFT_TOKENS.border}`,
                color: SHIFT_TOKENS.textSecondary,
                fontSize: 12,
                fontWeight: 500,
                padding: '8px 12px',
                textAlign: 'left',
                whiteSpace: 'nowrap',
              }}
            >
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </SettingsCard>
);

type SettingsCellProps = {
  children?: ReactNode;
  colSpan?: number;
  style?: CSSProperties;
};

export const SettingsCell = ({
  children,
  colSpan,
  style,
}: SettingsCellProps) => (
  <td
    colSpan={colSpan}
    style={{
      borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
      fontSize: 13,
      padding: '8px 12px',
      verticalAlign: 'middle',
      whiteSpace: 'nowrap',
      ...style,
    }}
  >
    {children}
  </td>
);

export const SETTINGS_MONO_STYLE: CSSProperties = {
  fontFamily: 'ui-monospace, Menlo, monospace',
  fontSize: 12,
};

type SettingsWarningProps = { text: string; tone?: 'orange' | 'red' };

export const SettingsWarning = ({
  text,
  tone = 'orange',
}: SettingsWarningProps) => (
  <span
    style={{
      alignItems: 'center',
      color: tone === 'red' ? SHIFT_TOKENS.redText : SHIFT_TOKENS.orange,
      display: 'inline-flex',
      gap: 4,
    }}
  >
    <IconAlertTriangle size={14} />
    {text}
  </span>
);

export const SettingsEmptyRow = ({
  colSpan,
  text,
}: {
  colSpan: number;
  text: string;
}) => (
  <tr>
    <SettingsCell
      colSpan={colSpan}
      style={{
        color: SHIFT_TOKENS.textSecondary,
        padding: '20px 12px',
        textAlign: 'center',
        whiteSpace: 'normal',
      }}
    >
      {text}
    </SettingsCell>
  </tr>
);

export const SettingsFormError = ({ text }: { text: string }) => (
  <p
    role="alert"
    style={{ color: SHIFT_TOKENS.textDanger, fontSize: 12, margin: 0 }}
  >
    {text}
  </p>
);
