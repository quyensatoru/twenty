import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';

import {
  type RequestImpact,
  type RequestsOverview,
  type RequestView,
} from '../../../types/requests-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftButton } from '../../components/shift-button';
import { ShiftSegmentedControl } from '../../components/shift-segmented-control';
import { ShiftSelect } from '../../components/shift-select';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  MY_SHIFT_CARD_STYLE,
  MY_SHIFT_LABEL_STYLE,
  MyShiftChip,
} from '../my-shift/my-shift-layout';
import { formatHours } from '../register/utils/registration-status.util';
import { readHoursText } from '../schedule/schedule-labels';
import { formatDayMonthTime } from '../schedule/utils/schedule-view.util';
import { getScheduledMinutes } from '../../../utils/shift-time.util';
import { RequestImpactColumn } from './request-impact-column';
import {
  readManagerWarningText,
  readProposedPunches,
  readRequestStatusChip,
  readRequestTypeLabel,
  readShiftLine,
} from './requests-labels';
import {
  groupRequestCards,
  isUndecidedRequest,
  pinFirst,
  type RequestCard,
  readHoursUntil,
} from './utils/requests-view.util';

const REQUEST_STATUS_TABS = ['OPEN', 'DONE', 'ALL'] as const;

export type RequestStatusTab = (typeof REQUEST_STATUS_TABS)[number];

export const ALL_TYPES = 'all';

const REQUEST_TYPES = ['LEAVE', 'SWAP', 'ATTENDANCE_FIX', 'CLAIM'] as const;

export type RequestDecisionKind = 'APPROVE' | 'REJECT';

type RequestsManagerViewProps = {
  overview: RequestsOverview;
  statusTab: RequestStatusTab;
  typeFilter: string;
  selectedRequestId: string | null;
  pinnedRequestId: string | null;
  nowMilliseconds: number;
  isBusy: boolean;
  onStatusTab: (tab: RequestStatusTab) => void;
  onTypeFilter: (type: string) => void;
  onSelect: (requestId: string) => void;
  onDecide: (request: RequestView, decision: RequestDecisionKind) => void;
  onEditFix: (request: RequestView) => void;
  onOpenAttendance: (shiftId: string) => void;
};

const readCardTitle = (card: RequestCard): string =>
  card.request.requestType === 'LEAVE' &&
  (card.claims.length > 0 || card.request.substituteMemberId !== null)
    ? t('Leave · has a substitute')
    : readRequestTypeLabel(card.request.requestType);

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <span style={MY_SHIFT_LABEL_STYLE}>{label}</span>
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}
    >
      {children}
    </div>
  </>
);

const readImpactSummary = (impact: RequestImpact): string | null => {
  const openMinutes = impact.after
    .filter((item) => item.memberId === null && item.isChanged)
    .reduce(
      (total, item) =>
        total + getScheduledMinutes(item.startTime, item.endTime),
      0,
    );
  const parts = [
    ...impact.hours.map((hours) =>
      hours.afterMinutes < impact.minWeeklyMinutes &&
      hours.afterMinutes < hours.beforeMinutes
        ? t('{name} {hours}h (under {minimum}h)', {
            name: hours.memberName ?? '—',
            hours: formatHours(hours.afterMinutes),
            minimum: formatHours(impact.minWeeklyMinutes),
          })
        : t('{name} {hours}h', {
            name: hours.memberName ?? '—',
            hours: formatHours(hours.afterMinutes),
          }),
    ),
    ...(openMinutes > 0
      ? [
          t('{hours} left open for the team', {
            hours: readHoursText(openMinutes),
          }),
        ]
      : []),
  ];

  return parts.length === 0
    ? null
    : t('After approval: {summary}', { summary: parts.join(' · ') });
};

type ManagerCardProps = {
  card: RequestCard;
  impact: RequestImpact | null;
  isSelected: boolean;
  nowMilliseconds: number;
  isBusy: boolean;
  onSelect: (requestId: string) => void;
  onDecide: (request: RequestView, decision: RequestDecisionKind) => void;
  onEditFix: (request: RequestView) => void;
  onOpenAttendance: (shiftId: string) => void;
};

