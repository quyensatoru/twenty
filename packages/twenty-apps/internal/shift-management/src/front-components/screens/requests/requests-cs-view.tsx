import { useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconPlus } from 'twenty-ui/icon';

import { type OpenSegmentView } from '../../../types/open-segments-overview';
import {
  type RequestsOverview,
  type RequestView,
} from '../../../types/requests-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftSelect } from '../../components/shift-select';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  MY_SHIFT_CARD_STYLE,
  MyShiftChip,
  MyShiftSideCard,
} from '../my-shift/my-shift-layout';
import { readDayHeading } from '../register/register-labels';
import { readHoursText } from '../schedule/schedule-labels';
import {
  readRequestStatusChip,
  readRequestSummary,
  readRequestTypeLabel,
  readWindowText,
} from './requests-labels';
import {
  canCancelRequest,
  type ClaimWindow,
  isAskedToCover,
  listClaimWindows,
  pinFirst,
  readRemainingPieces,
} from './utils/requests-view.util';

export type SegmentsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; segments: OpenSegmentView[]; takeoverMinHours: number };

type RequestsCsViewProps = {
  overview: RequestsOverview;
  segments: SegmentsState;
  highlightedRequestId: string | null;
  highlightedShiftId: string | null;
  nowMilliseconds: number;
  isBusy: boolean;
  onCreate: () => void;
  onCancel: (request: RequestView) => void;
  onDecline: (request: RequestView) => void;
  onClaim: (segment: OpenSegmentView, window: ClaimWindow) => void;
  onRetrySegments: () => void;
};

const readSegmentKindText = (segment: OpenSegmentView): string => {
  switch (segment.kind) {
    case 'LEAVE':
      return t('asks for leave');
    case 'FREED':
      return t('gave these hours back');
    default:
      return t('empty shift');
  }
};

type OpenSegmentCardProps = {
  segment: OpenSegmentView;
  takeoverMinHours: number;
  nowMilliseconds: number;
  isHighlighted: boolean;
  isBusy: boolean;
  onClaim: (segment: OpenSegmentView, window: ClaimWindow) => void;
};

// Keyed by the segment and its free hours: a reload that changes them starts
// the picker over.
const OpenSegmentCard = ({
  segment,
  takeoverMinHours,
  nowMilliseconds,
  isHighlighted,
  isBusy,
  onClaim,
}: OpenSegmentCardProps) => {
  const windows = listClaimWindows({
    segment,
    takeoverMinHours,
    nowMilliseconds,
  });
  const [windowKey, setWindowKey] = useState(windows[0]?.key ?? '');
  const window =
    windows.find((candidate) => candidate.key === windowKey) ?? windows[0];
  const remaining = readRemainingPieces(segment, window ?? null);
  const claim = () => {
    if (window !== undefined) {
      onClaim(segment, window);
    }
  };
  const handlers = useRef({ claim });

  handlers.current = { claim };

  return (
    <div
      style={{
        border: `1px solid ${isHighlighted ? SHIFT_TOKENS.accent : SHIFT_TOKENS.border}`,
        borderRadius: SHIFT_TOKENS.radius,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: 12,
      }}
    >
      <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
        <ShiftAvatar
          name={segment.holderName ?? '?'}
          seed={segment.holderId ?? segment.shiftId}
        />
        <span style={{ fontWeight: 600 }}>{segment.holderName ?? '—'}</span>
        <span style={{ color: SHIFT_TOKENS.textSecondary }}>
          {readSegmentKindText(segment)}
        </span>
      </div>
      <span style={{ fontSize: 13 }}>
        {`${readDayHeading(segment.date)} · ${segment.templateName ?? segment.templateCode ?? ''} ${segment.startTime}–${segment.endTime}`}
      </span>
      {segment.takenPieces.map((piece) => (
        <span
          key={`${piece.startTime}-${piece.endTime}`}
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
        >
          {piece.isPending
            ? t('{name} took {window} · awaiting approval', {
                name: piece.memberName ?? '—',
                window: `${piece.startTime}–${piece.endTime}`,
              })
            : t('{name} took {window}', {
                name: piece.memberName ?? '—',
                window: `${piece.startTime}–${piece.endTime}`,
              })}
        </span>
      ))}
      {window === undefined ? (
        <span
          key="none"
          style={{ color: SHIFT_TOKENS.textTertiary, fontSize: 12 }}
        >
          {t('No window left that you can take.')}
        </span>
      ) : (
        <div
          key="picker"
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <ShiftField label={t('Which hours will you cover')}>
            <ShiftSelect
              ariaLabel={t('Which hours will you cover')}
              value={window.key}
              options={windows.map((candidate) => ({
                value: candidate.key,
                label: candidate.isWholeSegment
                  ? t('{window} · whole shift {hours}', {
                      window: `${candidate.startTime}–${candidate.endTime}`,
                      hours: readHoursText(candidate.minutes),
                    })
                  : `${candidate.startTime}–${candidate.endTime} · ${readHoursText(candidate.minutes)}`,
              }))}
              onChange={setWindowKey}
            />
          </ShiftField>
          <span
            style={{
              color: SHIFT_TOKENS.textSecondary,
              fontSize: 12,
              lineHeight: 1.4,
            }}
          >
            {remaining.length === 0
              ? t('At least {hours}h, up to the whole shift.', {
                  hours: takeoverMinHours,
                })
              : t(
                  'At least {hours}h, up to the whole shift. The rest ({windows}) stays open for others to take.',
                  {
                    hours: takeoverMinHours,
                    windows: remaining
                      .map((piece) =>
                        readWindowText(
                          piece.startTime,
                          piece.endTime,
                          piece.minutes,
                        ),
                      )
                      .join(', '),
                  },
                )}
          </span>
          <div>
            <ShiftButton
              variant="primary"
              isDisabled={isBusy}
              onClick={() => handlers.current.claim()}
            >
              {remaining.length === 0 && segment.takenPieces.length > 0
                ? t('Take the rest')
                : t('Take over {hours}', {
                    hours: readHoursText(window.minutes),
                  })}
            </ShiftButton>
          </div>
        </div>
      )}
    </div>
  );
};

