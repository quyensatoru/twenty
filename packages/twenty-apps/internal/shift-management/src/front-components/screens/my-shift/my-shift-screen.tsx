import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  CS_SHIFT_CHECK_IN_ROUTE_PATH,
  CS_SHIFT_CHECK_OUT_ROUTE_PATH,
  CS_SHIFT_MY_SHIFT_ROUTE_PATH,
} from '../../../constants/route-paths';
import { type MyShiftOverview } from '../../../types/my-shift-overview';
import { type ShiftTabKey } from '../../../utils/get-shift-tabs.util';
import {
  isMyShiftCardStale,
  readMyShiftClock,
  readMyShiftPhase,
} from '../../../utils/my-shift-state.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { getAppRoute, postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { buildHashRoute } from '../../utils/read-hash-route.util';
import { RegisterLinkButton } from '../register/register-layout';
import { MyShiftCheckOutPanel } from './my-shift-check-out-panel';
import { MyShiftHandoverCard } from './my-shift-handover-card';
import { MY_SHIFT_CARD_STYLE } from './my-shift-layout';
import { MyShiftMainCard } from './my-shift-main-card';
import {
  MyShiftCrispCard,
  MyShiftHistoryCard,
  MyShiftWeekCard,
} from './my-shift-side-cards';
import {
  pickAttendanceFixShiftId,
  pickLeaveShiftId,
  readCheckOutShiftId,
  readTickIntervalMs,
} from './utils/my-shift-view.util';

type MyShiftScreenProps = {
  onOpenTab: (tab: ShiftTabKey) => void;
  onOpenLink: (link: string) => void;
};

// `receivedAt` is the browser time the answer arrived; the clock runs from the
// server's `now` plus the time elapsed since, never from the browser's date.
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: MyShiftOverview; receivedAt: number };

const readServerNow = (load: LoadState, browserNow: number): number =>
  load.status === 'ready'
    ? Date.parse(load.overview.now) + (browserNow - load.receivedAt)
    : browserNow;

