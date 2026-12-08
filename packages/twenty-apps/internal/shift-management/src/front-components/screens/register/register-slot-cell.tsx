import { type CSSProperties, type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';

import { ShiftAvatar } from '../../components/shift-avatar';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { REGISTER_CELL_STYLE } from './register-layout';
import { type RegistrationCell } from './utils/registration-grid.util';

export type RegisterSlotHandlers = {
  onAdd: (key: string) => void;
  onRemove: (key: string) => void;
  onRestore: (key: string) => void;
  onSetHours: (key: string, hours: number) => void;
};

type RegisterSlotCellProps = {
  cell: RegistrationCell;
  // The hours a free cell offers: '4' or '2 – 4'.
  hoursLabel: string;
  // Variable-length template: each holder's own hours are shown.
  isVariableLength: boolean;
  handlers: RegisterSlotHandlers;
};

const MINE_STYLE: CSSProperties = {
  background: SHIFT_TOKENS.accentSoft,
  border: `1px solid ${SHIFT_TOKENS.accent}`,
  color: SHIFT_TOKENS.accent,
};

const readOpenStyle = (isRequired: boolean): CSSProperties =>
  isRequired
    ? {
        background: SHIFT_TOKENS.background,
        border: `1px dashed ${SHIFT_TOKENS.red}`,
        color: SHIFT_TOKENS.redText,
      }
    : {
        background: SHIFT_TOKENS.background,
        border: `1px dashed ${SHIFT_TOKENS.borderStrong}`,
        color: SHIFT_TOKENS.textPrimary,
      };

const CellButton = ({
  ariaPressed,
  style,
  onClick,
  children,
}: {
  ariaPressed?: boolean;
  style: CSSProperties;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    aria-pressed={ariaPressed}
    onClick={onClick}
    style={{ ...REGISTER_CELL_STYLE, cursor: 'pointer', ...style }}
  >
    {children}
  </button>
);

const SubText = ({ text, color }: { text: string; color: string }) => (
  <span style={{ color, fontWeight: 400 }}>{text}</span>
);

const HolderLine = ({
  cell,
  showsHours,
}: {
  cell: RegistrationCell;
  showsHours: boolean;
}) => (
  <span
    style={{
      alignItems: 'center',
      color: SHIFT_TOKENS.textPrimary,
      display: 'inline-flex',
      flexWrap: 'wrap',
      fontWeight: 600,
      gap: 6,
    }}
  >
    {cell.holders.map((holder, index) => {
      const name = holder.name ?? t('Unknown member');

      return (
        <span
          key={`${holder.memberId ?? 'none'}-${index}`}
          style={{ alignItems: 'center', display: 'inline-flex', gap: 6 }}
        >
          <ShiftAvatar name={name} seed={holder.memberId ?? name} />
          {name}
          {showsHours ? (
            <span
              style={{ color: SHIFT_TOKENS.textSecondary, fontWeight: 400 }}
            >
              {t('{hours}h', { hours: holder.hours })}
            </span>
          ) : null}
        </span>
      );
    })}
  </span>
);

// Hour chips of a picked extra night; each chip keeps one stable handler.
const HourChips = ({
  cell,
  handlers,
}: {
  cell: RegistrationCell;
  handlers: RegisterSlotHandlers;
}) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
    {cell.hourOptions.map((option) => {
      const isSelected = option.hours === cell.hours;

      return (
        <button
          key={`${option.hours}-${isSelected}-${option.isEnabled}`}
          type="button"
          aria-pressed={isSelected}
          disabled={!option.isEnabled}
          onClick={() => handlers.onSetHours(cell.key, option.hours)}
          style={{
            background: isSelected
              ? SHIFT_TOKENS.accent
              : SHIFT_TOKENS.background,
            border: `1px solid ${isSelected ? SHIFT_TOKENS.accent : SHIFT_TOKENS.borderStrong}`,
            borderRadius: SHIFT_TOKENS.radiusSmall,
            color: isSelected
              ? SHIFT_TOKENS.textInverted
              : SHIFT_TOKENS.textPrimary,
            cursor: option.isEnabled ? 'pointer' : 'not-allowed',
            fontFamily: SHIFT_TOKENS.fontFamily,
            fontSize: 12,
            fontWeight: 500,
            height: 24,
            opacity: option.isEnabled || isSelected ? 1 : 0.45,
            padding: '0 8px',
          }}
        >
          {t('{hours}h', { hours: option.hours })}
        </button>
      );
    })}
  </div>
);

// One seat of the weekend grid or the extra night row, drawn by its status.
// Each status renders its own element, keyed by the caller, so a click
// handler never outlives the state it was made for.
export const RegisterSlotCell = ({
  cell,
  hoursLabel,
  isVariableLength,
  handlers,
}: RegisterSlotCellProps) => {
  switch (cell.status) {
    case 'TAKEN':
      return (
        <div
          style={{
            ...REGISTER_CELL_STYLE,
            background: SHIFT_TOKENS.backgroundTertiary,
            color: SHIFT_TOKENS.textSecondary,
          }}
        >
          <HolderLine cell={cell} showsHours={isVariableLength} />
        </div>
      );
    case 'MINE': {
      if (cell.hourOptions.length > 0) {
        return (
          <div style={{ ...REGISTER_CELL_STYLE, ...MINE_STYLE, gap: 6 }}>
            <span
              style={{
                alignItems: 'center',
                display: 'flex',
                gap: 8,
                justifyContent: 'space-between',
              }}
            >
              {t('Your shift')}
              {cell.canRemove ? (
                <button
                  key="remove"
                  type="button"
                  onClick={() => handlers.onRemove(cell.key)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: SHIFT_TOKENS.accent,
                    cursor: 'pointer',
                    fontFamily: SHIFT_TOKENS.fontFamily,
                    fontSize: 12,
                    padding: 0,
                    textDecoration: 'underline',
                  }}
                >
                  {t('Remove')}
                </button>
              ) : null}
            </span>
            <HourChips cell={cell} handlers={handlers} />
          </div>
        );
      }

      if (!cell.canRemove) {
        return (
          <div style={{ ...REGISTER_CELL_STYLE, ...MINE_STYLE }}>
            {t('Your shift')}
            <SubText
              text={t('Cannot be removed · {hours}h', { hours: cell.hours })}
              color={SHIFT_TOKENS.accent}
            />
          </div>
        );
      }

      return (
        <CellButton
          ariaPressed
          style={MINE_STYLE}
          onClick={() => handlers.onRemove(cell.key)}
        >
          {t('Your shift')}
          <SubText
            text={t('Click to remove · {hours}h', { hours: cell.hours })}
            color={SHIFT_TOKENS.accent}
          />
        </CellButton>
      );
    }
    case 'DROPPED':
      return (
        <CellButton
          ariaPressed={false}
          style={{
            background: SHIFT_TOKENS.redSoft,
            border: `1px dashed ${SHIFT_TOKENS.red}`,
            color: SHIFT_TOKENS.redText,
          }}
          onClick={() => handlers.onRestore(cell.key)}
        >
          {t('Removed')}
          <SubText
            text={t('Click to keep · {hours}h', { hours: cell.hours })}
            color={SHIFT_TOKENS.redText}
          />
        </CellButton>
      );
    case 'OPEN':
      return (
        <CellButton
          ariaPressed={false}
          style={readOpenStyle(cell.isRequired)}
          onClick={() => handlers.onAdd(cell.key)}
        >
          {t('+ Take this shift')}
          <SubText
            text={t('Needs {count} CS · {hours}h', {
              count: cell.freeSeats,
              hours: hoursLabel,
            })}
            color={SHIFT_TOKENS.textSecondary}
          />
          {cell.holders.length > 0 ? (
            <HolderLine
              key="holders"
              cell={cell}
              showsHours={isVariableLength}
            />
          ) : null}
        </CellButton>
      );
    case 'CLOSED':
      return (
        <div
          style={{
            ...REGISTER_CELL_STYLE,
            border: `1px dashed ${SHIFT_TOKENS.borderStrong}`,
            color: SHIFT_TOKENS.textTertiary,
          }}
        >
          {t('Still open')}
          <SubText
            text={t('{hours}h', { hours: hoursLabel })}
            color={SHIFT_TOKENS.textTertiary}
          />
        </div>
      );
  }
};
