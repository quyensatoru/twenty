import { ShiftToggle } from '../../components/shift-toggle';
import { SHIFT_TOKENS } from '../../components/shift-tokens';

type SettingsToggleFieldProps = {
  label: string;
  hint?: string;
  isOn: boolean;
  onToggle: () => void;
};

export const SettingsToggleField = ({
  label,
  hint,
  isOn,
  onToggle,
}: SettingsToggleFieldProps) => (
  <div style={{ alignItems: 'flex-start', display: 'flex', gap: 12 }}>
    <div style={{ display: 'flex', flex: 1, flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 13, fontWeight: 500 }}>{label}</span>
      {hint === undefined ? null : (
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {hint}
        </span>
      )}
    </div>
    <ShiftToggle isOn={isOn} ariaLabel={label} onToggle={onToggle} />
  </div>
);