const ManagerCard = ({
  card,
  impact,
  isSelected,
  nowMilliseconds,
  isBusy,
  onSelect,
  onDecide,
  onEditFix,
  onOpenAttendance,
}: ManagerCardProps) => {
  const { request, claims } = card;
  const isUndecided = isUndecidedRequest(request.status);
  const hoursUntil = readHoursUntil(
    request.shift?.startsAt ?? null,
    nowMilliseconds,
  );
  const status = readRequestStatusChip(request);
  const warnings = [request, ...claims].flatMap((item) =>
    (item.warnings ?? []).map((warning) =>
      readManagerWarningText(warning, item.requesterName),
    ),
  );
  const summary = impact === null ? null : readImpactSummary(impact);
  const liveClaims = request.claims.filter((claim) =>
    ['PENDING', 'APPROVED'].includes(claim.status),
  );

  const renderDetails = () => {
    switch (request.requestType) {
      case 'LEAVE':
        return (
          <>
            <Row label={t('Shift off')}>{readShiftLine(request.shift)}</Row>
            <Row label={t('Reason')}>{request.reason ?? '—'}</Row>
            {liveClaims.length > 0 ? (
              <Row key="claims" label={t('Substitute')}>
                {liveClaims.map((claim) => (
                  <span key={claim.id}>
                    {t('{name} works {window} · took it {time}', {
                      name: claim.requesterName ?? '—',
                      window: `${claim.segmentStartTime ?? ''}–${claim.segmentEndTime ?? ''}`,
                      time: formatDayMonthTime(claim.createdAt),
                    })}
                  </span>
                ))}
              </Row>
            ) : request.substituteName === null ? null : (
              <Row key="asked" label={t('Substitute')}>
                {t('{name} was asked', { name: request.substituteName })}
              </Row>
            )}
          </>
        );
      case 'CLAIM':
        return (
          <>
            <Row label={t('Shift')}>{readShiftLine(request.shift)}</Row>
            <Row label={t('Covering')}>{request.holderName ?? '—'}</Row>
            <Row label={t('Hours taken')}>
              {`${request.segmentStartTime ?? ''}–${request.segmentEndTime ?? ''}`}
            </Row>
          </>
        );
      case 'SWAP':
        return (
          <>
            <Row label={t('Shift')}>{readShiftLine(request.shift)}</Row>
            <Row label={t('Swap with')}>
              {`${readShiftLine(request.swapShift)} · ${request.substituteName ?? '—'}`}
            </Row>
            <Row label={t('Reason')}>{request.reason ?? '—'}</Row>
          </>
        );
      default:
        return (
          <>
            <Row label={t('Shift')}>{readShiftLine(request.shift)}</Row>
            <Row label={t('Proposed')}>{readProposedPunches(request)}</Row>
            <Row label={t('Reason')}>{request.reason ?? '—'}</Row>
          </>
        );
    }
  };

  const renderActions = () => {
    if (!isUndecided) {
      return request.reviewerName === null ? null : (
        <span
          key="reviewed"
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
        >
          {request.reviewNote === null
            ? t('By {name}', { name: request.reviewerName })
            : t('By {name}: {note}', {
                name: request.reviewerName,
                note: request.reviewNote,
              })}
        </span>
      );
    }

    if (claims.length > 0) {
      return (
        <div
          key="claims"
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          {claims.map((claim) => (
            <div
              key={claim.id}
              style={{
                alignItems: 'center',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                justifyContent: 'flex-end',
              }}
            >
              <span
                style={{
                  color: SHIFT_TOKENS.textSecondary,
                  flex: 1,
                  fontSize: 12,
                }}
              >
                {`${claim.requesterName ?? '—'} · ${claim.segmentStartTime ?? ''}–${claim.segmentEndTime ?? ''}`}
              </span>
              <ShiftButton
                isDisabled={isBusy}
                onClick={() => onDecide(claim, 'REJECT')}
              >
                {t('Refuse')}
              </ShiftButton>
              <ShiftButton
                variant="primary"
                isDisabled={isBusy}
                onClick={() => onDecide(claim, 'APPROVE')}
              >
                {t('Approve the substitute')}
              </ShiftButton>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div
        key="decide"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          justifyContent: 'flex-end',
        }}
      >
        {request.requestType === 'ATTENDANCE_FIX' &&
        request.shiftId !== null ? (
          <ShiftButton
            key="open-record"
            variant="ghost"
            onClick={() => onOpenAttendance(request.shiftId ?? '')}
          >
            {t('Open the attendance record')}
          </ShiftButton>
        ) : null}
        <div style={{ flex: 1 }} />
        <ShiftButton
          isDisabled={isBusy}
          onClick={() => onDecide(request, 'REJECT')}
        >
          {t('Refuse')}
        </ShiftButton>
        {request.requestType === 'ATTENDANCE_FIX' ? (
          <ShiftButton
            key="edit"
            isDisabled={isBusy}
            onClick={() => onEditFix(request)}
          >
            {t('Edit times')}
          </ShiftButton>
        ) : null}
        <ShiftButton
          variant="primary"
          isDisabled={isBusy}
          onClick={() => onDecide(request, 'APPROVE')}
        >
          {request.requestType === 'LEAVE' &&
          request.substituteMemberId !== null
            ? t('Approve the substitute')
            : t('Approve')}
        </ShiftButton>
      </div>
    );
  };

  return (
    <div
      onClick={() => onSelect(claims[0]?.id ?? request.id)}
      style={{
        ...MY_SHIFT_CARD_STYLE,
        borderColor: isSelected ? SHIFT_TOKENS.accent : SHIFT_TOKENS.border,
        boxShadow: isSelected ? `0 0 0 1px ${SHIFT_TOKENS.accent}` : 'none',
        cursor: 'pointer',
        gap: 10,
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
        <MyShiftChip label={readCardTitle(card)} tone="blue" hasDot={false} />
        <ShiftAvatar
          name={request.requesterName ?? '?'}
          seed={request.requesterId ?? request.id}
        />
        <span style={{ fontWeight: 600 }}>{request.requesterName ?? '—'}</span>
        <span style={{ color: SHIFT_TOKENS.textTertiary, fontSize: 12 }}>
          {t('sent {time}', { time: formatDayMonthTime(request.createdAt) })}
        </span>
        <div style={{ flex: 1 }} />
        {isUndecided ? (
          hoursUntil === null ? null : (
            <span
              key="until"
              style={{ color: SHIFT_TOKENS.orange, fontSize: 12 }}
            >
              {t('{hours} hours to the shift', { hours: hoursUntil })}
            </span>
          )
        ) : (
          <MyShiftChip key="status" label={status.label} tone={status.tone} />
        )}
      </div>
      <div
        style={{
          columnGap: 16,
          display: 'grid',
          fontSize: 13,
          gridTemplateColumns: 'max-content minmax(0, 1fr)',
          rowGap: 6,
        }}
      >
        {renderDetails()}
      </div>
      {warnings.map((warning, index) => (
        <span
          key={`warning-${index}`}
          style={{ color: SHIFT_TOKENS.orange, fontSize: 12 }}
        >
          {warning}
        </span>
      ))}
      {!isUndecided || impact === null ? null : impact.error !== null ? (
        <span
          key="impact-error"
          style={{ color: SHIFT_TOKENS.redText, fontSize: 12 }}
        >
          {t('Approving would fail: {reason}', {
            reason: t(impact.error.message, impact.error.values),
          })}
        </span>
      ) : summary === null ? null : (
        <span
          key="impact"
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
        >
          {summary}
        </span>
      )}
      {renderActions()}
    </div>
  );
};

export const RequestsManagerView = ({
  overview,
  statusTab,
  typeFilter,
  selectedRequestId,
  pinnedRequestId,
  nowMilliseconds,
  isBusy,
  onStatusTab,
  onTypeFilter,
  onSelect,
  onDecide,
  onEditFix,
  onOpenAttendance,
}: RequestsManagerViewProps) => {
  const isOnCard = (card: RequestCard, requestId: string | null) =>
    requestId !== null &&
    (card.request.id === requestId ||
      card.claims.some((claim) => claim.id === requestId));
  const cards = pinFirst(groupRequestCards(overview.requests), (card) =>
    isOnCard(card, pinnedRequestId),
  );
  const selectedRequest =
    overview.requests.find((request) => request.id === selectedRequestId) ??
    null;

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
        <div
          style={{
            alignItems: 'center',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>
            {t('Requests')}
          </h1>
          <ShiftSegmentedControl
            ariaLabel={t('Request status')}
            value={statusTab}
            options={[
              { value: 'OPEN', label: t('Waiting for approval') },
              { value: 'DONE', label: t('Handled') },
              { value: 'ALL', label: t('All') },
            ]}
            onChange={onStatusTab}
          />
          <div style={{ flex: 1 }} />
          <div style={{ width: 200 }}>
            <ShiftSelect
              ariaLabel={t('Type')}
              value={typeFilter}
              options={[
                { value: ALL_TYPES, label: t('Type: all') },
                ...REQUEST_TYPES.map((type) => ({
                  value: type,
                  label: readRequestTypeLabel(type),
                })),
              ]}
              onChange={onTypeFilter}
            />
          </div>
        </div>
        {cards.length === 0 ? (
          <div
            key="empty"
            style={{
              ...MY_SHIFT_CARD_STYLE,
              color: SHIFT_TOKENS.textSecondary,
              padding: 16,
            }}
          >
            {statusTab === 'OPEN'
              ? t('No request is waiting for approval.')
              : t('No request here.')}
          </div>
        ) : (
          cards.map((card) => (
            <ManagerCard
              key={card.request.id}
              card={card}
              impact={
                overview.impacts[card.claims[0]?.id ?? card.request.id] ?? null
              }
              isSelected={isOnCard(card, selectedRequestId)}
              nowMilliseconds={nowMilliseconds}
              isBusy={isBusy}
              onSelect={onSelect}
              onDecide={onDecide}
              onEditFix={onEditFix}
              onOpenAttendance={onOpenAttendance}
            />
          ))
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
        <RequestImpactColumn
          takeoverMinHours={overview.takeoverMinHours}
          request={selectedRequest}
          impact={
            selectedRequest === null
              ? null
              : (overview.impacts[selectedRequest.id] ?? null)
          }
        />
      </aside>
    </div>
  );
};
