import { t } from 'twenty-sdk/front-component';

import {
  type MyShiftHistoryKind,
  type MyShiftPhase,
} from '../../../types/my-shift-overview';
import { getWeekdayIndex } from '../../../utils/shift-calendar.util';
import { type ShiftTagTone } from '../../components/shift-tag';

export const readMyShiftHeading = (phase: MyShiftPhase): string => {
  switch (phase) {
    case 'BEFORE':
      return t('Your next shift');
    case 'DONE':
      return t('Shift just finished');
    case 'AUTO_CLOSED':
      return t('Shift closed by the system');
    default:
      return t('Your current shift');
  }
};

export const readMyShiftChip = (
  phase: MyShiftPhase,
  lateMinutes: number | null,
): { label: string; tone: ShiftTagTone } => {
  switch (phase) {
    case 'BEFORE':
      return { label: t('Upcoming'), tone: 'gray' };
    case 'LATE':
      return { label: t('Not checked in'), tone: 'orange' };
    case 'CHECK_OUT_DUE':
      return { label: t('Waiting for check-out'), tone: 'orange' };
    case 'DONE':
      return { label: t('Completed'), tone: 'green' };
    case 'AUTO_CLOSED':
      return { label: t('Forgot check-out'), tone: 'red' };
    case 'IN_PROGRESS':
      return {
        label:
          lateMinutes === null
            ? t('On duty')
            : t('On duty · late {minutes} min', { minutes: lateMinutes }),
        tone: 'blue',
      };
  }
};

export const readHistoryChip = (
  kind: MyShiftHistoryKind,
  lateMinutes: number | null,
): { label: string; tone: ShiftTagTone } => {
  switch (kind) {
    case 'ON_TIME':
      return { label: t('On time'), tone: 'green' };
    case 'LATE':
      return {
        label: t('Late {minutes} min', { minutes: lateMinutes ?? 0 }),
        tone: 'orange',
      };
    case 'FORGOT_CHECK_OUT':
      return { label: t('Forgot check-out'), tone: 'red' };
    case 'ABSENT':
      return { label: t('No-show'), tone: 'red' };
  }
};

// 'Thứ năm'
export const readLongWeekdayLabel = (date: string): string => {
  switch (getWeekdayIndex(date)) {
    case 0:
      return t('Monday');
    case 1:
      return t('Tuesday');
    case 2:
      return t('Wednesday');
    case 3:
      return t('Thursday');
    case 4:
      return t('Friday');
    case 5:
      return t('Saturday');
    default:
      return t('Sunday');
  }
};
