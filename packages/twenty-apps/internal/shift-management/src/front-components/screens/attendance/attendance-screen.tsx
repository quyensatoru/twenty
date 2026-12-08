import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  CS_SHIFT_ATTENDANCE_ADD_MANUAL_ROUTE_PATH,
  CS_SHIFT_ATTENDANCE_EDIT_ROUTE_PATH,
  CS_SHIFT_ATTENDANCE_EXPORT_ROUTE_PATH,
  CS_SHIFT_ATTENDANCE_ROUTE_PATH,
  CS_SHIFT_REQUEST_DECIDE_ROUTE_PATH,
} from '../../../constants/route-paths';
import {
  type AttendanceDetail,
  type AttendanceOverview,
  type AttendancePendingFix,
  type AttendanceRecord,
} from '../../../types/attendance-overview';
import { type AttendanceFilter } from '../../../utils/filter-attendance-rows.util';
import { addDaysToIsoDate } from '../../../utils/shift-calendar.util';
import { CsvDownloadFrame } from '../../components/csv-download-frame';
import { ShiftButton } from '../../components/shift-button';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  AppRouteError,
  getAppRoute,
  postAppRoute,
} from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { type HashRoute } from '../../utils/read-hash-route.util';
import { MY_SHIFT_CARD_STYLE } from '../my-shift/my-shift-layout';
import { AttendanceDrawer, type AttendancePunches } from './attendance-drawer';
import {
  AttendanceManualModal,
  type ManualAttendanceInput,
} from './attendance-manual-modal';
import {
  ALL_OPTION,
  AttendanceFilters,
  AttendanceOnDutyStrip,
  AttendanceTable,
  AttendanceToolbar,
} from './attendance-sections';
import { shiftWeekStart } from './utils/attendance-view.util';

const PAGE_SIZE = 20;
const SHIFT_NOT_FOUND = 'Shift not found.';

type AttendanceScreenProps = {
  route: HashRoute;
  onClearLink: () => void;
};

type AttendanceQuery = {
  weekStart: string | null;
  filter: AttendanceFilter;
  memberFilter: string;
  templateFilter: string;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: AttendanceOverview };

type DetailState =
  | { status: 'closed' }
  | { status: 'loading'; shiftId: string }
  | { status: 'error'; shiftId: string; message: string }
  | { status: 'ready'; shiftId: string; detail: AttendanceDetail };

const WEEK_LAST_DAY_OFFSET = 6;

const toRouteQuery = (query: AttendanceQuery): Record<string, string> => ({
  ...(query.weekStart === null
    ? {}
    : {
        fromDate: query.weekStart,
        toDate: addDaysToIsoDate(query.weekStart, WEEK_LAST_DAY_OFFSET),
      }),
  filter: query.filter,
  ...(query.memberFilter === ALL_OPTION
    ? {}
    : { memberId: query.memberFilter }),
  ...(query.templateFilter === ALL_OPTION
    ? {}
    : { shiftTemplateId: query.templateFilter }),
});

