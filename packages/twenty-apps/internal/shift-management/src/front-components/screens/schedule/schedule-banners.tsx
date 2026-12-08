import { t } from 'twenty-sdk/front-component';
import { IconAlertTriangle, IconBell } from 'twenty-ui/icon';

import {
  type ScheduleEmptySlot,
  type ScheduleLateCancel,
} from '../../../types/schedule-overview';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { getTodayIct } from '../../../utils/shift-time.util';
import { ShiftButton } from '../../components/shift-button';
import { readDayHeading } from '../register/register-labels';
import { ScheduleBanner } from './schedule-layout';
import {
  countMissingSeats,
  formatDayMonthTime,
  readLeadTime,
} from './utils/schedule-view.util';

const SLOTS_LISTED = 6;

const readLeadTimeText = (lateCancel: ScheduleLateCancel): string | null => {
  const leadTime = readLeadTime(lateCancel.cancelledAt, lateCancel.startsAt);

  if (leadTime === null) {
    return null;
  }

  return leadTime.days > 0
    ? t('{days} days ahead', { days: leadTime.days })
    : t('{hours} hours ahead', { hours: leadTime.hours });
};

const readLateCancelText = (lateCancel: ScheduleLateCancel): string => {
  const values = {
    name: lateCancel.memberName ?? '?',
    day: readDayHeading(lateCancel.date),
    startTime: lateCancel.savedStartTime ?? '?',
    endTime: lateCancel.savedEndTime ?? '?',
    cancelledAt: formatDayMonthTime(lateCancel.cancelledAt),
  };
  const leadTime = readLeadTimeText(lateCancel);
  const sentences = [
    lateCancel.keptEndTime === null
      ? t(
          '{name} dropped {day} {startTime}–{endTime} at {cancelledAt}, without a request.',
          values,
        )
      : t(
          '{name} cut {day} {startTime}–{endTime} to end at {keptEndTime}, at {cancelledAt}, without a request.',
          { ...values, keptEndTime: lateCancel.keptEndTime },
        ),
  ];

  if (leadTime !== null) {
    sentences.push(`(${leadTime})`);
  }

  if (lateCancel.savedAt !== null) {
    sentences.push(
      t('Registered since {date}.', {
        date: formatDayMonth(getTodayIct(new Date(lateCancel.savedAt))),
      }),
    );
  }

  return sentences.join(' ');
};

type LateCancelBannersProps = {
  lateCancels: ScheduleLateCancel[];
  isBusy: boolean;
  onSeen: (shiftId: string) => void;
};

export const LateCancelBanners = ({
  lateCancels,
  isBusy,
  onSeen,
}: LateCancelBannersProps) => (
  <>
    {lateCancels.map((lateCancel) => (
      <ScheduleBanner
        key={`late-cancel-${lateCancel.shiftId}-${lateCancel.cancelledAt}`}
        tone="red"
        icon={<IconBell size={16} />}
        title={t('Late cancel:')}
        text={readLateCancelText(lateCancel)}
        actions={
          <ShiftButton
            isDisabled={isBusy}
            onClick={() => onSeen(lateCancel.shiftId)}
          >
            {t('Seen')}
          </ShiftButton>
        }
      />
    ))}
  </>
);

export const readEmptySlotLabel = (slot: ScheduleEmptySlot): string => {
  const parts = [
    `${readDayHeading(slot.date)} ${slot.startTime}–${slot.endTime}`,
  ];

  if (slot.isCancelled) {
    parts.push(t('(cancelled)'));
  }

  if (slot.missingCount > 1) {
    parts.push(t('needs {count} CS', { count: slot.missingCount }));
  }

  return parts.join(' ');
};

type EmptySlotsBannerProps = {
  emptySlots: ScheduleEmptySlot[];
  isBusy: boolean;
  canRemind: boolean;
  onAssign: () => void;
  onRemind: () => void;
};

export const EmptySlotsBanner = ({
  emptySlots,
  isBusy,
  canRemind,
  onAssign,
  onRemind,
}: EmptySlotsBannerProps) => {
  const listed = emptySlots.slice(0, SLOTS_LISTED).map(readEmptySlotLabel);
  const hidden = emptySlots.length - listed.length;

  return (
    <ScheduleBanner
      tone="orange"
      icon={<IconAlertTriangle size={16} />}
      title={t('{count} required shifts have nobody:', {
        count: countMissingSeats(emptySlots),
      })}
      text={[
        ...listed,
        ...(hidden > 0 ? [t('+{count} more', { count: hidden })] : []),
      ].join(' · ')}
      actions={
        <>
          <ShiftButton isDisabled={isBusy} onClick={onAssign}>
            {t('Assign CS')}
          </ShiftButton>
          {canRemind ? (
            <ShiftButton key="remind" isDisabled={isBusy} onClick={onRemind}>
              {t('Ask the team to take them')}
            </ShiftButton>
          ) : null}
        </>
      }
    />
  );
};
