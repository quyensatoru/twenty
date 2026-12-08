import { t } from 'twenty-sdk/front-component';

import { type ShiftTagTone } from '../../components/shift-tag';
import {
  type TimesheetConfirmationState,
  type TimesheetFigures,
} from './utils/timesheet-view.util';

export const readConfirmationChip = (
  state: TimesheetConfirmationState,
): { label: string; tone: ShiftTagTone } => {
  switch (state) {
    case 'CONFIRMED':
      return { label: t('Confirmed'), tone: 'green' };
    case 'DISPUTED':
      return { label: t('Disputed'), tone: 'red' };
    case 'REOPENED':
      return { label: t('Reopened, awaiting confirmation'), tone: 'blue' };
    case 'NOT_OPEN':
      return { label: t('Opens when the month ends'), tone: 'gray' };
    case 'PENDING':
    case 'EXPIRED':
      return { label: t('Not confirmed'), tone: 'gray' };
  }
};

// The side list says why a member has not confirmed yet.
export const readUnconfirmedReason = (
  state: TimesheetConfirmationState,
): string => {
  switch (state) {
    case 'DISPUTED':
      return t('disputing');
    case 'REOPENED':
      return t('reopened');
    case 'EXPIRED':
      return t('past the deadline');
    case 'NOT_OPEN':
      return t('opens when the month ends');
    default:
      return t('not answered yet');
  }
};

export const readLateText = (figures: TimesheetFigures): string =>
  figures.lateCount === 0
    ? '0'
    : t('{count} times · {minutes} min', {
        count: figures.lateCount,
        minutes: figures.lateMinutes,
      });

export const readLateCancelText = (figures: TimesheetFigures): string =>
  figures.lateCancelCount === 0
    ? '0'
    : t('{count} times · {hours}h', {
        count: figures.lateCancelCount,
        hours: figures.lateCancelHours,
      });
