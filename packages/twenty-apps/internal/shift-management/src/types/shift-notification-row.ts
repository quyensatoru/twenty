export type ShiftNotificationRow = {
  id: string;
  // Null is the CTV group post.
  recipientMemberId: string | null;
  kind: string | null;
  title: string | null;
  body: string | null;
  linkPath: string | null;
  dedupeKey: string | null;
  readAt: string | null;
  mattermostStatus: string | null;
  mattermostError: string | null;
  createdAt: string;
};
