import { SHIFT_TOKENS } from './shift-tokens';

type ShiftToggleProps = {
  isOn: boolean;
  ariaLabel: string;
  onToggle: () => void;
};

// A switch drawn as a button: twenty-ui's Toggle builds pointer events the
// sandbox cannot construct. The caller flips its own state on onToggle, so a
// stale closure here can never write an old value back.
export const ShiftToggle = ({
  isOn,
  ariaLabel,
  onToggle,
}: ShiftToggleProps) => (
  <button
    type="button"
    role="switch"
    aria-checked={isOn}
    aria-label={ariaLabel}
    onClick={onToggle}
    style={{
      background: isOn ? SHIFT_TOKENS.accent : SHIFT_TOKENS.borderStrong,
      border: 'none',
      borderRadius: 10,
      cursor: 'pointer',
      flexShrink: 0,
      height: 20,
      padding: 0,
      position: 'relative',
      transition: 'background 0.1s ease',
      width: 36,
    }}
  >
    <span
      style={{
        background: '#ffffff',
        borderRadius: '50%',
        height: 16,
        left: isOn ? 18 : 2,
        position: 'absolute',
        top: 2,
        transition: 'left 0.1s ease',
        width: 16,
      }}
    />
  </button>
);
