import { useEffect, useRef, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { type AppPath, navigate, t } from 'twenty-sdk/front-component';
import { IconClock } from 'twenty-ui/icon';

import { CS_SHIFT_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { getShiftTabs, type ShiftTabKey } from '../utils/get-shift-tabs.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { CsShiftTabs } from './components/cs-shift-tabs';
import { NotificationBell } from './components/notification-bell';
import { ShiftButton } from './components/shift-button';
import { ShiftPageShell } from './components/shift-page-shell';
import { ShiftStateMessage } from './components/shift-state-message';
import { AttendanceScreen } from './screens/attendance/attendance-screen';
import { CrispScreen } from './screens/crisp/crisp-screen';
import { MyShiftScreen } from './screens/my-shift/my-shift-screen';
import { RegisterScreen } from './screens/register/register-screen';
import { RequestsScreen } from './screens/requests/requests-screen';
import { ReviewsScreen } from './screens/reviews/reviews-screen';
import { ScheduleScreen } from './screens/schedule/schedule-screen';
import { SettingsScreen } from './screens/settings/settings-screen';
import { TimesheetScreen } from './screens/timesheet/timesheet-screen';
import {
  useHostLocationHash,
  useHostLocationPathname,
} from './hooks/use-host-location';
import { useShiftMe } from './hooks/use-shift-me';
import {
  buildHashRoute,
  type HashRoute,
  pickActiveTab,
  readHashRoute,
} from './utils/read-hash-route.util';

// Where notifications about bonuses point; the screen moved to Performance.
const BONUS_TAB = 'bonus';

const CsShift = () => {
  const hash = useHostLocationHash();
  const pathname = useHostLocationPathname();
  const [route, setRoute] = useState<HashRoute>(() => readHashRoute(hash));
  const { state: shell, loadMe } = useShiftMe();

  // A notification link opened in this tab changes only the fragment, which
  // does not remount the page.
  useEffect(() => {
    setRoute(readHashRoute(hash));
  }, [hash]);

  const performancePagePath =
    shell.status === 'ready' ? shell.me.performancePagePath : '';

  useEffect(() => {
    if (route.tab === BONUS_TAB && performancePagePath !== '') {
      void navigate(performancePagePath as AppPath, undefined, undefined, {
        replace: true,
        surface: 'main',
      }).catch(() => undefined);
    }
  }, [route.tab, performancePagePath]);

  const goTo = (nextRoute: HashRoute, options: { replace: boolean }) => {
    setRoute(nextRoute);

    // Without the host location the tab still switches, only the address bar
    // stays behind.
    if (pathname === '') {
      return;
    }

    void navigate(
      `${pathname}${buildHashRoute(nextRoute)}` as AppPath,
      undefined,
      undefined,
      { replace: options.replace, surface: 'main' },
    ).catch(() => undefined);
  };

  const selectTab = (tab: ShiftTabKey) =>
    goTo(
      { tab, create: null, shiftId: null, requestId: null },
      { replace: true },
    );

  const openLink = (link: string) =>
    goTo(readHashRoute(link), { replace: false });

  // A screen has read the link's parameters; keep only the tab.
  const clearLink = () =>
    goTo(
      { tab: route.tab, create: null, shiftId: null, requestId: null },
      { replace: true },
    );

  const handlers = useRef({ selectTab, openLink, clearLink, loadMe });

  handlers.current = { selectTab, openLink, clearLink, loadMe };

  const role = shell.status === 'ready' ? shell.me.role : null;
  const tabs = role === null ? [] : getShiftTabs(role);
  const activeTab = pickActiveTab(tabs, route.tab);

  const renderBody = () => {
    switch (shell.status) {
      case 'loading':
        return <ShiftStateMessage key="loading" message={t('Loading…')} />;
      case 'no-access':
        return (
          <ShiftStateMessage
            key="no-access"
            message={t(
              'You do not have access to CS Shift. Ask an Admin to add you in Settings › Members.',
            )}
          />
        );
      case 'error':
        return (
          <ShiftStateMessage
            key="error"
            message={shell.message}
            action={
              <ShiftButton
                variant="primary"
                onClick={() => void handlers.current.loadMe()}
              >
                {t('Retry')}
              </ShiftButton>
            }
          />
        );
      case 'ready':
        if (activeTab === 'settings') {
          return <SettingsScreen key="settings" role={shell.me.role} />;
        }

        if (activeTab === 'my-shift') {
          return (
            <MyShiftScreen
              key="my-shift"
              onOpenTab={(tab) => handlers.current.selectTab(tab)}
              onOpenLink={(link) => handlers.current.openLink(link)}
            />
          );
        }

        if (activeTab === 'register') {
          return (
            <RegisterScreen
              key="register"
              role={shell.me.role}
              onOpenTab={(tab) => handlers.current.selectTab(tab)}
            />
          );
        }

        // A CS sees the same schedule read-only as the team schedule.
        if (activeTab === 'schedule' || activeTab === 'team-schedule') {
          return (
            <ScheduleScreen
              key={activeTab}
              role={shell.me.role}
              onOpenTab={(tab) => handlers.current.selectTab(tab)}
            />
          );
        }

        if (activeTab === 'attendance') {
          return (
            <AttendanceScreen
              key="attendance"
              route={route}
              onClearLink={() => handlers.current.clearLink()}
            />
          );
        }

        if (activeTab === 'requests') {
          return (
            <RequestsScreen
              key="requests"
              canManage={roleMeetsAccessLevel(shell.me.role, 'MANAGE')}
              route={route}
              onClearLink={() => handlers.current.clearLink()}
              onOpenLink={(link) => handlers.current.openLink(link)}
            />
          );
        }

        if (activeTab === 'crisp') {
          return <CrispScreen key="crisp" />;
        }

        if (activeTab === 'reviews') {
          return <ReviewsScreen key="reviews" />;
        }

        return activeTab === 'timesheet' ? (
          <TimesheetScreen
            key="timesheet"
            canManage={roleMeetsAccessLevel(shell.me.role, 'MANAGE')}
          />
        ) : null;
    }
  };

  return (
    <ShiftPageShell
      icon={<IconClock size={14} />}
      title="CS Shift"
      subtitle={t('CS team · covering all 4 apps')}
      role={role}
      actions={
        shell.status === 'ready' ? (
          <NotificationBell
            key="bell"
            onOpenLink={(link) => handlers.current.openLink(link)}
          />
        ) : null
      }
      tabBar={
        activeTab === null ? null : (
          <CsShiftTabs
            key="tabs"
            tabs={tabs}
            activeTab={activeTab}
            onSelect={(tab) => handlers.current.selectTab(tab)}
          />
        )
      }
    >
      {renderBody()}
    </ShiftPageShell>
  );
};

export default defineFrontComponent({
  universalIdentifier: CS_SHIFT_FRONT_COMPONENT_UID,
  name: 'cs-shift',
  description:
    'CS Shift: one page whose tabs follow the caller role, with the notification bell.',
  component: CsShift,
});
