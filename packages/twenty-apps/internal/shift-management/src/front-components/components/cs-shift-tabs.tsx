import { useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type ShiftTabKey } from '../../utils/get-shift-tabs.util';
import { SHIFT_TOKENS } from './shift-tokens';

type CsShiftTabsProps = {
  tabs: readonly ShiftTabKey[];
  activeTab: ShiftTabKey;
  onSelect: (tab: ShiftTabKey) => void;
};

const readShiftTabLabel = (tab: ShiftTabKey): string => {
  switch (tab) {
    case 'schedule':
      return t('Schedule');
    case 'attendance':
      return t('Attendance');
    case 'crisp':
      return t('Chatwoot replies');
    case 'requests':
      return t('Requests');
    case 'reviews':
      return t('Reviews');
    case 'timesheet':
      return t('Monthly timesheet');
    case 'bonus':
      return t('Bonus');
    case 'settings':
      return t('Settings');
    case 'my-shift':
      return t('My shift');
    case 'register':
      return t('Register shifts');
    case 'team-schedule':
      return t('Team schedule');
  }
};

export const CsShiftTabs = ({
  tabs,
  activeTab,
  onSelect,
}: CsShiftTabsProps) => {
  const [hoveredTab, setHoveredTab] = useState<ShiftTabKey | null>(null);
  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const onSelectRef = useRef(onSelect);

  onSelectRef.current = onSelect;

  return (
    <nav
      aria-label="CS Shift"
      style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}
    >
      {tabs.map((tab) => {
        const isActive = tab === activeTab;

        return (
          <button
            key={tab}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelectRef.current(tab)}
            onMouseEnter={() => setHoveredTab(tab)}
            onMouseLeave={() => setHoveredTab(null)}
            style={{
              alignItems: 'center',
              background: 'transparent',
              border: 'none',
              borderBottom: `2px solid ${
                isActive ? SHIFT_TOKENS.textPrimary : 'transparent'
              }`,
              color:
                isActive || hoveredTab === tab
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
            {readShiftTabLabel(tab)}
          </button>
        );
      })}
    </nav>
  );
};
