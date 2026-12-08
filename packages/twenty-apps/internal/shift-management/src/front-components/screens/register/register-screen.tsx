import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  CS_SHIFT_REGISTRATION_ROUTE_PATH,
  CS_SHIFT_REGISTRATION_SAVE_ROUTE_PATH,
} from '../../../constants/route-paths';
import { type RegistrationOverview } from '../../../types/registration-overview';
import { type ShiftTabKey } from '../../../utils/get-shift-tabs.util';
import { isVariableLengthTemplate } from '../../../utils/registration-rows.util';
import { type ShiftRole } from '../../../utils/resolve-shift-role.util';
import {
  formatMinutesOfDay,
  getIctMinutesOfDay,
} from '../../../utils/shift-time.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { getAppRoute, postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { ExtraNightCard } from './extra-night-card';
import { FixedShiftsCard } from './fixed-shifts-card';
import { readRuleTicks } from './register-labels';
import { type RegisterSlotHandlers } from './register-slot-cell';
import { CarriedShiftsCard, RegisterTeamCard } from './register-side-cards';
import { RegisterSummaryCard } from './register-summary-card';
import { WeekendCard } from './weekend-card';
import {
  buildHoursBreakdown,
  checkRegistration,
  listRegistrationLosses,
  type RegistrationLoss,
} from './utils/registration-check.util';
import {
  buildExtraNightGrid,
  buildFixedDays,
  buildWeekendGrid,
  countOpenRequiredSeats,
  isRegistrationOpen,
  listWeekendDates,
  readSharedFixedShift,
  type RegistrationCell,
} from './utils/registration-grid.util';
import {
  addPick,
  buildInitialPicks,
  removePick,
  setPickHours,
  type RegistrationPicks,
} from './utils/registration-picks.util';
import { readRegistrationStatus } from './utils/registration-status.util';

type RegisterScreenProps = {
  role: ShiftRole;
  onOpenTab: (tab: ShiftTabKey) => void;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: RegistrationOverview };

type RegistrationOverviewResult = RegistrationOverview & { success: true };

const readLateLine = (losses: RegistrationLoss[], lateCancelHours: number) =>
  losses.some((loss) => loss.isLateCancel)
    ? [
        t(
          'Less than {hours} hours before the shift: it counts as a late cancel and the CTV group is asked to cover.',
          { hours: lateCancelHours },
        ),
      ]
    : [];

