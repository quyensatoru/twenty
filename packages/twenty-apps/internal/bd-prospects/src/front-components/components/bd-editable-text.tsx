import { type ReactNode, useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { BdTextField } from './bd-text-field';
import { BD_TOKENS, ELLIPSIS_STYLE, spacing } from './bd-theme';

type BdDetailRowProps = {
  icon: ReactNode;
  label: string;
  children: ReactNode;
};

export const BdDetailRow = ({ icon, label, children }: BdDetailRowProps) => (
  <div
    style={{
      alignItems: 'center',
      display: 'grid',
      gap: spacing(2),
      gridTemplateColumns: '132px minmax(0, 1fr)',
      minHeight: 28,
    }}
  >
    <span
      style={{
        alignItems: 'center',
        color: BD_TOKENS.textTertiary,
        display: 'flex',
        gap: spacing(1),
        minWidth: 0,
      }}
    >
      {icon}
      <span title={label} style={ELLIPSIS_STYLE}>
        {label}
      </span>
    </span>
    <span style={{ display: 'flex', minWidth: 0 }}>{children}</span>
  </div>
);

// Same inset as an editable value, so both kinds line up in a column.
export const BdStaticValue = ({ children }: { children: ReactNode }) => (
  <span style={{ ...ELLIPSIS_STYLE, padding: `0 ${spacing(1)}` }}>
    {children}
  </span>
);

type BdEditableTextProps = {
  value: string | null;
  label: string;
  onSave: (value: string) => Promise<unknown>;
  validate?: (value: string) => string | null;
  formatValue?: (value: string) => string;
};

export const BdEditableText = ({
  value,
  label,
  onSave,
  validate,
  formatValue = (current) => current,
}: BdEditableTextProps) => {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  // Enter saves and removes the field, which then blurs: one edit, one save.
  const isDoneRef = useRef(false);

  const close = () => {
    isDoneRef.current = true;
    setDraft(null);
    setError(null);
  };
  const commit = (rawValue: string) => {
    if (isDoneRef.current) {
      return;
    }

    const nextValue = rawValue.trim();

    if (nextValue === (value ?? '')) {
      close();

      return;
    }

    const problem = validate?.(nextValue) ?? null;

    if (problem !== null) {
      setError(problem);

      return;
    }

    close();
    void onSave(nextValue);
  };

  if (draft !== null) {
    return (
      <span style={{ flex: 1, minWidth: 0 }}>
        <BdTextField
          shouldAutoFocus
          height={28}
          value={draft}
          ariaLabel={label}
          hasError={error !== null}
          onChange={(nextDraft) => {
            setDraft(nextDraft);
            setError(null);
          }}
          onEnter={commit}
          onBlur={commit}
          onEscape={close}
        />
        {error !== null && (
          <span
            role="alert"
            style={{ color: BD_TOKENS.danger, fontSize: BD_TOKENS.fontSizeSm }}
          >
            {error}
          </span>
        )}
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-label={t('Edit {field}', { field: label })}
      title={value ?? undefined}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => {
        isDoneRef.current = false;
        setIsHovered(false);
        setDraft(value ?? '');
      }}
      style={{
        ...ELLIPSIS_STYLE,
        background: isHovered ? BD_TOKENS.backgroundHover : 'transparent',
        border: 'none',
        borderRadius: BD_TOKENS.radiusSmall,
        color: value === null ? BD_TOKENS.textTertiary : BD_TOKENS.textPrimary,
        cursor: 'text',
        fontFamily: BD_TOKENS.fontFamily,
        fontSize: BD_TOKENS.fontSizeMd,
        height: 24,
        maxWidth: '100%',
        padding: `0 ${spacing(1)}`,
        textAlign: 'left',
      }}
    >
      {value === null ? t('Add') : formatValue(value)}
    </button>
  );
};
