import { ShiftCheckbox } from '../../components/shift-checkbox';
import { SHIFT_TOKENS } from '../../components/shift-tokens';

type MemberChecklistProps = {
  options: { id: string; name: string }[];
  selectedIds: string[];
  emptyText: string;
  onToggle: (memberId: string) => void;
};

// The caller toggles by id, so a click never depends on the checked state the
// sandbox may have captured with the first handler.
export const MemberChecklist = ({
  options,
  selectedIds,
  emptyText,
  onToggle,
}: MemberChecklistProps) => (
  <div
    style={{
      border: `1px solid ${SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radiusSmall,
      display: 'flex',
      flexDirection: 'column',
      maxHeight: 168,
      overflowY: 'auto',
      padding: 4,
    }}
  >
    {options.length === 0 ? (
      <span
        key="empty"
        style={{ color: SHIFT_TOKENS.textTertiary, fontSize: 12, padding: 6 }}
      >
        {emptyText}
      </span>
    ) : (
      options.map((option) => (
        <label
          key={option.id}
          style={{
            alignItems: 'center',
            borderRadius: SHIFT_TOKENS.radiusSmall,
            display: 'flex',
            fontSize: 13,
            gap: 8,
            padding: '5px 6px',
          }}
        >
          <ShiftCheckbox
            checked={selectedIds.includes(option.id)}
            ariaLabel={option.name}
            onChange={() => onToggle(option.id)}
          />
          {option.name}
        </label>
      ))
    )}
  </div>
);
