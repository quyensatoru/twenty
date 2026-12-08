export const buildCrispConversationUrl = ({
  websiteId,
  sessionId,
}: {
  websiteId: string | null;
  sessionId: string | null;
}): string | null =>
  websiteId === null || sessionId === null
    ? null
    : `https://app.crisp.chat/website/${websiteId}/inbox/${sessionId}/`;