export const RegisterScreen = ({ role, onOpenTab }: RegisterScreenProps) => {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  // Null until the first change, so a reload shows the saved week.
  const [picks, setPicks] = useState<RegistrationPicks | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedAtTime, setSavedAtTime] = useState<string | null>(null);
  const requestGeneration = useRef(0);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);

  // True when this call's result is the one now shown.
  const loadOverview = async ({
    isRefresh,
  }: {
    isRefresh: boolean;
  }): Promise<boolean> => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const result = await getAppRoute<RegistrationOverviewResult>(
        CS_SHIFT_REGISTRATION_ROUTE_PATH,
      );

      if (requestGeneration.current !== generation) {
        return false;
      }

      setLoad({ status: 'ready', overview: result });

      return true;
    } catch (error) {
      if (requestGeneration.current !== generation) {
        return false;
      }

      if (isRefresh) {
        void enqueueSnackbar({
          variant: 'error',
          message: readErrorText(error),
        });
      } else {
        setLoad({ status: 'error', message: readErrorText(error) });
      }

      return false;
    }
  };

  useEffect(() => {
    void loadOverview({ isRefresh: false });
  }, []);

  const overview = load.status === 'ready' ? load.overview : null;

  const changePicks = (
    change: (current: RegistrationPicks) => RegistrationPicks,
  ) => {
    if (overview === null) {
      return;
    }

    setPicks((current) => change(current ?? buildInitialPicks(overview)));
    setSavedAtTime(null);
  };

  const findCell = (key: string): RegistrationCell | undefined => {
    if (overview === null) {
      return undefined;
    }

    const input = {
      overview,
      picks: picks ?? buildInitialPicks(overview),
      role,
      now: new Date(),
    };

    return [...buildWeekendGrid(input), ...buildExtraNightGrid(input)]
      .flatMap((row) => row.cells)
      .find((cell) => cell.key === key);
  };

  const addSlot = (key: string) => {
    const cell = findCell(key);

    if (cell === undefined || !(cell.canAdd || cell.canRestore)) {
      return;
    }

    const template = overview?.templates.find(
      (candidate) => candidate.id === cell.templateId,
    );

    changePicks((current) =>
      addPick(current, {
        templateId: cell.templateId,
        date: cell.date,
        hours:
          template !== undefined && isVariableLengthTemplate(template)
            ? cell.hours
            : null,
      }),
    );
  };

  const removeSlot = (key: string) => {
    if (findCell(key)?.canRemove === true) {
      changePicks((current) => removePick(current, key));
    }
  };

  const setSlotHours = (key: string, hours: number) => {
    const option = findCell(key)?.hourOptions.find(
      (candidate) => candidate.hours === hours,
    );

    if (option?.isEnabled === true) {
      changePicks((current) => setPickHours(current, key, hours));
    }
  };

  const save = async () => {
    if (overview === null || busyRef.current) {
      return;
    }

    const { desired, validation } = checkRegistration({
      overview,
      role,
      picks: picks ?? buildInitialPicks(overview),
      now: new Date(),
    });

    if (validation.errors.length > 0) {
      return;
    }

    busyRef.current = true;
    setIsSaving(true);

    try {
      await postAppRoute(CS_SHIFT_REGISTRATION_SAVE_ROUTE_PATH, {
        weekStart: overview.weekStart,
        memberId: overview.memberId,
        slots: desired,
      });
      void enqueueSnackbar({
        variant: 'success',
        message: t('Registration saved.'),
      });

      if (await loadOverview({ isRefresh: true })) {
        setPicks(null);
        setSavedAtTime(formatMinutesOfDay(getIctMinutesOfDay(new Date())));
      }
    } catch (error) {
      void enqueueSnackbar({ variant: 'error', message: readErrorText(error) });
      // The refusal may come from a week others changed; the picks stay.
      await loadOverview({ isRefresh: true });
    } finally {
      busyRef.current = false;
      setIsSaving(false);
    }
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({
    loadOverview,
    addSlot,
    removeSlot,
    setSlotHours,
    save,
    onOpenTab,
  });

  handlers.current = {
    loadOverview,
    addSlot,
    removeSlot,
    setSlotHours,
    save,
    onOpenTab,
  };

  const slotHandlers = useRef<RegisterSlotHandlers>({
    onAdd: (key) => handlers.current.addSlot(key),
    onRemove: (key) => handlers.current.removeSlot(key),
    onRestore: (key) => handlers.current.addSlot(key),
    onSetHours: (key, hours) => handlers.current.setSlotHours(key, hours),
  });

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
              void handlers.current.loadOverview({ isRefresh: false })
            }
          >
            {t('Retry')}
          </ShiftButton>
        }
      />
    );
  }

  const data = load.overview;
  const now = new Date();
  const currentPicks = picks ?? buildInitialPicks(data);
  const gridInput = { overview: data, picks: currentPicks, role, now };
  const weekendRows = buildWeekendGrid(gridInput);
  const extraNightRows = buildExtraNightGrid(gridInput);
  const { validation, formErrors } = checkRegistration({
    overview: data,
    role,
    picks: currentPicks,
    now,
  });
  const breakdown = buildHoursBreakdown(data, currentPicks);
  const { droppedWeekend, reducedNights } = listRegistrationLosses({
    overview: data,
    picks: currentPicks,
    now,
  });
  const status = readRegistrationStatus(data, now);
  const isOpen = isRegistrationOpen({ overview: data, role, now });
  const carriedRows = data.myRows.filter((row) => row.kind === 'CARRIED');
  const { lateCancelHours } = data.limits;
  const weekendLossNotice =
    droppedWeekend.length === 0
      ? []
      : [
          t(
            'You are dropping a weekend shift you registered. When you update, the shift becomes open and managers are notified right away.',
          ),
          ...readLateLine(droppedWeekend, lateCancelHours),
        ];
  const nightLossNotice =
    reducedNights.length === 0
      ? []
      : [
          t(
            'You are dropping or shortening an extra night you registered. When you update, managers are notified right away.',
          ),
          ...readLateLine(reducedNights, lateCancelHours),
        ];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        padding: '20px 24px 40px',
      }}
    >
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>
          {t('Registration, week {weekNumber}', {
            weekNumber: status.weekNumber,
          })}
        </h1>
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 14 }}>
          {`${status.firstDate} – ${status.lastDate}/${status.year}`}
        </span>
        <span
          key={status.submittedDate === null ? 'not-submitted' : 'submitted'}
          style={{
            alignItems: 'center',
            background:
              status.submittedDate === null
                ? 'var(--t-tag-background-orange, #fdeee3)'
                : SHIFT_TOKENS.greenSoft,
            borderRadius: SHIFT_TOKENS.radiusSmall,
            color:
              status.submittedDate === null
                ? 'var(--t-tag-text-orange, #b45309)'
                : SHIFT_TOKENS.greenText,
            display: 'inline-flex',
            fontSize: 12,
            fontWeight: 500,
            height: 22,
            padding: '0 8px',
            whiteSpace: 'nowrap',
          }}
        >
          {status.submittedDate === null
            ? t('Not submitted')
            : t(
                'Submitted {submittedDate} · editable until Sun {deadlineDate} {deadlineTime}',
                {
                  submittedDate: status.submittedDate,
                  deadlineDate: status.deadlineDate,
                  deadlineTime: status.deadlineTime,
                },
              )}
        </span>
        <div style={{ flex: 1 }} />
        <span
          style={{
            color:
              status.timeLeft === null
                ? SHIFT_TOKENS.redText
                : SHIFT_TOKENS.textSecondary,
            fontSize: 12,
          }}
        >
          {status.timeLeft === null
            ? t('Registration for this week is closed.')
            : status.timeLeft.days > 0
              ? t('{days} days {hours} hours left', status.timeLeft)
              : t('{hours} hours {minutes} minutes left', status.timeLeft)}
        </span>
      </div>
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
            flex: '999 1 720px',
            flexDirection: 'column',
            gap: 16,
            minWidth: 0,
          }}
        >
          <FixedShiftsCard
            fixedDays={buildFixedDays(data)}
            sharedShift={readSharedFixedShift(data.myRows)}
            onRequestLeave={() => handlers.current.onOpenTab('requests')}
          />
          {extraNightRows.map((row) => (
            <ExtraNightCard
              key={row.template.id}
              row={row}
              lossNotice={nightLossNotice}
              handlers={slotHandlers.current}
            />
          ))}
          <WeekendCard
            rows={weekendRows}
            dates={listWeekendDates(data.weekStart)}
            limits={data.limits}
            lossNotice={weekendLossNotice}
            handlers={slotHandlers.current}
          />
          {carriedRows.length === 0 ? null : (
            <CarriedShiftsCard key="carried" rows={carriedRows} />
          )}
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
          <RegisterSummaryCard
            weekNumber={status.weekNumber}
            totalMinutes={validation.totalMinutes}
            minimumMinutes={validation.rules.minHours.minimumMinutes}
            breakdown={breakdown}
            showsExtraNight={extraNightRows.length > 0}
            ruleTicks={readRuleTicks(validation.rules)}
            isBlocked={validation.errors.length > 0}
            formErrors={formErrors}
            isFirstSubmission={status.isFirstSubmission}
            isPastDeadline={!isOpen}
            isSaving={isSaving}
            savedAtTime={savedAtTime}
            onSave={() => void handlers.current.save()}
          />
          <RegisterTeamCard
            weekNumber={status.weekNumber}
            openWeekendSeats={countOpenRequiredSeats(weekendRows)}
            onOpenTeamSchedule={() =>
              handlers.current.onOpenTab('team-schedule')
            }
          />
        </aside>
      </div>
    </div>
  );
};
