import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useStableFieldValue } from '../hooks/use-stable-field-value';
import { BD_TOKENS, spacing, THIN_SCROLLBAR_STYLE } from './bd-theme';

type BdTextFieldProps = {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  type?: 'text' | 'time' | 'email' | 'url' | 'search';
  startElement?: ReactNode;
  shouldAutoFocus?: boolean;
  // Focuses the field again each time it changes.
  focusRequest?: number;
  hasError?: boolean;
  isMultiline?: boolean;
  isBare?: boolean;
  height?: number;
  width?: number | string;
  onEnter?: (value: string) => void;
  onEscape?: () => void;
  onBlur?: (value: string) => void;
};

export const BdTextField = ({
  value,
  onChange,
  ariaLabel,
  placeholder,
  type = 'text',
  startElement,
  shouldAutoFocus = false,
  focusRequest = 0,
  hasError = false,
  isMultiline = false,
  isBare = false,
  height = isMultiline ? 64 : 32,
  width = '100%',
  onEnter,
  onEscape,
  onBlur,
}: BdTextFieldProps) => {
  const [isFocused, setIsFocused] = useState(false);
  const { fieldValue, fieldKey, report } = useStableFieldValue(value);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  // The sandbox's elements keep the first onChange they were given.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // autoFocus is a no-op on the sandbox's elements; fieldKey remounts them.
  useEffect(() => {
    if (shouldAutoFocus || focusRequest > 0) {
      (inputRef.current ?? textareaRef.current)?.focus();
    }
  }, [shouldAutoFocus, focusRequest, fieldKey]);

  const fieldStyle: CSSProperties = {
    appearance: 'none',
    background: 'transparent',
    border: 'none',
    boxSizing: 'border-box',
    color: BD_TOKENS.textPrimary,
    colorScheme: 'inherit',
    flex: 1,
    fontFamily: BD_TOKENS.fontFamily,
    fontSize: BD_TOKENS.fontSizeMd,
    height: '100%',
    minWidth: 0,
    outline: 'none',
    padding: isMultiline ? `${spacing(2)} 0` : 0,
    resize: 'none',
    width: '100%',
    ...THIN_SCROLLBAR_STYLE,
  };
  const shared = {
    'aria-label': ariaLabel,
    'aria-invalid': hasError,
    value: fieldValue,
    placeholder,
    onFocus: () => setIsFocused(true),
    style: fieldStyle,
  };
  const handleChange = (nextValue: string) => {
    report(nextValue);
    onChangeRef.current(nextValue);
  };

  return (
    <span
      style={{
        alignItems: 'center',
        background: isBare ? 'transparent' : BD_TOKENS.background,
        border: isBare
          ? 'none'
          : `1px solid ${hasError ? BD_TOKENS.danger : isFocused ? BD_TOKENS.accent : BD_TOKENS.border}`,
        borderRadius: BD_TOKENS.radiusSmall,
        boxSizing: 'border-box',
        color: BD_TOKENS.textTertiary,
        display: 'flex',
        gap: spacing(1),
        height,
        minWidth: 0,
        padding: `0 ${spacing(isBare ? 3 : 2)}`,
        width,
      }}
    >
      {startElement}
      {isMultiline ? (
        <textarea
          {...shared}
          key={fieldKey}
          ref={textareaRef}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event.target.value);
          }}
          onChange={(event) => handleChange(event.target.value)}
        />
      ) : (
        <input
          {...shared}
          key={fieldKey}
          ref={inputRef}
          type={type}
          // The field's live value: the last keystroke can still be on its way
          // to the caller's state when Enter or blur fires.
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              onEnter?.(event.currentTarget.value);
            } else if (event.key === 'Escape' && onEscape !== undefined) {
              event.stopPropagation();
              onEscape();
            }
          }}
          onChange={(event) => handleChange(event.target.value)}
        />
      )}
    </span>
  );
};

type BdFormFieldProps = {
  label: string;
  error?: string | null;
  isRequired?: boolean;
  children: ReactNode;
};

export const BdFormField = ({
  label,
  error = null,
  isRequired = false,
  children,
}: BdFormFieldProps) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: spacing(1) }}>
    <span
      style={{
        color: BD_TOKENS.textTertiary,
        fontSize: BD_TOKENS.fontSizeSm,
        fontWeight: BD_TOKENS.fontWeightMedium,
      }}
    >
      {label}
      {isRequired ? ' *' : ''}
    </span>
    {children}
    {error !== null && (
      <span
        role="alert"
        style={{ color: BD_TOKENS.danger, fontSize: BD_TOKENS.fontSizeSm }}
      >
        {error}
      </span>
    )}
  </div>
);
