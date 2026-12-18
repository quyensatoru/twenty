export const buildCrispConversationUrl = ({
  websiteId,
  sessionId,
}: {
  websiteId: string | null;
  sessionId: string | null;
}): string | null =>
  websiteId === null || sessionId === null
    ? null
    : `https://chat.insight-snap.app/bss/open?website=${encodeURIComponent(websiteId)}&session=${encodeURIComponent(sessionId)}`;
