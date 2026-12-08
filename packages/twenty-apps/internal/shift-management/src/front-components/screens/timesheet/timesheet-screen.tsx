import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  CS_SHIFT_TIMESHEET_CONFIRM_ROUTE_PATH,
  CS_SHIFT_TIMESHEET_EXPORT_ROUTE_PATH,
  CS_SHIFT_TIMESHEET_LOCK_ROUTE_PATH,
  CS_SHIFT_TIMESHEET_RECOMPUTE_ROUTE_PATH,
  CS_SHIFT_TIMESHEET_RESOLVE_ROUTE_PATH,
  CS_SHIFT_TIMESHEET_ROUTE_PATH,
} from '../../../constants/route-paths';
import {
  type TimesheetOverview,
  type TimesheetRowEntry,
} from '../../../types/timesheet-overview';
import { addMonthsToMonthValue } from '../../../utils/shift-calendar.util';
import { getPreviousIctMonth } from '../../../utils/timesheet-month.util';
import { CsvDownloadFrame } from '../../components/csv-download-frame';
import { ShiftButton } from '../../components/shift-button';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { ShiftNoteModal } from '../../components/shift-note-modal';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { getAppRoute, postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import {
  TimesheetDetailModal,
  type TimesheetDetailState,
} from './timesheet-detail-modal';
import { formatMonthHeading } from '../../utils/format-month-heading.util';
import {
  TimesheetDisputeCard,
  TimesheetOwnRowCard,
  TimesheetStepBar,
  TimesheetToolbar,
  TimesheetUnconfirmedCard,
} from './timesheet-sections';
import { TimesheetTable } from './timesheet-table';
import {
  listUnconfirmedRows,
  readTimesheetSteps,
} from './utils/timesheet-view.util';

type TimesheetScreenProps = { canManage: boolean };

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: TimesheetOverview };

type NoteModalMode = 'RECOMPUTE_REOPEN' | 'REOPEN' | 'REPLY' | 'DISPUTE';

type NoteModal = { mode: NoteModalMode; memberId: string };

type CsvExport = {
  key: number;
  csv: string;
  fileName: string;
  rowCount: number;
};

const findRow = (
  overview: TimesheetOverview,
  memberId: string,
): TimesheetRowEntry | null =>
  overview.rows.find((row) => row.memberId === memberId) ?? null;

// A modal whose row left the list, or no longer allows its action, closes.
const isNoteModalValid = (
  overview: TimesheetOverview,
  modal: NoteModal,
): boolean => {
  const row = findRow(overview, modal.memberId);

  if (row === null) {
    return false;
  }

  return modal.mode === 'DISPUTE'
    ? row.isOwnRow && row.isConfirmationOpen
    : row.confirmation === 'DISPUTED';
};

