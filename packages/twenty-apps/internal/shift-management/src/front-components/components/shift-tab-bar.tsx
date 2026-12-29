import { useRef, useState } from 'react';

import { SHIFT_TOKENS } from './shift-tokens';

type ShiftTabBarProps<TTab extends string> = {
  ariaLabel: string;
  tabs: readonly { key: TTab; label: string }[];
  activeTab: TTab;
  onSelect: (tab: TTab) => void;
};

export const ShiftTabBar = <TTab extends string>({
  ariaLabel,
  tabs,
  activeTab,
  onSelect,
}: ShiftTabBarProps<TTab>) => {
  const [hoveredTab, setHoveredTab] = useState<TTab | null>(null);
  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const onSelectRef = useRef(onSelect);

  onSelectRef.current = onSelect;

  return (
    <nav
      aria-label={ariaLabel}
      style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}
    >
      {tabs.map(({ key, label }) => {
        const isActive = key === activeTab;

        return (
          <button
            key={key}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelectRef.current(key)}
            onMouseEnter={() => setHoveredTab(key)}
            onMouseLeave={() => setHoveredTab(null)}
            style={{
              alignItems: 'center',
              background: 'transparent',
              border: 'none',
              borderBottom: `2px solid ${
                isActive ? SHIFT_TOKENS.textPrimary : 'transparent'
              }`,
              color:
                isActive || hoveredTab === key
                  ? SHIFT_TOKENS.textPrimary
                  : SHIFT_TOKENS.textSecondary,
              cursor: 'pointer',
              display: 'inline-flex',
              fontFamily: SHIFT_TOKENS.fontFamily,
              fontSize: 13,
              fontWeight: 500,
              height: 40,
              padding: '0 2px',
            }}
          >
            {label}
          </button>
        );
      })}
    </nav>
  );
};
