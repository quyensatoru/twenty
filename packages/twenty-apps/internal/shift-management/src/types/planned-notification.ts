import { type NotificationRecipients } from '../utils/plan-notification.util';

// A notice a decider plans and a route sends through notify().
export type PlannedNotification = {
  kind: string;
  title: string;
  body: string;
  link: string | null;
  recipients: NotificationRecipients;
  includeCtvGroup: boolean;
  dedupeKey: string;
  actorMemberId: string | null;
};
