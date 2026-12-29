import { t } from 'twenty-sdk/front-component';

import { type ShiftTabKey } from '../../utils/get-shift-tabs.util';
import { ShiftTabBar } from './shift-tab-bar';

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
}: CsShiftTabsProps) => (
  <ShiftTabBar
    ariaLabel="CS Shift"
    tabs={tabs.map((tab) => ({ key: tab, label: readShiftTabLabel(tab) }))}
    activeTab={activeTab}
    onSelect={onSelect}
  />
);
