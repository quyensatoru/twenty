import { t } from 'twenty-sdk/front-component';

import {
  type BonusLine,
  type BonusLineKind,
  type BonusMemberSheet,
} from '../../../types/bonus-sheet';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { type ShiftTagTone } from '../../components/shift-tag';
import { readAppLabel } from '../../utils/app-label.util';

export const readLineKindLabel = (kind: BonusLineKind): string => {
  switch (kind) {
    case 'FIVE_STAR_REVIEW':
      return t('5★ review');
    case 'BAD_REVIEW':
      return t('Bad review');
    case 'REFUND':
      return t('Refund: bad review is now 5★');
    case 'TOP_FHRT':
      return t('Top FHRT');
    case 'LATE_CHECK_IN':
      return t('Late check-in');
    case 'NO_CHECK_OUT':
      return t('No check-out');
    case 'UPSELL':
      return t('Upsell');
    case 'TESTIMONIAL':
      return t('Testimonial');
    case 'BAD_REVIEW_DELETED':
      return t('Bad review deleted by the customer');
    case 'BAD_REVIEW_UPDATED':
      return t('Bad review raised to 5★');
    case 'NOT_RESOLVED':
      return t('Customer issue not resolved');
    case 'NOT_FOLLOWED_UP':
      return t('No follow-up');
    case 'NO_REPLY':
      return t('No reaction or reply');
    case 'ABSENCE':
      return t('Absent without notice');
  }
};

export const readLineDetail = (line: BonusLine): string =>
  [
    line.date === null ? null : formatDayMonth(line.date),
    line.appName === null ? null : readAppLabel(line.appName),
    line.label,
    line.kind === 'BAD_REVIEW' && line.rating !== null
      ? `${line.rating}★`
      : null,
    line.kind === 'FIVE_STAR_REVIEW'
      ? t('{count} characters', { count: line.reviewLength ?? 0 })
      : null,
    line.rank === null ? null : t('rank {rank}', { rank: line.rank }),
    line.lateMinutes === null
      ? null
      : t('{minutes} minutes late', { minutes: line.lateMinutes }),
    line.quantity !== null && line.quantity > 1
      ? t('{count} times', { count: line.quantity })
      : null,
  ]
    .filter((part) => part !== null)
    .join(' · ');

export const readUnpaidTag = (
  line: BonusLine,
): { label: string; tone: ShiftTagTone } | null => {
  switch (line.unpaidReason) {
    case null:
      return null;
    case 'KPI_NOT_MET':
      return { label: t('KPI not met'), tone: 'orange' };
    case 'NO_APP':
      return { label: t('App not recorded'), tone: 'orange' };
    case 'PENDING':
      return { label: t('Waiting for approval'), tone: 'yellow' };
    case 'REJECTED':
      return { label: t('Rejected'), tone: 'red' };
    case 'CANCELLED':
      return { label: t('Cancelled'), tone: 'gray' };
    case 'EXEMPT':
      return { label: t('Deduction waived'), tone: 'green' };
    case 'DISPUTE_ACCEPTED':
      return { label: t('Deduction dropped'), tone: 'green' };
  }
};

export const readDisputeTag = (
  line: BonusLine,
): { label: string; tone: ShiftTagTone } | null => {
  switch (line.dispute?.status) {
    case 'PENDING':
      return { label: t('Disputed, waiting'), tone: 'yellow' };
    case 'REJECTED':
      return { label: t('Dispute not accepted'), tone: 'gray' };
    default:
      return null;
  }
};

export const readMemberNotes = (member: BonusMemberSheet): string[] => [
  ...(member.isPolicyViolation
    ? [t('Shopify policy violation: no bonus this month')]
    : []),
  ...(member.fhrtState === 'FAILED'
    ? [t('FHRT of 5 minutes or more: no bonus this month')]
    : []),
  ...(member.fhrtState === 'MISSING' ? [t('FHRT not entered yet')] : []),
  ...(member.kpiMisses.length === 0
    ? []
    : [
        t('Review KPI not met: {apps}', {
          apps: member.kpiMisses
            .map(
              (miss) =>
                `${readAppLabel(miss.appName)} ${miss.count}/${miss.target}`,
            )
            .join(', '),
        }),
      ]),
];
