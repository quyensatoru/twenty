import { useEffect, useRef, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { type AppPath, navigate, t } from 'twenty-sdk/front-component';
import { IconChartBar } from 'twenty-ui/icon';

import { PERFORMANCE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { ShiftButton } from './components/shift-button';
import { ShiftPageShell } from './components/shift-page-shell';
import { ShiftStateMessage } from './components/shift-state-message';
import { ShiftTabBar } from './components/shift-tab-bar';
import {
  useHostLocationHash,
  useHostLocationPathname,
} from './hooks/use-host-location';
import { useShiftMe } from './hooks/use-shift-me';
import { BonusScreen } from './screens/bonus/bonus-screen';
import { FhrtScreen } from './screens/performance/fhrt-screen';
import { ReviewStatsScreen } from './screens/performance/review-stats-screen';
import { RulesScreen } from './screens/performance/rules-screen';
import {
  buildHashRoute,
  pickActiveTab,
  readHashRoute,
} from './utils/read-hash-route.util';

const PERFORMANCE_TABS = ['payout', 'rules', 'reviews', 'fhrt'] as const;

type PerformanceTab = (typeof PERFORMANCE_TABS)[number];

const readTabLabel = (tab: PerformanceTab): string => {
  switch (tab) {
    case 'payout':
      return t('Payout');
    case 'rules':
      return t('Rules');
    case 'reviews':
      return t('Review statistics');
    case 'fhrt':
      return 'FHRT';
  }
};

const CsPerformance = () => {
  const hash = useHostLocationHash();
  const pathname = useHostLocationPathname();
  const { state, loadMe } = useShiftMe();
  const [requestedTab, setRequestedTab] = useState(
    () => readHashRoute(hash).tab,
  );
  const [opensConfig, setOpensConfig] = useState(false);
  const activeTab = pickActiveTab(PERFORMANCE_TABS, requestedTab) ?? 'payout';

  useEffect(() => {
    setRequestedTab(readHashRoute(hash).tab);
  }, [hash]);

  const selectTab = (
    tab: PerformanceTab,
    { withConfig = false }: { withConfig?: boolean } = {},
  ) => {
    setOpensConfig(withConfig);
    setRequestedTab(tab);

    if (pathname !== '') {
      void navigate(
        `${pathname}${buildHashRoute({ tab })}` as AppPath,
        undefined,
        undefined,
        { replace: true, surface: 'main' },
      ).catch(() => undefined);
    }
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({ selectTab, loadMe });

  handlers.current = { selectTab, loadMe };

  const renderScreen = () => {
    switch (activeTab) {
      case 'payout':
        return <BonusScreen key="payout" opensConfig={opensConfig} />;
      case 'rules':
        return (
          <RulesScreen
            key="rules"
            onEdit={() =>
              handlers.current.selectTab('payout', { withConfig: true })
            }
          />
        );
      case 'reviews':
        return <ReviewStatsScreen key="reviews" />;
      case 'fhrt':
        return (
          <FhrtScreen
            key="fhrt"
            onOpenPayout={() => handlers.current.selectTab('payout')}
          />
        );
    }
  };

  const renderBody = () => {
    switch (state.status) {
      case 'loading':
        return <ShiftStateMessage key="loading" message={t('Loading…')} />;
      case 'no-access':
        return (
          <ShiftStateMessage
            key="no-access"
            message={t(
              'You do not have access to Performance. Ask an Admin to add you in CS Shift › Settings › Members.',
            )}
          />
        );
      case 'error':
        return (
          <ShiftStateMessage
            key="error"
            message={state.message}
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
        return renderScreen();
    }
  };

  return (
    <ShiftPageShell
      icon={<IconChartBar size={14} />}
      title="Performance"
      subtitle={t('CS bonuses, deductions and results')}
      role={state.status === 'ready' ? state.me.role : null}
      tabBar={
        state.status === 'ready' ? (
          <ShiftTabBar
            key="tabs"
            ariaLabel="Performance"
            tabs={PERFORMANCE_TABS.map((tab) => ({
              key: tab,
              label: readTabLabel(tab),
            }))}
            activeTab={activeTab}
            onSelect={(tab) => handlers.current.selectTab(tab)}
          />
        ) : null
      }
    >
      {renderBody()}
    </ShiftPageShell>
  );
};

export default defineFrontComponent({
  universalIdentifier: PERFORMANCE_FRONT_COMPONENT_UID,
  name: 'cs-performance',
  description:
    'Performance: the monthly CS payout, its rules, review statistics and FHRT ranking.',
  component: CsPerformance,
});
