// A crispConversation of the customer-support app, as the Crisp sync reads it.
export type CrispConversationRow = {
  id: string;
  sessionId: string | null;
  websiteId: string | null;
  appName: string | null;
  shopDomain: string | null;
};
