import { type ShiftNotificationRow } from './shift-notification-row';

export type ShiftNotificationBellEntry = Pick<
  ShiftNotificationRow,
  'id' | 'kind' | 'title' | 'body' | 'linkPath' | 'readAt' | 'createdAt'
>;
