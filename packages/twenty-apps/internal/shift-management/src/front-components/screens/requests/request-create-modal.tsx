import { useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  type RequestFormOptions,
  type RequestFormShift,
  type RequestFormUpcomingShift,
  type RequestMemberOption,
} from '../../../types/requests-overview';
import { getTodayIct } from '../../../utils/shift-time.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSegmentedControl } from '../../components/shift-segmented-control';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTextArea } from '../../components/shift-text-area';
import { ShiftTextInput } from '../../components/shift-text-input';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  formatPunchTime,
  resolvePunchInstant,
} from '../attendance/utils/attendance-view.util';
import { formatIctClock } from '../my-shift/utils/my-shift-view.util';
import { readDayHeading, readWeekdayLabel } from '../register/register-labels';
import { formatHours } from '../register/utils/registration-status.util';
import { readHoursText } from '../schedule/schedule-labels';
import { readCoverDeadline } from './utils/requests-view.util';

const REQUEST_CREATE_TABS = ['leave', 'swap', 'attendance-fix'] as const;

export type RequestCreateTab = (typeof REQUEST_CREATE_TABS)[number];

export const isRequestCreateTab = (
  value: string | null,
): value is RequestCreateTab =>
  REQUEST_CREATE_TABS.some((tab) => tab === value);

type CoverMode = 'OPEN_TEAM' | 'ARRANGED';

type RequestCreateModalProps = {
  form: RequestFormOptions;
  members: RequestMemberOption[];
  callerId: string;
  initialTab: RequestCreateTab;
  initialShiftId: string | null;
  takeoverMinHours: number;
  isBusy: boolean;
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>) => void;
};

const readOptionLabel = (shift: RequestFormShift): string =>
  `${readDayHeading(shift.date)} · ${shift.templateName ?? shift.templateCode ?? ''} ${shift.startTime ?? ''}–${shift.endTime ?? ''} (${readHoursText(shift.minutes)})`;

// A started shift nobody checked in to can still be taken off (a late
// cancel), so My shift's "Không vào được ca này" lands on it.
const readLeaveShifts = (
  form: RequestFormOptions,
): RequestFormUpcomingShift[] => [...form.lateShifts, ...form.upcomingShifts];

const readShiftsOf = (
  form: RequestFormOptions,
  tab: RequestCreateTab,
): RequestFormShift[] =>
  tab === 'attendance-fix'
    ? form.pastShifts
    : tab === 'leave'
      ? readLeaveShifts(form)
      : form.upcomingShifts;

// Never swaps a named shift (a link, or a pick a reload dropped) for another
// one: the form asks for a choice instead.
const pickShiftId = (
  shifts: RequestFormShift[],
  preferredId: string | null,
): string =>
  preferredId === null
    ? (shifts[0]?.id ?? '')
    : (shifts.find((shift) => shift.id === preferredId)?.id ?? '');

const readRecordedPunch = (instant: string | null, shift: RequestFormShift) =>
  instant === null ? '' : formatPunchTime(instant, shift.date);

