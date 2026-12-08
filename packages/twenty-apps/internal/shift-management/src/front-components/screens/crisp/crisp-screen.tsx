import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  CS_SHIFT_CRISP_OVERVIEW_ROUTE_PATH,
  CS_SHIFT_CRISP_WAIT_IGNORE_ROUTE_PATH,
} from '../../../constants/route-paths';
import {
  type CrispMemberSummary,
  type CrispOverview,
  type CrispWaitView,
} from '../../../types/crisp-overview';
import { addDaysToIsoDate } from '../../../utils/shift-calendar.util';
import { getTodayIct } from '../../../utils/shift-time.util';
import { getWeekStart } from '../../../utils/shift-week-window.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftNoteModal } from '../../components/shift-note-modal';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { ALL_APPS } from '../../utils/app-label.util';
import { formatMonthHeading } from '../../utils/format-month-heading.util';
import { getAppRoute, postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { readStoreLabel } from '../my-shift/utils/my-shift-view.util';
import {
  CrispRulesCard,
  CrispSummaryCards,
  CrispToolbar,
  CrispWaitingBanner,
} from './crisp-sections';
import {
  CrispMemberTable,
  CrispShiftGridSection,
  type CrispTablePeriod,
} from './crisp-tables';
import { CrispWaitLists } from './crisp-wait-lists';
import { readWeekMonth } from './utils/crisp-view.util';

const DAYS_PER_WEEK = 7;
// Keeps the waiting banner and the live cell close to now.
const REFRESH_INTERVAL_MS = 60_000;

type CrispQuery = { weekStart: string; app: string };

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: CrispOverview };

type MonthState =
  | { status: 'idle' }
  | { status: 'loading'; month: string }
  | { status: 'error'; month: string; message: string }
  | { status: 'ready'; month: string; members: CrispMemberSummary[] };

const readCurrentWeek = () => getWeekStart(getTodayIct(new Date()));

const findWait = (
  overview: CrispOverview,
  waitId: string,
): CrispWaitView | null =>
  [...overview.verySlowWaits, ...overview.slowWaits].find(
    (wait) => wait.id === waitId,
  ) ?? null;

