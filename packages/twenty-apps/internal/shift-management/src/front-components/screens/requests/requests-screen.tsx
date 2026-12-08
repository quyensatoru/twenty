import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  CS_SHIFT_OPEN_SEGMENTS_ROUTE_PATH,
  CS_SHIFT_REQUEST_CANCEL_ROUTE_PATH,
  CS_SHIFT_REQUEST_CLAIM_ROUTE_PATH,
  CS_SHIFT_REQUEST_CREATE_ROUTE_PATH,
  CS_SHIFT_REQUEST_DECIDE_ROUTE_PATH,
  CS_SHIFT_REQUEST_DECLINE_SUBSTITUTE_ROUTE_PATH,
  CS_SHIFT_REQUESTS_ROUTE_PATH,
} from '../../../constants/route-paths';
import {
  type OpenSegmentsOverview,
  type OpenSegmentView,
} from '../../../types/open-segments-overview';
import {
  type RequestsOverview,
  type RequestView,
} from '../../../types/requests-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { getAppRoute, postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import {
  buildHashRoute,
  type HashRoute,
} from '../../utils/read-hash-route.util';
import {
  isRequestCreateTab,
  RequestCreateModal,
  type RequestCreateTab,
} from './request-create-modal';
import { type FixDecision, RequestFixModal } from './request-fix-modal';
import { RequestsCsView, type SegmentsState } from './requests-cs-view';
import {
  ALL_TYPES,
  type RequestDecisionKind,
  RequestsManagerView,
  type RequestStatusTab,
} from './requests-manager-view';
import {
  type ClaimWindow,
  findLinkedRequestId,
  isUndecidedRequest,
} from './utils/requests-view.util';

type RequestsScreenProps = {
  // From the caller's role, so the first load already asks for the right list.
  canManage: boolean;
  route: HashRoute;
  onClearLink: () => void;
  onOpenLink: (link: string) => void;
};

// `receivedAt` is the browser time the answer arrived; times on screen run
// from the server's `now`, never from the browser's date.
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: RequestsOverview; receivedAt: number };

type RequestsQuery = { statusTab: RequestStatusTab; typeFilter: string };

type DeepLink = Pick<HashRoute, 'create' | 'shiftId' | 'requestId'>;

type CreateModalState = {
  key: number;
  tab: RequestCreateTab;
  shiftId: string | null;
};

const toRouteQuery = (
  query: RequestsQuery,
  canManage: boolean,
): Record<string, string> =>
  canManage
    ? {
        status: query.statusTab,
        ...(query.typeFilter === ALL_TYPES ? {} : { type: query.typeFilter }),
      }
    : { status: 'ALL' };

