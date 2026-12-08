export type CrispResponseWaitRow = {
  id: string;
  name: string | null;
  crispConversationId: string | null;
  sessionId: string | null;
  websiteId: string | null;
  appName: string | null;
  shopDomain: string | null;
  customerMessageAt: string | null;
  endedAt: string | null;
  endedBy: string | null;
  waitMinutes: number | null;
  level: string;
  // RAW_JSON with no database default: null reads as empty.
  memberIds: string[] | null;
  shiftIds: string[] | null;
  isOutsideShift: boolean;
  alertSentAt: string | null;
  ignoredById: string | null;
  ignoreReason: string | null;
  ignoredAt: string | null;
};
