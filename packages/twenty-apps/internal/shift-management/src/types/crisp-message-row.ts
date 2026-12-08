// A crispMessage of the customer-support app, as the Crisp sync reads it.
export type CrispMessageRow = {
  id: string;
  conversationId: string | null;
  sender: string | null;
  messageType: string | null;
  text: string | null;
  content: unknown;
  isAutomated: boolean | null;
  sentAt: string | null;
  createdAt: string;
};