export const CrispScreen = () => {
  const [query, setQuery] = useState<CrispQuery>(() => ({
    weekStart: readCurrentWeek(),
    app: ALL_APPS,
  }));
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [tablePeriod, setTablePeriod] = useState<CrispTablePeriod>('WEEK');
  const [monthLoad, setMonthLoad] = useState<MonthState>({ status: 'idle' });
  const [ignoreWaitId, setIgnoreWaitId] = useState<string | null>(null);
  const [isSlowListOpen, setIsSlowListOpen] = useState(false);
  const [isOutsideListOpen, setIsOutsideListOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const requestGeneration = useRef(0);
  const monthGeneration = useRef(0);

  const loadOverview = async (
    nextQuery: CrispQuery,
    { isRefresh, isQuiet = false }: { isRefresh: boolean; isQuiet?: boolean },
  ) => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const result = await getAppRoute<CrispOverview & { success: true }>(
        CS_SHIFT_CRISP_OVERVIEW_ROUTE_PATH,
        { weekStart: nextQuery.weekStart, app: nextQuery.app },
      );

      if (requestGeneration.current !== generation) {
        return;
      }

      setLoad({ status: 'ready', overview: result });
      setNow(Date.now());
      // The wait being ignored may be gone (ignored elsewhere, recounted).
      setIgnoreWaitId((current) =>
        current !== null && findWait(result, current) !== null ? current : null,
      );
    } catch (error) {
      if (requestGeneration.current !== generation) {
        return;
      }

      if (!isRefresh) {
        setLoad({ status: 'error', message: readErrorText(error) });
      } else if (!isQuiet) {
        void enqueueSnackbar({
          variant: 'error',
          message: readErrorText(error),
        });
      }
    }
  };

  const loadMonth = async (
    { month, app }: { month: string; app: string },
    { isRefresh }: { isRefresh: boolean },
  ) => {
    const generation = ++monthGeneration.current;

    if (!isRefresh) {
      setMonthLoad({ status: 'loading', month });
    }

    try {
      const result = await getAppRoute<CrispOverview & { success: true }>(
        CS_SHIFT_CRISP_OVERVIEW_ROUTE_PATH,
        { month, app },
      );

      if (monthGeneration.current === generation) {
        setMonthLoad({ status: 'ready', month, members: result.members });
      }
    } catch (error) {
      if (monthGeneration.current === generation && !isRefresh) {
        setMonthLoad({ status: 'error', month, message: readErrorText(error) });
      }
    }
  };

  useEffect(() => {
    void loadOverview(query, { isRefresh: false });

    const interval = setInterval(
      () => handlers.current.refreshQuietly(),
      REFRESH_INTERVAL_MS,
    );

    return () => clearInterval(interval);
  }, []);

  const showQuery = (nextQuery: CrispQuery) => {
    setQuery(nextQuery);
    setIsSlowListOpen(false);
    setIsOutsideListOpen(false);
    void loadOverview(nextQuery, { isRefresh: false });

    if (tablePeriod === 'MONTH') {
      void loadMonth(
        { month: readWeekMonth(nextQuery.weekStart), app: nextQuery.app },
        { isRefresh: false },
      );
    }
  };

  const stepWeek = (weeks: number) =>
    showQuery({
      ...query,
      weekStart: addDaysToIsoDate(query.weekStart, weeks * DAYS_PER_WEEK),
    });

  const showCurrentWeek = () =>
    showQuery({ ...query, weekStart: readCurrentWeek() });

  const selectApp = (app: string) => {
    if (app === query.app) {
      return;
    }

    showQuery({ ...query, app });
  };

  const selectTablePeriod = (period: CrispTablePeriod) => {
    setTablePeriod(period);

    if (period === 'MONTH') {
      void loadMonth(
        { month: readWeekMonth(query.weekStart), app: query.app },
        { isRefresh: false },
      );
    } else {
      monthGeneration.current += 1;
      setMonthLoad({ status: 'idle' });
    }
  };

  const refresh = async ({ isQuiet }: { isQuiet: boolean }) => {
    await Promise.all([
      loadOverview(query, { isRefresh: true, isQuiet }),
      tablePeriod === 'MONTH'
        ? loadMonth(
            { month: readWeekMonth(query.weekStart), app: query.app },
            { isRefresh: true },
          )
        : Promise.resolve(),
    ]);
  };

  // A tick must not take over a load still in flight: it would drop that load
  // and, on failure, leave the screen on Loading with no Retry.
  const refreshQuietly = () => {
    if (busyRef.current || load.status !== 'ready') {
      return;
    }

    void loadOverview(query, { isRefresh: true, isQuiet: true });

    if (tablePeriod === 'MONTH' && monthLoad.status === 'ready') {
      void loadMonth(
        { month: readWeekMonth(query.weekStart), app: query.app },
        { isRefresh: true },
      );
    }
  };

  // Either way the screen reloads: a refusal may come from a change this
  // screen has not seen yet.
  const runAction = async (work: () => Promise<void>) => {
    if (busyRef.current) {
      return;
    }

    busyRef.current = true;
    setIsBusy(true);

    try {
      await work();
    } catch (error) {
      void enqueueSnackbar({ variant: 'error', message: readErrorText(error) });
    }

    await refresh({ isQuiet: false });
    busyRef.current = false;
    setIsBusy(false);
  };

  const ignoreWait = (waitId: string, reason: string) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_CRISP_WAIT_IGNORE_ROUTE_PATH, {
        waitId,
        reason,
      });
      setIgnoreWaitId(null);
      void enqueueSnackbar({
        variant: 'success',
        message: t('The wait no longer counts as a slow reply.'),
      });
    });

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({
    query,
    loadOverview,
    refresh,
    refreshQuietly,
    stepWeek,
    showCurrentWeek,
    selectApp,
    selectTablePeriod,
    ignoreWait,
    openIgnore: (waitId: string) => setIgnoreWaitId(waitId),
    closeIgnore: () => setIgnoreWaitId(null),
    toggleSlowList: () => setIsSlowListOpen((isOpen) => !isOpen),
    toggleOutsideList: () => setIsOutsideListOpen((isOpen) => !isOpen),
  });

  handlers.current = {
    query,
    loadOverview,
    refresh,
    refreshQuietly,
    stepWeek,
    showCurrentWeek,
    selectApp,
    selectTablePeriod,
    ignoreWait,
    openIgnore: (waitId: string) => setIgnoreWaitId(waitId),
    closeIgnore: () => setIgnoreWaitId(null),
    toggleSlowList: () => setIsSlowListOpen((isOpen) => !isOpen),
    toggleOutsideList: () => setIsOutsideListOpen((isOpen) => !isOpen),
  };

  if (load.status === 'loading') {
    return <ShiftStateMessage key="loading" message={t('Loading…')} />;
  }

  if (load.status === 'error') {
    return (
      <ShiftStateMessage
        key="error"
        message={load.message}
        action={
          <ShiftButton
            variant="primary"
            onClick={() =>
              void handlers.current.loadOverview(handlers.current.query, {
                isRefresh: false,
              })
            }
          >
            {t('Retry')}
          </ShiftButton>
        }
      />
    );
  }

  const overview = load.overview;
  const { slowReplyMinutes, verySlowReplyMinutes } = overview.thresholds;
  const ignoreTarget =
    ignoreWaitId === null || !overview.canIgnore
      ? null
      : findWait(overview, ignoreWaitId);
  const month = readWeekMonth(query.weekStart);

  const readTableMembers = (): CrispMemberSummary[] | null => {
    if (tablePeriod === 'WEEK') {
      return overview.members;
    }

    return monthLoad.status === 'ready' && monthLoad.month === month
      ? monthLoad.members
      : null;
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        padding: '20px 24px 40px',
      }}
    >
      <CrispToolbar
        overview={overview}
        app={query.app}
        onStep={(weeks) => handlers.current.stepWeek(weeks)}
        onCurrent={() => handlers.current.showCurrentWeek()}
        onApp={(app) => handlers.current.selectApp(app)}
      />
      {overview.waiting.length === 0 ? null : (
        <CrispWaitingBanner
          key="waiting"
          waiting={overview.waiting}
          verySlowReplyMinutes={verySlowReplyMinutes}
        />
      )}
      <CrispSummaryCards overview={overview} />
      <div
        style={{
          alignItems: 'flex-start',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            flex: '999 1 780px',
            flexDirection: 'column',
            gap: 16,
            minWidth: 0,
          }}
        >
          <CrispMemberTable
            period={tablePeriod}
            periodLabel={
              tablePeriod === 'WEEK'
                ? t('This week')
                : formatMonthHeading(month)
            }
            members={readTableMembers()}
            message={monthLoad.status === 'error' ? monthLoad.message : null}
            slowReplyMinutes={slowReplyMinutes}
            onPeriod={(period) => handlers.current.selectTablePeriod(period)}
          />
          {overview.shiftGrid === null ? null : (
            <CrispShiftGridSection
              key="grid"
              grid={overview.shiftGrid}
              now={now}
              verySlowReplyMinutes={verySlowReplyMinutes}
            />
          )}
        </div>
        <aside
          style={{
            display: 'flex',
            flex: '1 1 340px',
            flexDirection: 'column',
            gap: 16,
            minWidth: 300,
          }}
        >
          <CrispWaitLists
            verySlowWaits={overview.verySlowWaits}
            slowWaits={overview.slowWaits}
            outsideShiftWaits={overview.outsideShiftWaits}
            slowReplyMinutes={slowReplyMinutes}
            verySlowReplyMinutes={verySlowReplyMinutes}
            canIgnore={overview.canIgnore}
            isBusy={isBusy}
            isSlowListOpen={isSlowListOpen}
            isOutsideListOpen={isOutsideListOpen}
            onToggleSlowList={() => handlers.current.toggleSlowList()}
            onToggleOutsideList={() => handlers.current.toggleOutsideList()}
            onIgnore={(waitId) => handlers.current.openIgnore(waitId)}
          />
          <CrispRulesCard overview={overview} />
        </aside>
      </div>
      {ignoreTarget === null ? null : (
        <ShiftNoteModal
          key={`ignore-${ignoreTarget.id}`}
          title={t('Ignore this once')}
          subtitle={t('{store} · waited {minutes} min', {
            store: readStoreLabel(
              ignoreTarget.shopDomain,
              ignoreTarget.appName,
            ),
            minutes: ignoreTarget.waitMinutes ?? '?',
          })}
          noteLabel={t('Reason (required)')}
          placeholder={t('E.g. the customer only said thanks')}
          hint={t(
            'The wait stops counting as a slow reply; the original data stays and the log records who ignored it.',
          )}
          submitLabel={t('Ignore this once')}
          isBusy={isBusy}
          onClose={() => handlers.current.closeIgnore()}
          onSubmit={(reason) =>
            handlers.current.ignoreWait(ignoreTarget.id, reason)
          }
        />
      )}
    </div>
  );
};
