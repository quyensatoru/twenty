import { useRef, useState } from 'react';

import { useStableFieldValue } from '../hooks/use-stable-field-value';
import { getShiftControlStyle } from './shift-control-style';
import { SHIFT_TOKENS } from './shift-tokens';

type ShiftTextInputProps = {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  type?: 'text' | 'date';
  width?: number | string;
  isInvalid?: boolean;
  suffix?: string;
};

export const ShiftTextInput = ({
  value,
  onChange,
  ariaLabel,
  placeholder,
  type = 'text',
  width = '100%',
  isInvalid = false,
  suffix,
}: ShiftTextInputProps) => {
  const [isFocused, setIsFocused] = useState(false);
  const { fieldValue, fieldKey, report } = useStableFieldValue(value);
  // The sandbox keeps a custom element's first onChange; read the latest here.
  const onChangeRef = useRef(onChange);

  onChangeRef.current = onChange;

  const controlStyle = getShiftControlStyle(isFocused);

  return (
    <div
      style={{
        ...controlStyle,
        alignItems: 'center',
        border: isInvalid
          ? `1px solid ${SHIFT_TOKENS.red}`
          : controlStyle.border,
        display: 'flex',
        gap: 6,
        height: 32,
        padding: '0 10px',
        width,
      }}
    >
      <input
        key={fieldKey}
        aria-label={ariaLabel}
        aria-invalid={isInvalid}
        type={type}
        value={fieldValue}
        placeholder={placeholder}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onChange={(event) => {
          report(event.target.value);
          onChangeRef.current(event.target.value);
        }}
        style={{
          background: 'transparent',
          border: 'none',
          color: SHIFT_TOKENS.textPrimary,
          flex: 1,
          fontFamily: SHIFT_TOKENS.fontFamily,
          fontSize: 13,
          minWidth: 0,
          outline: 'none',
          padding: 0,
        }}
      />
      {suffix === undefined ? null : (
        <span
          style={{
            color: SHIFT_TOKENS.textTertiary,
            flexShrink: 0,
            fontSize: 12,
          }}
        >
          {suffix}
        </span>
      )}
    </div>
  );
};