export const AttendanceScreen = ({
  route,
  onClearLink,
}: AttendanceScreenProps) => {
  const [query, setQuery] = useState<AttendanceQuery>({
    weekStart: null,
    filter: 'ALL',
    memberFilter: ALL_OPTION,
    templateFilter: ALL_OPTION,
  });
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [detail, setDetail] = useState<DetailState>({ status: 'closed' });
  const [manualKey, setManualKey] = useState<number | null>(null);
  const [csvExport, setCsvExport] = useState<{
    key: number;
    csv: string;
    fileName: string;
    rowCount: number;
  } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const requestGeneration = useRef(0);
  const detailGeneration = useRef(0);

  const loadOverview = async (
    nextQuery: AttendanceQuery,
    { isRefresh }: { isRefresh: boolean },
  ) => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const result = await getAppRoute<AttendanceOverview & { success: true }>(
        CS_SHIFT_ATTENDANCE_ROUTE_PATH,
        toRouteQuery(nextQuery),
      );

      if (requestGeneration.current === generation) {
        setLoad({ status: 'ready', overview: result });
      }
    } catch (error) {
      if (requestGeneration.current !== generation) {
        return;
      }

      if (isRefresh) {
        void enqueueSnackbar({
          variant: 'error',
          message: readErrorText(error),
        });
      } else {
        setLoad({ status: 'error', message: readErrorText(error) });
      }
    }
  };

  const loadDetail = async (
    shiftId: string,
    { isRefresh }: { isRefresh: boolean },
  ) => {
    const generation = ++detailGeneration.current;

    if (!isRefresh) {
      setDetail({ status: 'loading', shiftId });
    }

    try {
      const result = await getAppRoute<AttendanceDetail & { success: true }>(
        CS_SHIFT_ATTENDANCE_ROUTE_PATH,
        { shiftId },
      );

      if (detailGeneration.current === generation) {
        setDetail({ status: 'ready', shiftId, detail: result });
      }
    } catch (error) {
      if (detailGeneration.current !== generation) {
        return;
      }

      // The record is gone since the list was read: close the drawer.
      if (error instanceof AppRouteError && error.message === SHIFT_NOT_FOUND) {
        setDetail({ status: 'closed' });
        void enqueueSnackbar({
          variant: 'error',
          message: readErrorText(error),
        });

        return;
      }

      setDetail({ status: 'error', shiftId, message: readErrorText(error) });
    }
  };

  useEffect(() => {
    void loadOverview(query, { isRefresh: false });
  }, []);

  // A notification link names the record to open; the address is cleared
  // once read so a reload does not reopen it.
  useEffect(() => {
    if (route.shiftId === null) {
      return;
    }

    void loadDetail(route.shiftId, { isRefresh: false });
    onClearLink();
  }, [route.shiftId]);

  const changeQuery = (patch: Partial<AttendanceQuery>) => {
    const nextQuery = { ...query, ...patch };

    setQuery(nextQuery);
    setVisibleCount(PAGE_SIZE);
    // The file belongs to the old range and filters.
    setCsvExport(null);
    void loadOverview(nextQuery, { isRefresh: false });
  };

  const readWeekStart = (): string | null =>
    query.weekStart ??
    (load.status === 'ready' ? load.overview.fromDate : null);

  const stepWeek = (weeks: number) => {
    const weekStart = readWeekStart();

    if (weekStart !== null) {
      changeQuery({ weekStart: shiftWeekStart(weekStart, weeks) });
    }
  };

  const reloadAll = async () => {
    await Promise.all([
      loadOverview(query, { isRefresh: true }),
      detail.status === 'closed'
        ? Promise.resolve()
        : loadDetail(detail.shiftId, { isRefresh: true }),
    ]);
  };

  // Resolves true when the work went through. Either way the screen reloads:
  // a refusal may come from state this screen has not seen yet.
  const runAction = async (
    work: () => Promise<void>,
    { reload }: { reload: boolean } = { reload: true },
  ): Promise<boolean> => {
    if (busyRef.current) {
      return false;
    }

    busyRef.current = true;
    setIsBusy(true);
    let isDone = false;

    try {
      await work();
      isDone = true;
    } catch (error) {
      void enqueueSnackbar({ variant: 'error', message: readErrorText(error) });
    }

    if (reload) {
      await reloadAll();
    }

    busyRef.current = false;
    setIsBusy(false);

    return isDone;
  };

  const decideFix = (
    fix: AttendancePendingFix,
    decision: 'APPROVE' | 'REJECT',
    note: string,
    punches: AttendancePunches = {},
  ) =>
    runAction(async () => {
      await postAppRoute(CS_SHIFT_REQUEST_DECIDE_ROUTE_PATH, {
        requestId: fix.requestId,
        decision,
        note,
        ...punches,
      });
      void enqueueSnackbar({
        variant: 'success',
        message:
          decision === 'APPROVE'
            ? t('Attendance fix approved.')
            : t('Attendance fix refused.'),
      });
    });

  const editRecord = (shiftId: string, punches: AttendancePunches) =>
    runAction(async () => {
      await postAppRoute(CS_SHIFT_ATTENDANCE_EDIT_ROUTE_PATH, {
        shiftId,
        ...punches,
      });
      void enqueueSnackbar({
        variant: 'success',
        message: t('Attendance saved.'),
      });
    });

  const saveTimes = (punches: AttendancePunches, note: string) => {
    if (detail.status !== 'ready') {
      return Promise.resolve(false);
    }

    const { pendingFix, record } = detail.detail;

    return pendingFix === null
      ? editRecord(record.id, punches)
      : decideFix(pendingFix, 'APPROVE', note, punches);
  };

  const closeAtEnd = (record: AttendanceRecord) => {
    if (record.endsAt !== null) {
      void editRecord(record.id, { checkOutAt: record.endsAt });
    }
  };

  const addManual = (input: ManualAttendanceInput) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_ATTENDANCE_ADD_MANUAL_ROUTE_PATH, input);
      setManualKey(null);
      void enqueueSnackbar({
        variant: 'success',
        message: t('Manual record added.'),
      });
    });

  const exportCsv = () =>
    void runAction(
      async () => {
        setCsvExport(null);

        const result = await getAppRoute<{
          success: true;
          csv: string;
          fileName: string;
          rowCount: number;
        }>(CS_SHIFT_ATTENDANCE_EXPORT_ROUTE_PATH, toRouteQuery(query));

        setCsvExport({
          key: Date.now(),
          csv: result.csv,
          fileName: result.fileName,
          rowCount: result.rowCount,
        });
      },
      { reload: false },
    );

  const selectRecord = (shiftId: string) => {
    if (detail.status !== 'closed' && detail.shiftId === shiftId) {
      return;
    }

    void loadDetail(shiftId, { isRefresh: false });
  };

  const closeDetail = () => {
    detailGeneration.current += 1;
    setDetail({ status: 'closed' });
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({
    loadOverview,
    loadDetail,
    changeQuery,
    stepWeek,
    selectRecord,
    closeDetail,
    decideFix,
    saveTimes,
    closeAtEnd,
    addManual,
    exportCsv,
    query,
  });

  handlers.current = {
    loadOverview,
    loadDetail,
    changeQuery,
    stepWeek,
    selectRecord,
    closeDetail,
    decideFix,
    saveTimes,
    closeAtEnd,
    addManual,
    exportCsv,
    query,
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

  const renderDrawer = () => {
    switch (detail.status) {
      case 'closed':
        return (
          <div
            key="closed"
            style={{
              ...MY_SHIFT_CARD_STYLE,
              color: SHIFT_TOKENS.textSecondary,
              padding: 16,
            }}
          >
            {t('Pick a record to see its details and history.')}
          </div>
        );
      case 'loading':
        return (
          <div key={`loading-${detail.shiftId}`} style={MY_SHIFT_CARD_STYLE}>
            <ShiftStateMessage message={t('Loading…')} />
          </div>
        );
      case 'error':
        return (
          <div key={`error-${detail.shiftId}`} style={MY_SHIFT_CARD_STYLE}>
            <ShiftStateMessage
              message={detail.message}
              action={
                <ShiftButton
                  variant="primary"
                  onClick={() =>
                    void handlers.current.loadDetail(detail.shiftId, {
                      isRefresh: false,
                    })
                  }
                >
                  {t('Retry')}
                </ShiftButton>
              }
            />
          </div>
        );
      case 'ready':
        return (
          <AttendanceDrawer
            key={`drawer-${detail.shiftId}-${detail.detail.pendingFix?.requestId ?? 'none'}`}
            detail={detail.detail}
            canManage={overview.canManage}
            isBusy={isBusy}
            onClose={() => handlers.current.closeDetail()}
            onApproveFix={(fix, note) =>
              void handlers.current.decideFix(fix, 'APPROVE', note)
            }
            onRefuseFix={(fix, note) =>
              void handlers.current.decideFix(fix, 'REJECT', note)
            }
            onCloseAtEnd={(record) => handlers.current.closeAtEnd(record)}
            onSaveTimes={(punches, note) =>
              handlers.current.saveTimes(punches, note)
            }
          />
        );
    }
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
      <AttendanceToolbar
        fromDate={overview.fromDate}
        toDate={overview.toDate}
        canManage={overview.canManage}
        isBusy={isBusy}
        onStep={(weeks) => handlers.current.stepWeek(weeks)}
        onCurrent={() => handlers.current.changeQuery({ weekStart: null })}
        onExport={() => handlers.current.exportCsv()}
        onAddManual={() => setManualKey(Date.now())}
        download={
          csvExport === null ? null : (
            <CsvDownloadFrame
              key={`csv-${csvExport.key}`}
              csv={csvExport.csv}
              fileName={csvExport.fileName}
              label={t('Download CSV ({count} records)', {
                count: csvExport.rowCount,
              })}
            />
          )
        }
      />
      <AttendanceOnDutyStrip
        now={overview.now}
        onDuty={overview.onDuty}
        nextShifts={overview.nextShifts}
      />
      <div
        style={{
          alignItems: 'flex-start',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <section
          style={{
            display: 'flex',
            flex: '999 1 640px',
            flexDirection: 'column',
            gap: 12,
            minWidth: 0,
          }}
        >
          <AttendanceFilters
            overview={overview}
            memberFilter={query.memberFilter}
            templateFilter={query.templateFilter}
            onFilter={(filter) => handlers.current.changeQuery({ filter })}
            onMemberFilter={(memberFilter) =>
              handlers.current.changeQuery({ memberFilter })
            }
            onTemplateFilter={(templateFilter) =>
              handlers.current.changeQuery({ templateFilter })
            }
          />
          <AttendanceTable
            overview={overview}
            visibleCount={visibleCount}
            selectedShiftId={detail.status === 'closed' ? null : detail.shiftId}
            onSelect={(shiftId) => handlers.current.selectRecord(shiftId)}
            onShowMore={() => setVisibleCount((count) => count + PAGE_SIZE)}
          />
        </section>
        <aside
          style={{
            display: 'flex',
            flex: '1 1 340px',
            flexDirection: 'column',
            gap: 16,
            minWidth: 300,
          }}
        >
          {renderDrawer()}
        </aside>
      </div>
      {manualKey === null || !overview.canManage ? null : (
        <AttendanceManualModal
          key={`manual-${manualKey}`}
          members={overview.members}
          templates={overview.templates}
          today={overview.today}
          isBusy={isBusy}
          onClose={() => setManualKey(null)}
          onSubmit={(input) => handlers.current.addManual(input)}
        />
      )}
    </div>
  );
};