export const MyShiftScreen = ({
  onOpenTab,
  onOpenLink,
}: MyShiftScreenProps) => {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [browserNow, setBrowserNow] = useState(() => Date.now());
  const [isCheckOutOpen, setIsCheckOutOpen] = useState(false);
  const [isNoted, setIsNoted] = useState(false);
  const [handoverNote, setHandoverNote] = useState('');
  const [handoverFieldKey, setHandoverFieldKey] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const requestGeneration = useRef(0);
  // The shift whose window ran out on screen, so it reloads only once.
  const expiredShiftId = useRef<string | null>(null);
  // The shift whose check-out became due on screen, so it reloads only once.
  const dueShiftId = useRef<string | null>(null);
  // The shift the check-out form belongs to; another shift, or one no longer
  // in progress, must not inherit its tick or handover note (AC-13).
  const checkOutShiftId = useRef<string | null>(null);

  const resetCheckOutForm = () => {
    setIsCheckOutOpen(false);
    setIsNoted(false);
    setHandoverNote('');
    setHandoverFieldKey((key) => key + 1);
  };

  const loadOverview = async ({ isRefresh }: { isRefresh: boolean }) => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const result = await getAppRoute<MyShiftOverview & { success: true }>(
        CS_SHIFT_MY_SHIFT_ROUTE_PATH,
      );

      if (requestGeneration.current !== generation) {
        return;
      }

      const receivedAt = Date.now();
      const nextCheckOutShiftId = readCheckOutShiftId(result.card);

      if (nextCheckOutShiftId !== checkOutShiftId.current) {
        checkOutShiftId.current = nextCheckOutShiftId;
        resetCheckOutForm();
      }

      setBrowserNow(receivedAt);
      setLoad({ status: 'ready', overview: result, receivedAt });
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
    void loadOverview({ isRefresh: false });
  }, []);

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
      await loadOverview({ isRefresh: true });
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const onTick = () => {
    const now = Date.now();

    setBrowserNow(now);

    if (load.status !== 'ready' || load.overview.card === null) {
      return;
    }

    const card = load.overview.card;
    const serverNow = readServerNow(load, now);
    const rules = load.overview.rules;

    if (
      isMyShiftCardStale(card, serverNow, rules) &&
      expiredShiftId.current !== card.shiftId
    ) {
      expiredShiftId.current = card.shiftId;
      void loadOverview({ isRefresh: true });
      return;
    }

    if (
      readMyShiftPhase(card, serverNow, rules) === 'CHECK_OUT_DUE' &&
      card.phase !== 'CHECK_OUT_DUE' &&
      dueShiftId.current !== card.shiftId
    ) {
      dueShiftId.current = card.shiftId;
      void loadOverview({ isRefresh: true });
    }
  };

  const openCheckOut = () => {
    setIsCheckOutOpen(true);
    void loadOverview({ isRefresh: true });
  };

  const closeCheckOut = () => {
    setIsCheckOutOpen(false);
    setIsNoted(false);
  };

  const checkIn = (shiftId: string) =>
    runAction(async () => {
      await postAppRoute(CS_SHIFT_CHECK_IN_ROUTE_PATH, { shiftId });
      void enqueueSnackbar({ variant: 'success', message: t('Checked in.') });
      await loadOverview({ isRefresh: true });
    });

  const checkOut = (shiftId: string) =>
    runAction(async () => {
      await postAppRoute(CS_SHIFT_CHECK_OUT_ROUTE_PATH, {
        shiftId,
        crispNotesConfirmed: isNoted,
        handoverNote,
      });
      resetCheckOutForm();
      void enqueueSnackbar({ variant: 'success', message: t('Checked out.') });
      await loadOverview({ isRefresh: true });
    });

  const openRequest = (create: string, shiftId: string | null) =>
    onOpenLink(buildHashRoute({ tab: 'requests', create, shiftId }));

  const readCard = () => (load.status === 'ready' ? load.overview.card : null);

  const confirmCheckIn = () => {
    const card = readCard();

    if (card !== null) {
      void checkIn(card.shiftId);
    }
  };

  const confirmCheckOut = () => {
    const card = readCard();

    if (card !== null) {
      void checkOut(card.shiftId);
    }
  };

  const requestLeaveForCard = () =>
    openRequest('leave', readCard()?.shiftId ?? null);

  const requestLeave = () => {
    if (load.status !== 'ready') {
      return;
    }

    const card = load.overview.card;

    openRequest(
      'leave',
      pickLeaveShiftId(
        card,
        card === null
          ? null
          : readMyShiftPhase(
              card,
              readServerNow(load, Date.now()),
              load.overview.rules,
            ),
        load.overview.upcoming,
      ),
    );
  };

  const requestAttendanceFixForCard = () =>
    openRequest('attendance-fix', readCard()?.shiftId ?? null);

  const requestAttendanceFix = () => {
    if (load.status === 'ready') {
      openRequest(
        'attendance-fix',
        pickAttendanceFixShiftId(load.overview.history),
      );
    }
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({
    loadOverview,
    onTick,
    confirmCheckIn,
    confirmCheckOut,
    requestLeaveForCard,
    requestLeave,
    requestAttendanceFix,
    requestAttendanceFixForCard,
    openCheckOut,
    closeCheckOut,
    onOpenTab,
  });

  handlers.current = {
    loadOverview,
    onTick,
    confirmCheckIn,
    confirmCheckOut,
    requestLeaveForCard,
    requestLeave,
    requestAttendanceFix,
    requestAttendanceFixForCard,
    openCheckOut,
    closeCheckOut,
    onOpenTab,
  };

  const overview = load.status === 'ready' ? load.overview : null;
  const nowMilliseconds = readServerNow(load, browserNow);
  const card = overview?.card ?? null;
  const clock =
    card === null || overview === null
      ? null
      : readMyShiftClock(card, nowMilliseconds, overview.rules);
  const tickIntervalMs = readTickIntervalMs(clock);

  useEffect(() => {
    if (tickIntervalMs === null) {
      return undefined;
    }

    const interval = setInterval(
      () => handlers.current.onTick(),
      tickIntervalMs,
    );

    return () => clearInterval(interval);
  }, [tickIntervalMs]);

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
  const nowIso = new Date(nowMilliseconds).toISOString();
  const phase =
    clock === null || card === null ? null : (clock.phase ?? card.phase);
  const showsCheckOut =
    phase === 'CHECK_OUT_DUE' || (phase === 'IN_PROGRESS' && isCheckOutOpen);

  const renderMainCard = () => {
    if (card === null || clock === null || phase === null) {
      return (
        <div
          key="none"
          style={{ ...MY_SHIFT_CARD_STYLE, gap: 10, padding: 24 }}
        >
          <span
            style={{
              color: SHIFT_TOKENS.textSecondary,
              fontSize: 12,
              fontWeight: 500,
            }}
          >
            {t('Your next shift')}
          </span>
          <span style={{ fontSize: 15, fontWeight: 600 }}>
            {t('You have no upcoming shift.')}
          </span>
          <RegisterLinkButton
            label={t('Register for next week')}
            onClick={() => handlers.current.onOpenTab('register')}
          />
        </div>
      );
    }

    return (
      <MyShiftMainCard
        key={`card-${card.shiftId}`}
        card={card}
        clock={{ ...clock, phase }}
        now={nowIso}
        rules={data.rules}
        nextTeam={data.nextTeam}
        isBusy={isBusy}
        hasPendingAttendanceFix={data.hasPendingAttendanceFix}
        checkOutPanel={
          showsCheckOut ? (
            <MyShiftCheckOutPanel
              key={`check-out-${card.shiftId}`}
              now={nowIso}
              conversations={data.openConversations}
              requireCrispNote={data.rules.requireCrispNoteOnCheckOut}
              isNoted={isNoted}
              handoverNote={handoverNote}
              handoverFieldKey={handoverFieldKey}
              nextTeam={data.nextTeam}
              canGoBack={phase === 'IN_PROGRESS'}
              isBusy={isBusy}
              onToggleNoted={() => setIsNoted((current) => !current)}
              onChangeHandover={setHandoverNote}
              onConfirm={() => handlers.current.confirmCheckOut()}
              onBack={() => handlers.current.closeCheckOut()}
            />
          ) : null
        }
        onCheckIn={() => handlers.current.confirmCheckIn()}
        onOpenCheckOut={() => handlers.current.openCheckOut()}
        onCannotAttend={() => handlers.current.requestLeaveForCard()}
        onRequestAttendanceFix={() =>
          handlers.current.requestAttendanceFixForCard()
        }
      />
    );
  };

  return (
    <div
      style={{
        alignItems: 'flex-start',
        display: 'flex',
        flexWrap: 'wrap',
        gap: 16,
        padding: '20px 24px 40px',
      }}
    >
      <section
        style={{
          display: 'flex',
          flex: '999 1 640px',
          flexDirection: 'column',
          gap: 16,
          minWidth: 0,
        }}
      >
        {renderMainCard()}
        {data.handovers.map((handover) => (
          <MyShiftHandoverCard key={handover.shiftId} handover={handover} />
        ))}
      </section>
      <aside
        style={{
          display: 'flex',
          flex: '1 1 320px',
          flexDirection: 'column',
          gap: 16,
          minWidth: 280,
        }}
      >
        <MyShiftCrispCard
          crisp={data.crisp}
          rules={data.rules}
          nowMilliseconds={nowMilliseconds}
          onOpenTeam={() => handlers.current.onOpenTab('crisp')}
        />
        <MyShiftWeekCard week={data.week} upcoming={data.upcoming} />
        <MyShiftHistoryCard
          history={data.history}
          onRequestAttendanceFix={() => handlers.current.requestAttendanceFix()}
          onRequestLeave={() => handlers.current.requestLeave()}
        />
      </aside>
    </div>
  );
};