export const RequestsScreen = ({
  canManage,
  route,
  onClearLink,
  onOpenLink,
}: RequestsScreenProps) => {
  const [query, setQuery] = useState<RequestsQuery>({
    statusTab: 'OPEN',
    typeFilter: ALL_TYPES,
  });
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [segments, setSegments] = useState<SegmentsState>({
    status: 'loading',
  });
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    null,
  );
  const [pinnedRequestId, setPinnedRequestId] = useState<string | null>(null);
  const [linkedShiftId, setLinkedShiftId] = useState<string | null>(null);
  const [createModal, setCreateModal] = useState<CreateModalState | null>(null);
  const [fixRequestId, setFixRequestId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const requestGeneration = useRef(0);
  const segmentsGeneration = useRef(0);
  // A link waits here until the list it points into has loaded.
  const pendingLink = useRef<DeepLink | null>(null);

  const loadSegments = async () => {
    const generation = ++segmentsGeneration.current;

    try {
      const result = await getAppRoute<
        OpenSegmentsOverview & { success: true }
      >(CS_SHIFT_OPEN_SEGMENTS_ROUTE_PATH);

      if (segmentsGeneration.current === generation) {
        setSegments({
          status: 'ready',
          segments: result.segments,
          takeoverMinHours: result.takeoverMinHours,
        });
      }
    } catch (error) {
      if (segmentsGeneration.current === generation) {
        setSegments({ status: 'error', message: readErrorText(error) });
      }
    }
  };

  const openCreate = (tab: RequestCreateTab, shiftId: string | null) =>
    setCreateModal({ key: Date.now(), tab, shiftId });

  const applyLink = (overview: RequestsOverview, nextQuery: RequestsQuery) => {
    const link = pendingLink.current;

    if (link === null) {
      return;
    }

    pendingLink.current = null;

    if (
      !overview.canManage &&
      overview.form !== null &&
      isRequestCreateTab(link.create)
    ) {
      openCreate(link.create, link.shiftId);
      onClearLink();

      return;
    }

    const requestId = findLinkedRequestId(
      overview.requests,
      link,
      overview.canManage,
    );

    if (requestId !== null) {
      setSelectedRequestId(requestId);
      setPinnedRequestId(requestId);
      onClearLink();

      return;
    }

    // Not in this tab or type: look again among every request.
    if (
      overview.canManage &&
      (nextQuery.statusTab !== 'ALL' || nextQuery.typeFilter !== ALL_TYPES)
    ) {
      pendingLink.current = link;
      changeQuery({ statusTab: 'ALL', typeFilter: ALL_TYPES });

      return;
    }

    setLinkedShiftId(link.shiftId);
    onClearLink();
  };

  const loadOverview = async (
    nextQuery: RequestsQuery,
    { isRefresh }: { isRefresh: boolean },
  ) => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const result = await getAppRoute<RequestsOverview & { success: true }>(
        CS_SHIFT_REQUESTS_ROUTE_PATH,
        toRouteQuery(nextQuery, canManage),
      );

      if (requestGeneration.current !== generation) {
        return;
      }

      setLoad({ status: 'ready', overview: result, receivedAt: Date.now() });
      applyLink(result, nextQuery);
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

  const changeQuery = (patch: Partial<RequestsQuery>) => {
    const nextQuery = { ...query, ...patch };

    setQuery(nextQuery);
    void loadOverview(nextQuery, { isRefresh: false });
  };

  useEffect(() => {
    void loadOverview(query, { isRefresh: false });

    if (!canManage) {
      void loadSegments();
    }
  }, []);

  // Links from My shift and notifications. The address keeps them until
  // applyLink has used them (a failed first load must not lose the link), then
  // drops them so a reload does not replay them.
  useEffect(() => {
    if (
      route.create === null &&
      route.shiftId === null &&
      route.requestId === null
    ) {
      return;
    }

    pendingLink.current = {
      create: route.create,
      shiftId: route.shiftId,
      requestId: route.requestId,
    };

    if (load.status === 'ready') {
      applyLink(load.overview, query);
    }
  }, [route.create, route.shiftId, route.requestId]);

  const reload = async () => {
    await Promise.all([
      loadOverview(query, { isRefresh: true }),
      canManage ? Promise.resolve() : loadSegments(),
    ]);
  };

  // Resolves true when the work went through. Either way the screen reloads:
  // a refusal may come from state this screen has not seen yet.
  const runAction = async (work: () => Promise<void>): Promise<boolean> => {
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

    await reload();
    busyRef.current = false;
    setIsBusy(false);

    return isDone;
  };

  const submitCreate = (body: Record<string, unknown>) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_REQUEST_CREATE_ROUTE_PATH, body);
      setCreateModal(null);
      void enqueueSnackbar({ variant: 'success', message: t('Request sent.') });
    });

  const cancelRequest = (request: RequestView) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_REQUEST_CANCEL_ROUTE_PATH, {
        requestId: request.id,
      });
      void enqueueSnackbar({
        variant: 'success',
        message: t('Request cancelled.'),
      });
    });

  const declineCover = (request: RequestView) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_REQUEST_DECLINE_SUBSTITUTE_ROUTE_PATH, {
        requestId: request.id,
      });
      void enqueueSnackbar({
        variant: 'success',
        message: t('You declined. The shift is now open to the whole team.'),
      });
    });

  const claim = (segment: OpenSegmentView, window: ClaimWindow) =>
    void runAction(async () => {
      const result = await postAppRoute<{
        success: true;
        isApproved: boolean;
      }>(CS_SHIFT_REQUEST_CLAIM_ROUTE_PATH, {
        shiftId: segment.shiftId,
        startTime: window.startTime,
        endTime: window.endTime,
      });

      void enqueueSnackbar({
        variant: 'success',
        message: result.isApproved
          ? t('You took over these hours.')
          : t('The claim was sent and is waiting for approval.'),
      });
    });

  // SWAP and the other rule checks are the route's: its refusal is shown as
  // sent, nothing is filtered out beforehand.
  const decide = (
    request: RequestView,
    decision: RequestDecisionKind,
    fix: FixDecision | null = null,
  ) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_REQUEST_DECIDE_ROUTE_PATH, {
        requestId: request.id,
        decision,
        ...(fix ?? {}),
      });
      setFixRequestId(null);
      void enqueueSnackbar({
        variant: 'success',
        message:
          decision === 'APPROVE'
            ? t('Request approved.')
            : t('Request refused.'),
      });
    });

  const openAttendance = (shiftId: string) =>
    onOpenLink(buildHashRoute({ tab: 'attendance', shiftId }));

  const openCreateFromButton = () => openCreate('leave', null);

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({
    loadOverview,
    loadSegments,
    changeQuery,
    submitCreate,
    cancelRequest,
    declineCover,
    claim,
    decide,
    openAttendance,
    openCreateFromButton,
    query,
  });

  handlers.current = {
    loadOverview,
    loadSegments,
    changeQuery,
    submitCreate,
    cancelRequest,
    declineCover,
    claim,
    decide,
    openAttendance,
    openCreateFromButton,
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
  // Read from the latest list: a fix another manager decided, or one a reload
  // shows gone, closes the modal.
  const fixRequest = overview.requests.find(
    (request) =>
      request.id === fixRequestId && isUndecidedRequest(request.status),
  );
  // Read at render: a few minutes of drift between reloads is harmless here.
  const nowMilliseconds =
    Date.parse(overview.now) + (Date.now() - load.receivedAt);

  return (
    <>
      {overview.canManage ? (
        <RequestsManagerView
          key="manager"
          overview={overview}
          statusTab={query.statusTab}
          typeFilter={query.typeFilter}
          selectedRequestId={selectedRequestId}
          pinnedRequestId={pinnedRequestId}
          nowMilliseconds={nowMilliseconds}
          isBusy={isBusy}
          onStatusTab={(statusTab) =>
            handlers.current.changeQuery({ statusTab })
          }
          onTypeFilter={(typeFilter) =>
            handlers.current.changeQuery({ typeFilter })
          }
          onSelect={(requestId) => setSelectedRequestId(requestId)}
          onDecide={(request, decision) =>
            handlers.current.decide(request, decision)
          }
          onEditFix={(request) => setFixRequestId(request.id)}
          onOpenAttendance={(shiftId) =>
            handlers.current.openAttendance(shiftId)
          }
        />
      ) : (
        <RequestsCsView
          key="cs"
          overview={overview}
          segments={segments}
          highlightedRequestId={pinnedRequestId}
          highlightedShiftId={linkedShiftId}
          nowMilliseconds={nowMilliseconds}
          isBusy={isBusy}
          onCreate={() => handlers.current.openCreateFromButton()}
          onCancel={(request) => handlers.current.cancelRequest(request)}
          onDecline={(request) => handlers.current.declineCover(request)}
          onClaim={(segment, window) => handlers.current.claim(segment, window)}
          onRetrySegments={() => void handlers.current.loadSegments()}
        />
      )}
      {createModal === null || overview.form === null ? null : (
        <RequestCreateModal
          key={`create-${createModal.key}`}
          form={overview.form}
          members={overview.members}
          callerId={overview.callerId}
          initialTab={createModal.tab}
          initialShiftId={createModal.shiftId}
          takeoverMinHours={overview.takeoverMinHours}
          isBusy={isBusy}
          onClose={() => setCreateModal(null)}
          onSubmit={(body) => handlers.current.submitCreate(body)}
        />
      )}
      {fixRequest === undefined ? null : (
        <RequestFixModal
          key={`fix-${fixRequest.id}`}
          request={fixRequest}
          isBusy={isBusy}
          onClose={() => setFixRequestId(null)}
          onApprove={(fix) =>
            handlers.current.decide(fixRequest, 'APPROVE', fix)
          }
        />
      )}
    </>
  );
};