export const RequestsCsView = ({
  overview,
  segments,
  highlightedRequestId,
  highlightedShiftId,
  nowMilliseconds,
  isBusy,
  onCreate,
  onCancel,
  onDecline,
  onClaim,
  onRetrySegments,
}: RequestsCsViewProps) => {
  const callerId = overview.callerId;
  const requests = pinFirst(
    overview.requests,
    (request) => request.id === highlightedRequestId,
  );

  const renderSegments = () => {
    switch (segments.status) {
      case 'loading':
        return (
          <span key="loading" style={{ color: SHIFT_TOKENS.textSecondary }}>
            {t('Loading…')}
          </span>
        );
      case 'error':
        return (
          <div
            key="error"
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <span style={{ color: SHIFT_TOKENS.redText }}>
              {segments.message}
            </span>
            <div>
              <ShiftButton onClick={onRetrySegments}>{t('Retry')}</ShiftButton>
            </div>
          </div>
        );
      case 'ready': {
        const isLinked = (segment: OpenSegmentView) =>
          segment.shiftId === highlightedShiftId ||
          segment.rootShiftId === highlightedShiftId;
        const shown = pinFirst(
          segments.segments.filter((segment) => !segment.isOwn),
          isLinked,
        );

        return shown.length === 0 ? (
          <span key="none" style={{ color: SHIFT_TOKENS.textSecondary }}>
            {t('No team shift needs cover right now.')}
          </span>
        ) : (
          shown.map((segment) => (
            <OpenSegmentCard
              key={`${segment.shiftId}-${segment.freePieces
                .map((piece) => `${piece.startTime}-${piece.endTime}`)
                .join(',')}`}
              segment={segment}
              takeoverMinHours={segments.takeoverMinHours}
              nowMilliseconds={nowMilliseconds}
              isHighlighted={isLinked(segment)}
              isBusy={isBusy}
              onClaim={onClaim}
            />
          ))
        );
      }
    }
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
          flex: '999 1 560px',
          flexDirection: 'column',
          gap: 12,
          minWidth: 0,
        }}
      >
        <div style={{ alignItems: 'center', display: 'flex', gap: 12 }}>
          <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>
            {t('My requests')}
          </h1>
          <div style={{ flex: 1 }} />
          <ShiftButton
            variant="primary"
            isDisabled={overview.form === null}
            startIcon={<IconPlus size={14} />}
            onClick={onCreate}
          >
            {t('New request')}
          </ShiftButton>
        </div>
        {requests.length === 0 ? (
          <div
            key="empty"
            style={{
              ...MY_SHIFT_CARD_STYLE,
              color: SHIFT_TOKENS.textSecondary,
              padding: 16,
            }}
          >
            {t('You have no request yet.')}
          </div>
        ) : (
          requests.map((request) => {
            const status = readRequestStatusChip(request);
            const isAsked = isAskedToCover(request, callerId);
            const canCancel = canCancelRequest({
              request,
              callerId,
              nowMilliseconds,
            });

            return (
              <div
                key={request.id}
                style={{
                  ...MY_SHIFT_CARD_STYLE,
                  borderColor:
                    request.id === highlightedRequestId
                      ? SHIFT_TOKENS.accent
                      : SHIFT_TOKENS.border,
                  gap: 8,
                  padding: '12px 14px',
                }}
              >
                <div
                  style={{
                    alignItems: 'center',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <MyShiftChip
                    label={readRequestTypeLabel(request.requestType)}
                    tone="gray"
                    hasDot={false}
                  />
                  <span style={{ flex: 1, minWidth: 200 }}>
                    {readRequestSummary(request)}
                  </span>
                  <MyShiftChip label={status.label} tone={status.tone} />
                </div>
                {isAsked ? (
                  <span
                    key="asked"
                    style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
                  >
                    {t('{name} asked you to cover this shift.', {
                      name: request.requesterName ?? '—',
                    })}
                  </span>
                ) : null}
                {request.reviewNote === null ? null : (
                  <span
                    key="note"
                    style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
                  >
                    {t('Manager note: {note}', { note: request.reviewNote })}
                  </span>
                )}
                {isAsked || canCancel ? (
                  <div key="actions" style={{ display: 'flex', gap: 8 }}>
                    {isAsked ? (
                      <ShiftButton
                        key="decline"
                        isDisabled={isBusy}
                        onClick={() => onDecline(request)}
                      >
                        {t('Decline to cover')}
                      </ShiftButton>
                    ) : null}
                    {canCancel ? (
                      <ShiftButton
                        key="cancel"
                        isDisabled={isBusy}
                        onClick={() => onCancel(request)}
                      >
                        {t('Cancel request')}
                      </ShiftButton>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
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
        <MyShiftSideCard title={t('Team shifts that need cover')}>
          {renderSegments()}
        </MyShiftSideCard>
      </aside>
    </div>
  );
};
