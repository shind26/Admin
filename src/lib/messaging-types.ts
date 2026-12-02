export const MESSAGE_MAX_LENGTH = 2000;
export type MessageItem = {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  clientId: string;
  body: string;
  createdAt: string;
};
export type ConversationItem = {
  id: string | null;
  customerId: string;
  customerName: string;
  building: string;
  roomId: string;
  roomName: string;
  lastMessageAt: string | null;
  lastMessage: string | null;
  lastMessageId: string | null;
  unreadCount: number;
  canMessage: boolean;
  unavailableReason: string | null;
};
export type ChatContact = {
  customerId: string;
  customerName: string;
  building: string;
  roomId: string;
  roomName: string;
  canMessage: boolean;
  unavailableReason: string | null;
};
export type InboxPage = { conversations: ConversationItem[]; nextCursor: string | null; unreadCount: number };
export type HistoryPage = { messages: MessageItem[]; hasMore: boolean };

export function messageLength(body: string) { return Array.from(body).length; }
export function normalizeMessage(value: string) { return value.replace(/\r\n?/g, "\n").trim(); }
export function validMessage(value: string) {
  return value.trim().length > 0 && messageLength(value) <= MESSAGE_MAX_LENGTH
    && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]|\p{Surrogate}/u.test(value);
}
