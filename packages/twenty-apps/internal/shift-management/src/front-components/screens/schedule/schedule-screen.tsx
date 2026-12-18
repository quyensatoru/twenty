import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  CS_SHIFT_CANCEL_SEEN_ROUTE_PATH,
  CS_SHIFT_REQUEST_CLAIM_ROUTE_PATH,
  CS_SHIFT_SCHEDULE_ADD_OT_ROUTE_PATH,
  CS_SHIFT_SCHEDULE_ASSIGN_ROUTE_PATH,
  CS_SHIFT_SCHEDULE_EDIT_ROUTE_PATH,
  CS_SHIFT_SCHEDULE_REMIND_ROUTE_PATH,
  CS_SHIFT_SCHEDULE_ROUTE_PATH,
} from '../../../constants/route-paths';
import { type RequestMessage } from '../../../types/request-message';
import {
  type ScheduleEmptySlot,
  type ScheduleOverview,
} from '../../../types/schedule-overview';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { type ShiftTabKey } from '../../../utils/get-shift-tabs.util';
import { type ShiftRole } from '../../../utils/resolve-shift-role.util';
import {
  addDaysToIsoDate,
  addMonthsToMonthValue,
  getIctMonthValue,
} from '../../../utils/shift-calendar.util';
import { getTodayIct } from '../../../utils/shift-time.util';
import { getWeekStart } from '../../../utils/shift-week-window.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { getAppRoute, postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { getIsoWeekNumber } from '../register/utils/registration-status.util';
import {
  ScheduleAssignModal,
  type ScheduleAssignInput,
} from './schedule-assign-modal';
import { EmptySlotsBanner, LateCancelBanners } from './schedule-banners';
import {
  ScheduleEditModal,
  type ScheduleEditInput,
  type ScheduleEditItem,
} from './schedule-edit-modal';
import { ScheduleMonthCalendar } from './schedule-month-calendar';
import { ScheduleOtModal, type ScheduleOtInput } from './schedule-ot-modal';
import { MemberHoursCard, RegistrationSideCard } from './schedule-side-cards';
import { ScheduleSummaryCards } from './schedule-summary-cards';
import { ScheduleLegend, ScheduleTable } from './schedule-table';
import { ALL_MEMBERS_FILTER, ScheduleToolbar } from './schedule-toolbar';

type ScheduleScreenProps = {
  role: ShiftRole;
  onOpenTab: (tab: ShiftTabKey) => void;
};

type ScheduleQuery =
  { mode: 'WEEK'; weekStart: string } | { mode: 'MONTH'; month: string };

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: ScheduleOverview };

type ScheduleModal = 'assign' | 'ot' | 'edit' | null;

type ScheduleRemindResult = { success: true; sentCount: number };

type ScheduleAssignResult = {
  success: true;
  warnings?: RequestMessage[];
  // Claim route only: false when the claim waits for a manager's decision.
  isApproved?: boolean;
};

const LAST_DAY_OFFSET = 6;
const DAYS_PER_WEEK = 7;
// The Thursday decides which month a week belongs to, as ISO weeks do.
const THURSDAY_OFFSET = 3;

const readCurrentWeek = () => getWeekStart(getTodayIct(new Date()));

const toQueryParameters = (query: ScheduleQuery): Record<string, string> =>
  query.mode === 'WEEK'
    ? { weekStart: query.weekStart }
    : { month: query.month };