export const TimesheetScreen = ({ canManage }: TimesheetScreenProps) => {
  const [month, setMonth] = useState(() => getPreviousIctMonth(new Date()));
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [detail, setDetail] = useState<TimesheetDetailState | null>(null);
  const [noteModal, setNoteModal] = useState<NoteModal | null>(null);
  const [csvExport, setCsvExport] = useState<CsvExport | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const requestGeneration = useRef(0);
  const detailGeneration = useRef(0);

  const loadOverview = async (
    nextMonth: string,
    { isRefresh }: { isRefresh: boolean },
  ) => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const result = await getAppRoute<TimesheetOverview & { success: true }>(
        CS_SHIFT_TIMESHEET_ROUTE_PATH,
        { month: nextMonth },
      );

      if (requestGeneration.current !== generation) {
        return;
      }

      setLoad({ status: 'ready', overview: result });
      setNoteModal((current) =>
        current !== null && isNoteModalValid(result, current) ? current : null,
      );
      setDetail((current) =>
        current !== null && findRow(result, current.memberId) !== null
          ? current
          : null,
      );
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

  const loadDetail = async (memberId: string) => {
    const generation = ++detailGeneration.current;

    setDetail({ status: 'loading', memberId });

    try {
      const result = await getAppRoute<TimesheetOverview & { success: true }>(
        CS_SHIFT_TIMESHEET_ROUTE_PATH,
        { month, memberId },
      );

      if (detailGeneration.current === generation) {
        setDetail({
          status: 'ready',
          memberId,
          shifts: result.detail?.shifts ?? [],
        });
      }
    } catch (error) {
      if (detailGeneration.current === generation) {
        setDetail({ status: 'error', memberId, message: readErrorText(error) });
      }
    }
  };

  useEffect(() => {
    void loadOverview(month, { isRefresh: false });
  }, []);

  const stepMonth = (months: number) => {
    const nextMonth = addMonthsToMonthValue(month, months);

    setMonth(nextMonth);
    // The file and the open row belong to the old month.
    setCsvExport(null);
    setNoteModal(null);
    detailGeneration.current += 1;
    setDetail(null);
    void loadOverview(nextMonth, { isRefresh: false });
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

    await loadOverview(month, { isRefresh: true });
    busyRef.current = false;
    setIsBusy(false);
  };

  const notify = (message: string) =>
    void enqueueSnackbar({ variant: 'success', message });

  const setLock = (locked: boolean) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_TIMESHEET_LOCK_ROUTE_PATH, { month, locked });
      setCsvExport(null);
      notify(locked ? t('The month is locked.') : t('The month is unlocked.'));
    });

  const recompute = () =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_TIMESHEET_RECOMPUTE_ROUTE_PATH, { month });
      setCsvExport(null);
      notify(t('The month is recomputed.'));
    });

  const exportCsv = () =>
    void runAction(async () => {
      setCsvExport(null);

      const result = await getAppRoute<{
        success: true;
        csv: string;
        fileName: string;
        rowCount: number;
      }>(CS_SHIFT_TIMESHEET_EXPORT_ROUTE_PATH, { month });

      setCsvExport({
        key: Date.now(),
        csv: result.csv,
        fileName: result.fileName,
        rowCount: result.rowCount,
      });
    });

  const confirmOwnRow = () =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_TIMESHEET_CONFIRM_ROUTE_PATH, {
        month,
        action: 'CONFIRM',
      });
      setCsvExport(null);
      notify(t('Thanks, your timesheet is confirmed.'));
    });

  const submitNote = (modal: NoteModal, note: string) =>
    void runAction(async () => {
      if (modal.mode === 'DISPUTE') {
        await postAppRoute(CS_SHIFT_TIMESHEET_CONFIRM_ROUTE_PATH, {
          month,
          action: 'DISPUTE',
          note,
        });
        notify(t('Your dispute is sent to the managers.'));
      } else {
        await postAppRoute(CS_SHIFT_TIMESHEET_RESOLVE_ROUTE_PATH, {
          month,
          memberId: modal.memberId,
          resolutionNote: note,
          recompute: modal.mode === 'RECOMPUTE_REOPEN',
          reopen: modal.mode !== 'REPLY',
        });
        notify(
          modal.mode === 'REPLY'
            ? t('Reply saved.')
            : t('Reopened for confirmation.'),
        );
      }

      setCsvExport(null);
      setNoteModal(null);
    });

  const openDetail = (memberId: string) => void loadDetail(memberId);

  const closeDetail = () => {
    detailGeneration.current += 1;
    setDetail(null);
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({
    month,
    loadOverview,
    loadDetail,
    stepMonth,
    setLock,
    recompute,
    exportCsv,
    confirmOwnRow,
    submitNote,
    openDetail,
    closeDetail,
    openNote: (modal: NoteModal) => setNoteModal(modal),
    closeNote: () => setNoteModal(null),
  });

  handlers.current = {
    month,
    loadOverview,
    loadDetail,
    stepMonth,
    setLock,
    recompute,
    exportCsv,
    confirmOwnRow,
    submitNote,
    openDetail,
    closeDetail,
    openNote: (modal: NoteModal) => setNoteModal(modal),
    closeNote: () => setNoteModal(null),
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
              void handlers.current.loadOverview(handlers.current.month, {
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
  const ownRow = overview.rows.find((row) => row.isOwnRow) ?? null;
  const disputedRows = overview.rows.filter(
    (row) => row.confirmation === 'DISPUTED',
  );
  const deadlineDate = readTimesheetSteps(overview).confirm.deadlineDate;
  const noteRow =
    noteModal === null || !isNoteModalValid(overview, noteModal)
      ? null
      : findRow(overview, noteModal.memberId);
  const detailRow = detail === null ? null : findRow(overview, detail.memberId);

  const renderNoteModal = () => {
    if (noteModal === null || noteRow === null) {
      return null;
    }

    const name = noteRow.memberName ?? '—';
    const common = {
      isBusy,
      onClose: () => handlers.current.closeNote(),
      onSubmit: (note: string) => handlers.current.submitNote(noteModal, note),
    };

    switch (noteModal.mode) {
      case 'DISPUTE':
        return (
          <ShiftNoteModal
            key={`dispute-${noteModal.memberId}`}
            {...common}
            title={t('Dispute your timesheet')}
            subtitle={formatMonthHeading(overview.month)}
            noteLabel={t('What is wrong (required)')}
            placeholder={t(
              'E.g. on 18/11 I worked 00:00–02:00 but the sheet shows 0h',
            )}
            submitLabel={t('Send dispute')}
          />
        );
      case 'RECOMPUTE_REOPEN':
        return (
          <ShiftNoteModal
            key={`recompute-${noteModal.memberId}`}
            {...common}
            title={t('Recompute & reopen for {name} to confirm', { name })}
            subtitle={noteRow.disputeNote ?? undefined}
            noteLabel={t('Reply to {name} (required)', { name })}
            hint={t(
              'Fix the attendance first; the row is recomputed from the shifts and {name} confirms again.',
              { name },
            )}
            submitLabel={t('Recompute & reopen')}
          />
        );
      case 'REOPEN':
        return (
          <ShiftNoteModal
            key={`reopen-${noteModal.memberId}`}
            {...common}
            title={t('Reopen for confirmation')}
            subtitle={noteRow.disputeNote ?? undefined}
            noteLabel={t('Reply to {name} (required)', { name })}
            hint={t('The figures stay; {name} confirms again.', { name })}
            submitLabel={t('Reopen for confirmation')}
          />
        );
      case 'REPLY':
        return (
          <ShiftNoteModal
            key={`reply-${noteModal.memberId}`}
            {...common}
            title={t('Reply')}
            subtitle={noteRow.disputeNote ?? undefined}
            noteLabel={t('Reply to {name} (required)', { name })}
            hint={t('The row stays disputed.')}
            submitLabel={t('Send reply')}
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
      <TimesheetToolbar
        overview={overview}
        canManage={canManage}
        isBusy={isBusy}
        download={
          csvExport === null ? null : (
            <CsvDownloadFrame
              key={`csv-${csvExport.key}`}
              csv={csvExport.csv}
              fileName={csvExport.fileName}
              label={t('Download timesheet ({count} CS)', {
                count: csvExport.rowCount,
              })}
              width={220}
            />
          )
        }
        onStepMonth={(months) => handlers.current.stepMonth(months)}
        onLock={(locked) => handlers.current.setLock(locked)}
        onRecompute={() => handlers.current.recompute()}
        onExport={() => handlers.current.exportCsv()}
      />
      {canManage ? (
        <div
          key="manager-layout"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <TimesheetStepBar overview={overview} scope={{ kind: 'TEAM' }} />
          <div
            style={{
              alignItems: 'flex-start',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 16,
            }}
          >
            <div style={{ flex: '999 1 820px', minWidth: 0 }}>
              <TimesheetTable
                overview={overview}
                onOpenRow={(memberId) => handlers.current.openDetail(memberId)}
              />
            </div>
            <aside
              style={{
                display: 'flex',
                flex: '1 1 320px',
                flexDirection: 'column',
                gap: 16,
                minWidth: 280,
              }}
            >
              {canManage
                ? disputedRows.map((row) => (
                    <TimesheetDisputeCard
                      key={`dispute-${row.id}`}
                      row={row}
                      isLocked={overview.isLocked}
                      isBusy={isBusy}
                      onRecomputeAndReopen={(memberId) =>
                        handlers.current.openNote({
                          mode: 'RECOMPUTE_REOPEN',
                          memberId,
                        })
                      }
                      onReopen={(memberId) =>
                        handlers.current.openNote({ mode: 'REOPEN', memberId })
                      }
                      onReply={(memberId) =>
                        handlers.current.openNote({ mode: 'REPLY', memberId })
                      }
                    />
                  ))
                : null}
              {canManage && overview.rows.length > 0 ? (
                <TimesheetUnconfirmedCard
                  key="unconfirmed"
                  rows={listUnconfirmedRows(overview.rows)}
                />
              ) : null}
            </aside>
          </div>
        </div>
      ) : (
        <div
          key="member-layout"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            maxWidth: 560,
          }}
        >
          <TimesheetStepBar
            overview={overview}
            scope={{ kind: 'OWN_ROW', row: ownRow }}
          />
          {ownRow === null ? (
            <span
              key="no-own-row"
              style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 13 }}
            >
              {t('You have no timesheet for this month.')}
            </span>
          ) : (
            <TimesheetOwnRowCard
              key={`own-${ownRow.id}`}
              row={ownRow}
              deadlineDate={deadlineDate}
              isBusy={isBusy}
              onConfirm={() => handlers.current.confirmOwnRow()}
              onDispute={() =>
                handlers.current.openNote({
                  mode: 'DISPUTE',
                  memberId: ownRow.memberId ?? '',
                })
              }
              onOpenDetail={() =>
                handlers.current.openDetail(ownRow.memberId ?? '')
              }
            />
          )}
        </div>
      )}
      {detail === null || detailRow === null ? null : (
        <TimesheetDetailModal
          key={`detail-${detail.memberId}`}
          title={`${detailRow.memberName ?? '—'} · ${formatMonthHeading(overview.month)}`}
          detail={detail}
          onRetry={() => void handlers.current.loadDetail(detail.memberId)}
          onClose={() => handlers.current.closeDetail()}
        />
      )}
      {renderNoteModal()}
    </div>
  );
};