const CoverModeCard = ({
  title,
  description,
  isSelected,
  onSelect,
}: {
  title: string;
  description: string;
  isSelected: boolean;
  onSelect: () => void;
}) => (
  <button
    type="button"
    role="radio"
    aria-checked={isSelected}
    onClick={onSelect}
    style={{
      background: isSelected ? SHIFT_TOKENS.backgroundBlue : 'transparent',
      border: `1px solid ${isSelected ? SHIFT_TOKENS.accent : SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radius,
      color: SHIFT_TOKENS.textPrimary,
      cursor: 'pointer',
      display: 'flex',
      flexDirection: 'column',
      fontFamily: SHIFT_TOKENS.fontFamily,
      gap: 4,
      padding: '10px 12px',
      textAlign: 'left',
    }}
  >
    <span style={{ fontSize: 13, fontWeight: 600 }}>{title}</span>
    <span
      style={{
        color: SHIFT_TOKENS.textSecondary,
        fontSize: 12,
        lineHeight: 1.4,
      }}
    >
      {description}
    </span>
  </button>
);

const EmptyOptions = ({ message }: { message: string }) => (
  <span style={{ color: SHIFT_TOKENS.textSecondary }}>{message}</span>
);

// Mounted anew on each open; each tab is its own branch, keyed, and starts
// from that tab's defaults.
export const RequestCreateModal = ({
  form,
  members,
  callerId,
  initialTab,
  initialShiftId,
  takeoverMinHours,
  isBusy,
  onClose,
  onSubmit,
}: RequestCreateModalProps) => {
  const [tab, setTab] = useState<RequestCreateTab>(initialTab);
  const [formKey, setFormKey] = useState(0);
  const [shiftId, setShiftId] = useState(() =>
    pickShiftId(readShiftsOf(form, initialTab), initialShiftId),
  );
  const [swapShiftId, setSwapShiftId] = useState(form.teamShifts[0]?.id ?? '');
  const [reason, setReason] = useState('');
  const [coverMode, setCoverMode] = useState<CoverMode>('OPEN_TEAM');
  const substitutes = members.filter((member) => member.memberId !== callerId);
  const [substituteId, setSubstituteId] = useState(
    substitutes[0]?.memberId ?? '',
  );
  const readPunchDefaults = (id: string) => {
    const shift = form.pastShifts.find((option) => option.id === id);

    return shift === undefined
      ? { checkIn: '', checkOut: '' }
      : {
          checkIn: readRecordedPunch(shift.checkInAt, shift),
          checkOut:
            shift.checkOutAt === null
              ? (shift.endTime ?? '')
              : readRecordedPunch(shift.checkOutAt, shift),
        };
  };
  const [punches, setPunches] = useState(() =>
    initialTab === 'attendance-fix'
      ? readPunchDefaults(pickShiftId(form.pastShifts, initialShiftId))
      : { checkIn: '', checkOut: '' },
  );

  const shifts = readShiftsOf(form, tab);
  const leaveShifts = readLeaveShifts(form);
  const resolvedShiftId = pickShiftId(shifts, shiftId);
  const upcoming = (tab === 'leave' ? leaveShifts : form.upcomingShifts).find(
    (shift) => shift.id === resolvedShiftId,
  );
  const isLateLeave =
    tab === 'leave' &&
    form.lateShifts.some((shift) => shift.id === resolvedShiftId);
  const pastShift = form.pastShifts.find(
    (shift) => shift.id === resolvedShiftId,
  );
  const resolvedSwapShiftId = pickShiftId(form.teamShifts, swapShiftId);
  const resolvedSubstituteId =
    substitutes.find((member) => member.memberId === substituteId)?.memberId ??
    substitutes[0]?.memberId ??
    '';

  const selectTab = (nextTab: RequestCreateTab) => {
    const nextShiftId = pickShiftId(readShiftsOf(form, nextTab), null);

    setTab(nextTab);
    setShiftId(nextShiftId);
    setReason('');
    setCoverMode('OPEN_TEAM');
    setPunches(
      nextTab === 'attendance-fix'
        ? readPunchDefaults(nextShiftId)
        : { checkIn: '', checkOut: '' },
    );
    setFormKey((key) => key + 1);
  };

  const selectPastShift = (nextShiftId: string) => {
    setShiftId(nextShiftId);
    setPunches(readPunchDefaults(nextShiftId));
    setFormKey((key) => key + 1);
  };

  const buildFixBody = (): Record<string, unknown> | null => {
    if (pastShift === undefined) {
      return null;
    }

    const recorded = readPunchDefaults(pastShift.id);
    const body: Record<string, unknown> = {};

    for (const [field, text, recordedText, recordedInstant] of [
      [
        'proposedCheckInAt',
        punches.checkIn,
        recorded.checkIn,
        pastShift.checkInAt,
      ],
      [
        'proposedCheckOutAt',
        punches.checkOut,
        recorded.checkOut,
        pastShift.checkOutAt,
      ],
    ] as const) {
      if (
        text.trim() === '' ||
        (recordedInstant !== null && text === recordedText)
      ) {
        continue;
      }

      const instant = resolvePunchInstant({
        startsAt: pastShift.startsAt,
        endsAt: pastShift.endsAt,
        time: text,
      });

      if (instant === null) {
        return null;
      }

      body[field] = instant;
    }

    return body;
  };

  const submit = () => {
    if (resolvedShiftId === '') {
      return;
    }

    if (tab === 'leave') {
      onSubmit(
        isLateLeave
          ? { type: 'LEAVE', shiftId: resolvedShiftId, reason }
          : {
              type: 'LEAVE',
              shiftId: resolvedShiftId,
              reason,
              coverMode,
              ...(coverMode === 'ARRANGED'
                ? { substituteMemberId: resolvedSubstituteId }
                : {}),
            },
      );

      return;
    }

    if (tab === 'swap') {
      onSubmit({
        type: 'SWAP',
        shiftId: resolvedShiftId,
        swapShiftId: resolvedSwapShiftId,
        reason,
      });

      return;
    }

    const fixBody = buildFixBody();

    if (fixBody === null) {
      void enqueueSnackbar({
        variant: 'error',
        message: t('Enter times as HH:mm, like 19:02.'),
      });

      return;
    }

    onSubmit({
      type: 'ATTENDANCE_FIX',
      shiftId: resolvedShiftId,
      reason,
      ...fixBody,
    });
  };

  const handlers = useRef({ submit, selectTab, selectPastShift });

  handlers.current = { submit, selectTab, selectPastShift };

  const renderReason = (placeholder: string) => (
    <ShiftField label={t('Reason')}>
      <ShiftTextArea
        ariaLabel={t('Reason')}
        rows={2}
        placeholder={placeholder}
        value={reason}
        onChange={setReason}
      />
    </ShiftField>
  );

  const renderMissingShift = () => (
    <EmptyOptions
      key="missing-shift"
      message={t('That shift can no longer be picked here. Choose a shift.')}
    />
  );

  const renderLeave = () => {
    if (leaveShifts.length === 0) {
      return <EmptyOptions message={t('You have no upcoming shift.')} />;
    }

    const shiftSelect = (
      <ShiftField key="shift" label={t('Shift to take off')}>
        <ShiftSelect
          ariaLabel={t('Shift to take off')}
          value={resolvedShiftId}
          options={leaveShifts.map((shift) => ({
            value: shift.id,
            label: form.lateShifts.includes(shift)
              ? `${readOptionLabel(shift)} · ${t('started')}`
              : readOptionLabel(shift),
          }))}
          onChange={setShiftId}
        />
      </ShiftField>
    );

    if (upcoming === undefined) {
      return (
        <>
          {renderMissingShift()}
          {shiftSelect}
        </>
      );
    }

    if (isLateLeave) {
      return (
        <>
          {shiftSelect}
          {renderReason(t('For example: a power cut'))}
          <div
            key="late-warning"
            style={{
              background: SHIFT_TOKENS.backgroundOrange,
              borderRadius: SHIFT_TOKENS.radius,
              color: SHIFT_TOKENS.textPrimary,
              fontSize: 12,
              lineHeight: 1.5,
              padding: '8px 10px',
            }}
          >
            {t(
              'This shift has started and you have not checked in. Taking it off counts as a late cancel: 0h for the shift, and the managers are told at once.',
            )}
          </div>
        </>
      );
    }

    const isUnderMinimum =
      upcoming.weekMinutesAfterLeave < form.minWeeklyMinutes;
    const deadline = readCoverDeadline(
      upcoming.startsAt,
      form.uncoveredDeadlineHours,
    );

    return (
      <>
        {shiftSelect}
        {renderReason(t('For example: a doctor’s appointment'))}
        <ShiftField label={t('Substitute')}>
          <div
            role="radiogroup"
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <CoverModeCard
              title={t('Open to the whole team')}
              description={t(
                'Posted to the CTV group on Mattermost. Whoever presses Take over first gets it, from {hours}h up to the whole shift; what nobody takes stays open.',
                { hours: takeoverMinHours },
              )}
              isSelected={coverMode === 'OPEN_TEAM'}
              onSelect={() => setCoverMode('OPEN_TEAM')}
            />
            <CoverModeCard
              title={t('I found someone')}
              description={t(
                'Pick who covers. The request then waits for a manager.',
              )}
              isSelected={coverMode === 'ARRANGED'}
              onSelect={() => setCoverMode('ARRANGED')}
            />
          </div>
        </ShiftField>
        {coverMode === 'ARRANGED' ? (
          <ShiftField key="substitute" label={t('Who covers')}>
            <ShiftSelect
              ariaLabel={t('Who covers')}
              value={resolvedSubstituteId}
              options={substitutes.map((member) => ({
                value: member.memberId,
                label: member.memberName ?? member.memberId,
              }))}
              onChange={setSubstituteId}
            />
          </ShiftField>
        ) : null}
        {isUnderMinimum || coverMode === 'OPEN_TEAM' ? (
          <div
            key="warning"
            style={{
              background: SHIFT_TOKENS.backgroundOrange,
              borderRadius: SHIFT_TOKENS.radius,
              color: SHIFT_TOKENS.textPrimary,
              fontSize: 12,
              lineHeight: 1.5,
              padding: '8px 10px',
            }}
          >
            {[
              isUnderMinimum
                ? t(
                    'After this leave you have {hours}h this week (under {minimum}h).',
                    {
                      hours: formatHours(upcoming.weekMinutesAfterLeave),
                      minimum: formatHours(form.minWeeklyMinutes),
                    },
                  )
                : null,
              coverMode === 'OPEN_TEAM'
                ? t(
                    'If nobody takes it by {time} {day}, the manager is told and the shift becomes empty.',
                    {
                      time: formatIctClock(deadline),
                      day: readWeekdayLabel(getTodayIct(new Date(deadline))),
                    },
                  )
                : null,
            ]
              .filter((line): line is string => line !== null)
              .join(' ')}
          </div>
        ) : null}
      </>
    );
  };

  const renderSwap = () => {
    if (form.upcomingShifts.length === 0) {
      return <EmptyOptions message={t('You have no upcoming shift.')} />;
    }

    return (
      <>
        {upcoming === undefined ? renderMissingShift() : null}
        <ShiftField label={t('Your shift')}>
          <ShiftSelect
            ariaLabel={t('Your shift')}
            value={resolvedShiftId}
            options={form.upcomingShifts.map((shift) => ({
              value: shift.id,
              label: readOptionLabel(shift),
            }))}
            onChange={setShiftId}
          />
        </ShiftField>
        <ShiftField
          label={t('Swap with')}
          hint={t('They are told and a manager approves the swap.')}
        >
          {form.teamShifts.length === 0 ? (
            <EmptyOptions
              key="none"
              message={t('No team shift is coming up.')}
            />
          ) : (
            <ShiftSelect
              key="select"
              ariaLabel={t('Swap with')}
              value={resolvedSwapShiftId}
              options={form.teamShifts.map((shift) => ({
                value: shift.id,
                label: `${readOptionLabel(shift)} · ${shift.memberName ?? '—'}`,
              }))}
              onChange={setSwapShiftId}
            />
          )}
        </ShiftField>
        {renderReason('')}
      </>
    );
  };

  const renderAttendanceFix = () => {
    if (form.pastShifts.length === 0) {
      return (
        <EmptyOptions message={t('No finished shift in the last two weeks.')} />
      );
    }

    return (
      <>
        {pastShift === undefined ? renderMissingShift() : null}
        <ShiftField label={t('Shift')}>
          <ShiftSelect
            ariaLabel={t('Shift')}
            value={resolvedShiftId}
            options={form.pastShifts.map((shift) => ({
              value: shift.id,
              label: readOptionLabel(shift),
            }))}
            onChange={(value) => handlers.current.selectPastShift(value)}
          />
        </ShiftField>
        <div style={{ display: 'flex', gap: 10 }}>
          <ShiftField label={t('Check-in')}>
            <ShiftTextInput
              ariaLabel={t('Check-in')}
              placeholder="HH:mm"
              value={punches.checkIn}
              onChange={(checkIn) =>
                setPunches((current) => ({ ...current, checkIn }))
              }
            />
          </ShiftField>
          <ShiftField label={t('Check-out')}>
            <ShiftTextInput
              ariaLabel={t('Check-out')}
              placeholder="HH:mm"
              value={punches.checkOut}
              onChange={(checkOut) =>
                setPunches((current) => ({ ...current, checkOut }))
              }
            />
          </ShiftField>
        </div>
        {renderReason(t('For example: I closed the tab before checking out'))}
      </>
    );
  };

  const canSubmit =
    !isBusy &&
    resolvedShiftId !== '' &&
    reason.trim() !== '' &&
    (tab !== 'swap' || resolvedSwapShiftId !== '') &&
    (tab !== 'leave' ||
      isLateLeave ||
      coverMode === 'OPEN_TEAM' ||
      resolvedSubstituteId !== '');

  return (
    <ShiftModal
      title={t('New request')}
      onClose={onClose}
      width={520}
      footer={
        <>
          <ShiftButton onClick={onClose}>{t('Cancel')}</ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={!canSubmit}
            onClick={() => handlers.current.submit()}
          >
            {t('Send request')}
          </ShiftButton>
        </>
      }
    >
      <ShiftSegmentedControl
        ariaLabel={t('Request type')}
        value={tab}
        options={[
          { value: 'leave', label: t('Leave') },
          { value: 'swap', label: t('Shift swap') },
          { value: 'attendance-fix', label: t('Attendance fix') },
        ]}
        onChange={(nextTab) => handlers.current.selectTab(nextTab)}
      />
      <div
        key={`${tab}-${formKey}`}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        {tab === 'leave'
          ? renderLeave()
          : tab === 'swap'
            ? renderSwap()
            : renderAttendanceFix()}
      </div>
    </ShiftModal>
  );
};