export const ScheduleScreen = ({ role, onOpenTab }: ScheduleScreenProps) => {
  const [query, setQuery] = useState<ScheduleQuery>(() => ({
    mode: 'WEEK',
    weekStart: readCurrentWeek(),
  }));
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [memberFilter, setMemberFilter] = useState(ALL_MEMBERS_FILTER);
  const [modal, setModal] = useState<ScheduleModal>(null);
  const [assignSlotKey, setAssignSlotKey] = useState<string | null>(null);
  const [editItem, setEditItem] = useState<ScheduleEditItem | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const requestGeneration = useRef(0);

  const loadOverview = async (
    nextQuery: ScheduleQuery,
    { isRefresh }: { isRefresh: boolean },
  ) => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const result = await getAppRoute<ScheduleOverview & { success: true }>(
        CS_SHIFT_SCHEDULE_ROUTE_PATH,
        toQueryParameters(nextQuery),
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

  useEffect(() => {
    void loadOverview(query, { isRefresh: false });
  }, []);

  const showQuery = (nextQuery: ScheduleQuery) => {
    setQuery(nextQuery);
    void loadOverview(nextQuery, { isRefresh: false });
  };

  const step = (delta: number) =>
    showQuery(
      query.mode === 'WEEK'
        ? {
            mode: 'WEEK',
            weekStart: addDaysToIsoDate(query.weekStart, delta * DAYS_PER_WEEK),
          }
        : { mode: 'MONTH', month: addMonthsToMonthValue(query.month, delta) },
    );

  const showCurrent = () =>
    showQuery(
      query.mode === 'WEEK'
        ? { mode: 'WEEK', weekStart: readCurrentWeek() }
        : { mode: 'MONTH', month: getIctMonthValue(new Date()) },
    );

  const selectMode = (mode: 'WEEK' | 'MONTH') => {
    if (mode === query.mode) {
      return;
    }

    if (query.mode === 'WEEK') {
      showQuery({
        mode: 'MONTH',
        month: addDaysToIsoDate(query.weekStart, THURSDAY_OFFSET).slice(0, 7),
      });

      return;
    }

    const currentWeek = readCurrentWeek();

    showQuery({
      mode: 'WEEK',
      weekStart:
        getTodayIct(new Date()).slice(0, 7) === query.month
          ? currentWeek
          : getWeekStart(`${query.month}-01`),
    });
  };

  const refresh = () => loadOverview(query, { isRefresh: true });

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
      // The refusal may come from state this screen has not seen yet.
      await refresh();
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const markSeen = (shiftId: string) =>
    runAction(async () => {
      await postAppRoute(CS_SHIFT_CANCEL_SEEN_ROUTE_PATH, { shiftId });
      await refresh();
    });

  const remindEmptySlots = () =>
    runAction(async () => {
      if (query.mode !== 'WEEK') {
        return;
      }

      const result = await postAppRoute<ScheduleRemindResult>(
        CS_SHIFT_SCHEDULE_REMIND_ROUTE_PATH,
        { mode: 'EMPTY_SLOTS', weekStart: query.weekStart },
      );

      void enqueueSnackbar({
        variant: 'success',
        message:
          result.sentCount > 0
            ? t('Posted the empty shifts to the CTV group.')
            : t('Already posted a moment ago.'),
      });
    });

  const remindNotSubmitted = () =>
    runAction(async () => {
      const result = await postAppRoute<ScheduleRemindResult>(
        CS_SHIFT_SCHEDULE_REMIND_ROUTE_PATH,
        { mode: 'NOT_SUBMITTED' },
      );

      void enqueueSnackbar({
        variant: 'success',
        message:
          result.sentCount > 0
            ? t('Reminded {count} CS.', { count: result.sentCount })
            : t('Already reminded a moment ago.'),
      });
    });

  const assign = ({ slot, memberId }: ScheduleAssignInput) =>
    runAction(async () => {
      // An open piece of an existing row is assigned as a manager claim.
      const result =
        slot.openShiftId === null
          ? await postAppRoute<ScheduleAssignResult>(
              CS_SHIFT_SCHEDULE_ASSIGN_ROUTE_PATH,
              {
                shiftTemplateId: slot.shiftTemplateId,
                date: slot.date,
                memberId,
              },
            )
          : await postAppRoute<ScheduleAssignResult>(
              CS_SHIFT_REQUEST_CLAIM_ROUTE_PATH,
              {
                shiftId: slot.openShiftId,
                memberId,
                startTime: slot.startTime,
                endTime: slot.endTime,
              },
            );

      setModal(null);
      void enqueueSnackbar({
        variant: 'success',
        message: [
          result.isApproved === false
            ? t('The claim was sent and is waiting for approval.')
            : t('Assigned.'),
          ...(result.warnings ?? []).map((warning) =>
            t(warning.message, warning.values),
          ),
        ].join(' '),
      });
      await refresh();
    });

  const addOt = (input: ScheduleOtInput) =>
    runAction(async () => {
      await postAppRoute(CS_SHIFT_SCHEDULE_ADD_OT_ROUTE_PATH, input);
      setModal(null);
      void enqueueSnackbar({ variant: 'success', message: t('OT added.') });
      await refresh();
    });

  const editShift = (input: ScheduleEditInput) =>
    runAction(async () => {
      const result = await postAppRoute<{
        success: true;
        warnings?: RequestMessage[];
      }>(CS_SHIFT_SCHEDULE_EDIT_ROUTE_PATH, input);

      setModal(null);
      void enqueueSnackbar({
        variant: 'success',
        message: [
          input.memberId === null
            ? t('Removed the CS from the shift.')
            : t('Shift updated.'),
          ...(result.warnings ?? []).map((warning) =>
            t(warning.message, warning.values),
          ),
        ].join(' '),
      });
      await refresh();
    });

  const viewRegistration = (registrationWeek: string) => {
    if (role === 'CS') {
      onOpenTab('register');

      return;
    }

    showQuery({ mode: 'WEEK', weekStart: registrationWeek });
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({
    loadOverview,
    step,
    showCurrent,
    selectMode,
    markSeen,
    remindEmptySlots,
    remindNotSubmitted,
    assign,
    addOt,
    editShift,
    viewRegistration,
    onOpenTab,
  });

  handlers.current = {
    loadOverview,
    step,
    showCurrent,
    selectMode,
    markSeen,
    remindEmptySlots,
    remindNotSubmitted,
    assign,
    addOt,
    editShift,
    viewRegistration,
    onOpenTab,
  };

  const heading =
    query.mode === 'WEEK'
      ? t('Week {weekNumber}', {
          weekNumber: getIsoWeekNumber(query.weekStart),
        })
      : t('Month {month}/{year}', {
          month: query.month.slice(5, 7),
          year: query.month.slice(0, 4),
        });
  const rangeText =
    query.mode === 'WEEK'
      ? `${formatDayMonth(query.weekStart)} – ${formatDayMonth(
          addDaysToIsoDate(query.weekStart, LAST_DAY_OFFSET),
        )}/${addDaysToIsoDate(query.weekStart, LAST_DAY_OFFSET).slice(0, 4)}`
      : '';
  const overview = load.status === 'ready' ? load.overview : null;
  const registrationWeek =
    overview?.registration.weekStart ??
    addDaysToIsoDate(readCurrentWeek(), DAYS_PER_WEEK);

  const toolbar = (
    <ScheduleToolbar
      heading={heading}
      rangeText={rangeText}
      mode={query.mode}
      members={overview?.members.filter((member) => member.role === 'CS') ?? []}
      memberFilter={memberFilter}
      canManage={overview?.canManage === true}
      registrationWeekNumber={getIsoWeekNumber(registrationWeek)}
      onStep={(delta) => handlers.current.step(delta)}
      onCurrent={() => handlers.current.showCurrent()}
      onSelectMode={(mode) => handlers.current.selectMode(mode)}
      onFilter={setMemberFilter}
      onAddOt={() => setModal('ot')}
      onViewRegistration={() =>
        handlers.current.viewRegistration(registrationWeek)
      }
    />
  );

  const renderBody = () => {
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
                void handlers.current.loadOverview(query, { isRefresh: false })
              }
            >
              {t('Retry')}
            </ShiftButton>
          }
        />
      );
    }

    const data = load.overview;
    const filter = memberFilter === ALL_MEMBERS_FILTER ? null : memberFilter;
    const holidayByDate = new Map(
      data.holidays.map((holiday) => [holiday.date, holiday]),
    );
    const assignableMembers = data.members.filter(
      (member) => member.role === 'CS',
    );
    const assignSlot = data.canManage
      ? (slot: ScheduleEmptySlot) => {
          setAssignSlotKey(slot.key);
          setModal('assign');
        }
      : undefined;
    const openEdit = data.canManage
      ? (item: ScheduleEditItem) => {
          setEditItem(item);
          setModal('edit');
        }
      : undefined;

    return (
      <div
        key="ready"
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <ScheduleSummaryCards
          overview={data}
          onOpenAttendance={
            data.canManage
              ? () => handlers.current.onOpenTab('attendance')
              : null
          }
        />
        {data.canManage ? (
          <LateCancelBanners
            key="late-cancels"
            lateCancels={data.lateCancels}
            isBusy={isBusy}
            onSeen={(shiftId) => void handlers.current.markSeen(shiftId)}
          />
        ) : null}
        {data.canManage && data.emptySlots.length > 0 ? (
          <EmptySlotsBanner
            key="empty-slots"
            emptySlots={data.emptySlots}
            isBusy={isBusy}
            canRemind={data.mode === 'WEEK'}
            onAssign={() => {
              setAssignSlotKey(null);
              setModal('assign');
            }}
            onRemind={() => void handlers.current.remindEmptySlots()}
          />
        ) : null}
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
              flex: '999 1 760px',
              flexDirection: 'column',
              gap: 16,
              minWidth: 0,
            }}
          >
            {data.tables === null ? null : (
              <div
                key="week"
                style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
              >
                <ScheduleTable
                  title={t('Weekdays (Mon – Fri)')}
                  subtitle={t(
                    'CS work fixed time slots; hours are filled in ahead.',
                  )}
                  table={data.tables.weekday}
                  today={data.today}
                  holidayByDate={holidayByDate}
                  memberFilter={filter}
                  emptySlots={data.emptySlots}
                  onAssignSlot={assignSlot}
                  onEditItem={openEdit}
                  minWidth={880}
                />
                <ScheduleTable
                  title={t('Weekend (Sat – Sun)')}
                  subtitle={t('Free registration, one CS per shift.')}
                  table={data.tables.weekend}
                  today={data.today}
                  holidayByDate={holidayByDate}
                  memberFilter={filter}
                  emptySlots={data.emptySlots}
                  onAssignSlot={assignSlot}
                  onEditItem={openEdit}
                  minWidth={520}
                />
              </div>
            )}
            {data.monthDays === null || data.month === null ? null : (
              <ScheduleMonthCalendar
                key="month"
                month={data.month}
                monthDays={data.monthDays}
                today={data.today}
                holidayByDate={holidayByDate}
                memberFilter={filter}
              />
            )}
            <ScheduleLegend />
          </div>
          <aside
            style={{
              display: 'flex',
              flex: '1 1 300px',
              flexDirection: 'column',
              gap: 16,
              minWidth: 280,
            }}
          >
            {data.memberHours === null ? null : (
              <MemberHoursCard
                key="hours"
                memberHours={data.memberHours}
                minWeeklyHours={data.minWeeklyHours}
                showsWarnings={data.canManage}
              />
            )}
            {data.notSubmitted === null ? null : (
              <RegistrationSideCard
                key="registration"
                registration={data.registration}
                notSubmitted={data.notSubmitted}
                isBusy={isBusy}
                onRemind={() => void handlers.current.remindNotSubmitted()}
              />
            )}
          </aside>
        </div>
        {modal === 'assign' && data.canManage ? (
          <ScheduleAssignModal
            key="assign-modal"
            emptySlots={data.emptySlots}
            initialSlotKey={assignSlotKey}
            members={assignableMembers}
            isBusy={isBusy}
            onSubmit={(input) => void handlers.current.assign(input)}
            onClose={() => setModal(null)}
          />
        ) : null}
        {modal === 'edit' &&
        data.canManage &&
        editItem !== null &&
        data.tables !== null ? (
          <ScheduleEditModal
            key={`edit-modal-${editItem.shiftId}`}
            item={editItem}
            members={assignableMembers}
            templates={{
              weekday: data.tables.weekday.rows,
              weekend: data.tables.weekend.rows,
            }}
            isBusy={isBusy}
            onSubmit={(input) => void handlers.current.editShift(input)}
            onClose={() => setModal(null)}
          />
        ) : null}
        {modal === 'ot' && data.canManage ? (
          <ScheduleOtModal
            key="ot-modal"
            members={assignableMembers}
            otTemplates={data.otTemplates}
            defaultDate={
              data.today >= data.fromDate && data.today <= data.toDate
                ? data.today
                : data.fromDate
            }
            isBusy={isBusy}
            onSubmit={(input) => void handlers.current.addOt(input)}
            onClose={() => setModal(null)}
          />
        ) : null}
      </div>
    );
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
      {toolbar}
      {renderBody()}
    </div>
  );
};
