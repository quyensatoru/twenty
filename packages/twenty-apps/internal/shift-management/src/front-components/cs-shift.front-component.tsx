import { useEffect, useRef, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { type AppPath, navigate, t } from 'twenty-sdk/front-component';
import { IconClock } from 'twenty-ui/icon';

import { CS_SHIFT_ME_ROUTE_PATH } from '../constants/route-paths';
import { CS_SHIFT_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { type ShiftMemberRow } from '../types/shift-member-row';
import { type ShiftSettings } from '../types/shift-settings';
import { getShiftTabs, type ShiftTabKey } from '../utils/get-shift-tabs.util';
import {
  roleMeetsAccessLevel,
  type ShiftRole,
} from '../utils/resolve-shift-role.util';
import { CsShiftTabs } from './components/cs-shift-tabs';
import { NotificationBell } from './components/notification-bell';
import { ShiftButton } from './components/shift-button';
import { ShiftStateMessage } from './components/shift-state-message';
import { AttendanceScreen } from './screens/attendance/attendance-screen';
import { BonusScreen } from './screens/bonus/bonus-screen';
import { CrispScreen } from './screens/crisp/crisp-screen';
import { MyShiftScreen } from './screens/my-shift/my-shift-screen';
import { RegisterScreen } from './screens/register/register-screen';
import { RequestsScreen } from './screens/requests/requests-screen';
import { ReviewsScreen } from './screens/reviews/reviews-screen';
import { ScheduleScreen } from './screens/schedule/schedule-screen';
import { SettingsScreen } from './screens/settings/settings-screen';
import { TimesheetScreen } from './screens/timesheet/timesheet-screen';
import { SHIFT_TOKENS } from './components/shift-tokens';
import {
  useHostLocationHash,
  useHostLocationPathname,
} from './hooks/use-host-location';
import { getAppRoute, isAccessDeniedError } from './utils/post-app-route.util';
import { readErrorText } from './utils/read-error-text.util';
import {
  buildHashRoute,
  type HashRoute,
  pickActiveTab,
  readHashRoute,
} from './utils/read-hash-route.util';

type ShiftMe = {
  success: true;
  workspaceMemberId: string;
  role: ShiftRole | null;
  member: ShiftMemberRow | null;
  settings: ShiftSettings;
};

type ShellState =
  | { status: 'loading' }
  | { status: 'no-access' }
  | { status: 'error'; message: string }
  | { status: 'ready'; me: ShiftMe & { role: ShiftRole } };

const readRoleLabel = (role: ShiftRole): string => {
  switch (role) {
    case 'ADMIN':
      return t('Admin');
    case 'MANAGER':
      return t('Manager');
    case 'CS':
      return 'CS';
  }
};

const CsShift = () => {
  const hash = useHostLocationHash();
  const pathname = useHostLocationPathname();
  const [route, setRoute] = useState<HashRoute>(() => readHashRoute(hash));
  const [shell, setShell] = useState<ShellState>({ status: 'loading' });

  // A notification link opened in this tab changes only the fragment, which
  // does not remount the page.
  useEffect(() => {
    setRoute(readHashRoute(hash));
  }, [hash]);

  const loadMe = async () => {
    setShell({ status: 'loading' });

    try {
      const me = await getAppRoute<ShiftMe>(CS_SHIFT_ME_ROUTE_PATH);

      setShell(
        me.role === null
          ? { status: 'no-access' }
          : { status: 'ready', me: { ...me, role: me.role } },
      );
    } catch (error) {
      setShell(
        isAccessDeniedError(error)
          ? { status: 'no-access' }
          : { status: 'error', message: readErrorText(error) },
      );
    }
  };

  useEffect(() => {
    void loadMe();
  }, []);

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

        if (activeTab === 'bonus') {
          return <BonusScreen key="bonus" />;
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
    <main
      style={{
        background: SHIFT_TOKENS.background,
        boxSizing: 'border-box',
        color: SHIFT_TOKENS.textPrimary,
        display: 'grid',
        fontFamily: SHIFT_TOKENS.fontFamily,
        fontSize: 13,
        gridTemplateRows: 'auto minmax(0, 1fr)',
        height: '100%',
        minHeight: '100%',
        overflow: 'hidden',
        width: '100%',
      }}
    >
      <header
        style={{
          borderBottom: `1px solid ${SHIFT_TOKENS.border}`,
          padding: '0 24px',
        }}
      >
        <div
          style={{
            alignItems: 'center',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            minHeight: 52,
          }}
        >
          <span
            aria-hidden
            style={{
              alignItems: 'center',
              background: SHIFT_TOKENS.textPrimary,
              borderRadius: 6,
              color: SHIFT_TOKENS.background,
              display: 'inline-flex',
              height: 24,
              justifyContent: 'center',
              width: 24,
            }}
          >
            <IconClock size={14} />
          </span>
          <span style={{ fontSize: 15, fontWeight: 600 }}>CS Shift</span>
          <span style={{ color: SHIFT_TOKENS.textTertiary }}>/</span>
          <span style={{ color: SHIFT_TOKENS.textSecondary, fontWeight: 500 }}>
            {t('CS team · covering all 4 apps')}
          </span>
          <div style={{ flex: 1 }} />
          {role === null ? null : (
            <span
              key="role-badge"
              style={{
                background:
                  role === 'CS'
                    ? SHIFT_TOKENS.backgroundTertiary
                    : SHIFT_TOKENS.accentSoft,
                borderRadius: SHIFT_TOKENS.radiusSmall,
                color:
                  role === 'CS'
                    ? SHIFT_TOKENS.textPrimary
                    : SHIFT_TOKENS.accent,
                fontSize: 12,
                fontWeight: 600,
                padding: '2px 8px',
              }}
            >
              {readRoleLabel(role)}
            </span>
          )}
          {shell.status === 'ready' ? (
            <NotificationBell
              key="bell"
              onOpenLink={(link) => handlers.current.openLink(link)}
            />
          ) : null}
        </div>
        {activeTab === null ? null : (
          <CsShiftTabs
            key="tabs"
            tabs={tabs}
            activeTab={activeTab}
            onSelect={(tab) => handlers.current.selectTab(tab)}
          />
        )}
      </header>
      <div style={{ minHeight: 0, overflow: 'auto' }}>{renderBody()}</div>
    </main>
  );
};

export default defineFrontComponent({
  universalIdentifier: CS_SHIFT_FRONT_COMPONENT_UID,
  name: 'cs-shift',
  description:
    'CS Shift: one page whose tabs follow the caller role, with the notification bell.',
  component: CsShift,
});
