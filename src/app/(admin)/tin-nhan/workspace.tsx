"use client";

import Link from "next/link";
import { publicApiError } from "@/lib/public-api-error";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Modal } from "@/components/modal";
import { MESSAGE_MAX_LENGTH, messageLength, normalizeMessage, validMessage, type ChatContact, type ConversationItem, type HistoryPage, type InboxPage, type MessageItem } from "@/lib/messaging-types";
import styles from "./messages.module.css";

class ChatApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
async function api<T>(url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, body === undefined ? 15000 : 30000);
  try {
    const response = await fetch(url, {
      method: body === undefined ? "GET" : "POST", credentials: "same-origin", cache: "no-store",
      signal: controller.signal,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const data = await response.json();
    if (!response.ok) throw new ChatApiError(publicApiError(data.error, "Chưa thể thực hiện yêu cầu. Vui lòng thử lại."), response.status);
    return data as T;
  } catch (error) {
    if (error instanceof ChatApiError) throw error;
    if (timedOut) throw new ChatApiError("Kết nối đang chậm. Vui lòng thử lại sau giây lát.", 0);
    throw new ChatApiError("Chưa thể kết nối. Vui lòng kiểm tra mạng và thử lại.", 0);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
  }
}
function mergeMessages(previous: MessageItem[], incoming: MessageItem[]) {
  const map = new Map(previous.map(message => [message.id, message]));
  for (const message of incoming) map.set(message.id, message);
  return [...map.values()].sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0);
}
const messageTime = (value: string) => new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
const messageDay = (value: string) => new Date(value).toLocaleDateString("vi-VN");
const contactKey = (item: { customerId: string; building: string }) => JSON.stringify([item.customerId, item.building]);
type Outgoing = { clientId: string; body: string; status: "sending" | "failed"; error?: string };

export function MessagingWorkspace({ actorId, available }: { actorId: string; available: boolean }) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selected, setSelected] = useState<ConversationItem | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(available);
  const [listError, setListError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [newOpen, setNewOpen] = useState(false);
  const [openingKey, setOpeningKey] = useState("");
  const [online, setOnline] = useState(true);
  const [expired, setExpired] = useState(false);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [olderLoading, setOlderLoading] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [outbox, setOutbox] = useState<Record<string, Outgoing[]>>({});
  const [newBelow, setNewBelow] = useState(false);
  const [inputError, setInputError] = useState("");
  const selectedId = selected?.id ?? "";
  const selectedRef = useRef(selectedId);
  useLayoutEffect(() => { selectedRef.current = selectedId; }, [selectedId]);
  const listRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const anchor = useRef<{ height: number; top: number } | null>(null);
  const messagesRef = useRef<MessageItem[]>([]);
  const syncCursor = useRef("");
  const readAck = useRef(new Map<string, string>());
  const refreshInbox = useCallback(() => { setLoadingList(true); setRefreshKey(value => value + 1); }, []);
  const closeNew = useCallback(() => setNewOpen(false), []);
  const handleError = useCallback((error: unknown) => {
    if (error instanceof ChatApiError && error.status === 401) setExpired(true);
    return error instanceof ChatApiError ? error.message : "Chưa thể thực hiện yêu cầu. Vui lòng thử lại.";
  }, []);
  const resetHistory = () => {
    messagesRef.current = []; syncCursor.current = ""; nearBottom.current = true; anchor.current = null;
    setMessages([]); setNewBelow(false); setHistoryLoading(true); setHistoryError(""); setHasOlder(false); setInputError("");
  };
  const selectConversation = async (conversation: ConversationItem) => {
    if (openingKey) return;
    if (!conversation.canMessage) {
      resetHistory(); setHistoryLoading(false); selectedRef.current = ""; setSelected(conversation); return;
    }
    setOpeningKey(contactKey(conversation)); setListError("");
    try {
      const target = conversation.id ? conversation : (await api<{ conversation: ConversationItem }>("/api/messages", { customerId: conversation.customerId, building: conversation.building })).conversation;
      if (selectedRef.current !== target.id) resetHistory();
      selectedRef.current = target.id ?? "";
      setSelected(target);
      if (!conversation.id) refreshInbox();
    } catch (error) { setListError(handleError(error)); }
    finally { setOpeningKey(""); }
  };

  useEffect(() => {
    const timeout = setTimeout(() => { setLoadingList(available); setDebouncedSearch(search); setCursor(null); setCursorStack([]); }, 300);
    return () => clearTimeout(timeout);
  }, [search, available]);
  useEffect(() => {
    const changed = () => setOnline(navigator.onLine);
    changed(); window.addEventListener("online", changed); window.addEventListener("offline", changed);
    return () => { window.removeEventListener("online", changed); window.removeEventListener("offline", changed); };
  }, []);

  useEffect(() => {
    if (!available) return;
    const controller = new AbortController(); let busy = false, cancelled = false;
    const load = async () => {
      if (busy || !navigator.onLine || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const params = new URLSearchParams({ q: debouncedSearch, unread: unreadOnly ? "1" : "0" });
        if (cursor) params.set("cursor", cursor);
        const result = await api<InboxPage>(`/api/messages?${params}`, undefined, controller.signal);
        if (!cancelled) {
          setConversations(result.conversations); setUnreadCount(result.unreadCount); setNextCursor(result.nextCursor); setListError("");
        }
      } catch (error) { if (!cancelled) setListError(handleError(error)); }
      finally { busy = false; if (!cancelled) setLoadingList(false); }
    };
    void load();
    const interval = setInterval(load, 10000);
    document.addEventListener("visibilitychange", load); window.addEventListener("online", load);
    return () => { cancelled = true; controller.abort(); clearInterval(interval); document.removeEventListener("visibilitychange", load); window.removeEventListener("online", load); };
  }, [available, debouncedSearch, unreadOnly, cursor, refreshKey, handleError]);

  const acknowledge = useCallback(async (id: string, last: string) => {
    if (selectedRef.current !== id || !nearBottom.current || document.visibilityState !== "visible" || !navigator.onLine) return;
    const prior = readAck.current.get(id);
    if (prior && BigInt(prior) >= BigInt(last)) return;
    readAck.current.set(id, last);
    try {
      await api(`/api/messages/threads/${id}/read`, { lastMessageId: last });
      refreshInbox();
    } catch (error) {
      if (readAck.current.get(id) === last) { if (prior) readAck.current.set(id, prior); else readAck.current.delete(id); }
      handleError(error);
    }
  }, [handleError, refreshInbox]);

  useEffect(() => {
    if (!available || !selectedId) return;
    const id = selectedId, controller = new AbortController(); let cancelled = false, busy = false, loaded = false;
    const load = async () => {
      if (busy || !navigator.onLine || document.visibilityState !== "visible") return;
      busy = true;
      try {
        // Chỉ tiến con trỏ qua phần lịch sử đã tải, không nhảy qua tin khách khi gửi tin mới.
        const last = loaded ? syncCursor.current || "0" : undefined;
        const result = await api<HistoryPage>(`/api/messages/threads/${id}${last ? `?after=${last}` : ""}`, undefined, controller.signal);
        if (cancelled || selectedRef.current !== id) return;
        if (!loaded) setHasOlder(result.hasMore);
        if (result.messages.length || !loaded) {
          if (result.messages.length) syncCursor.current = result.messages.at(-1)!.id;
          messagesRef.current = mergeMessages(messagesRef.current, result.messages);
          setMessages(messagesRef.current);
          const received = new Set(result.messages.map(message => message.clientId));
          setOutbox(previous => ({ ...previous, [id]: (previous[id] ?? []).filter(message => !received.has(message.clientId)) }));
          if (loaded && result.messages.length && !nearBottom.current) setNewBelow(true);
        }
        loaded = true; setHistoryLoading(false); setHistoryError("");
        const latest = syncCursor.current;
        if (latest) void acknowledge(id, latest);
      } catch (error) {
        if (!cancelled) {
          setHistoryError(handleError(error));
          if (error instanceof ChatApiError && error.status === 404) { setMessages([]); messagesRef.current = []; }
        }
      } finally { busy = false; if (!cancelled) setHistoryLoading(false); }
    };
    void load(); const interval = setInterval(load, 5000);
    document.addEventListener("visibilitychange", load); window.addEventListener("online", load);
    return () => { cancelled = true; controller.abort(); clearInterval(interval); document.removeEventListener("visibilitychange", load); window.removeEventListener("online", load); };
  }, [available, selectedId, historyKey, handleError, acknowledge]);

  useLayoutEffect(() => {
    const element = listRef.current;
    if (!element) return;
    if (anchor.current) { element.scrollTop = anchor.current.top + element.scrollHeight - anchor.current.height; anchor.current = null; }
    else if (nearBottom.current) { element.scrollTop = element.scrollHeight; setNewBelow(false); }
  }, [messages, outbox, selectedId]);

  const loadOlder = async () => {
    const id = selectedId, first = messagesRef.current[0]?.id;
    if (!first || olderLoading) return;
    setOlderLoading(true);
    try {
      const result = await api<HistoryPage>(`/api/messages/threads/${id}?before=${first}`);
      if (selectedRef.current !== id) return;
      const element = listRef.current;
      if (element) anchor.current = { height: element.scrollHeight, top: element.scrollTop };
      messagesRef.current = mergeMessages(messagesRef.current, result.messages);
      setMessages(messagesRef.current); setHasOlder(result.hasMore); setHistoryError("");
    } catch (error) { if (selectedRef.current === id) setHistoryError(handleError(error)); }
    finally { setOlderLoading(false); }
  };
  const send = async (id: string, outgoing: Outgoing) => {
    setOutbox(previous => ({ ...previous, [id]: [...(previous[id] ?? []).filter(item => item.clientId !== outgoing.clientId), { ...outgoing, status: "sending", error: undefined }] }));
    if (selectedRef.current === id) nearBottom.current = true;
    try {
      const result = await api<{ message: MessageItem }>(`/api/messages/threads/${id}`, { body: outgoing.body, clientId: outgoing.clientId });
      if (selectedRef.current === id) {
        messagesRef.current = mergeMessages(messagesRef.current, [result.message]); setMessages(messagesRef.current);
      }
      setOutbox(previous => ({ ...previous, [id]: (previous[id] ?? []).filter(item => item.clientId !== outgoing.clientId) }));
      refreshInbox();
    } catch (error) {
      const reason = handleError(error);
      setOutbox(previous => ({ ...previous, [id]: (previous[id] ?? []).map(item => item.clientId === outgoing.clientId ? { ...item, status: "failed", error: reason } : item) }));
    }
  };
  const draft = drafts[selectedId] ?? "";
  const pending = outbox[selectedId] ?? [];
  const sending = pending.some(message => message.status === "sending");
  const count = messageLength(draft);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedId || sending || expired || historyLoading || historyError) return;
    const body = normalizeMessage(draft);
    if (!validMessage(body)) { setInputError("Vui lòng nhập tin nhắn hợp lệ, tối đa 2.000 ký tự."); return; }
    setInputError(""); setDrafts(previous => ({ ...previous, [selectedId]: "" }));
    void send(selectedId, { clientId: crypto.randomUUID(), body, status: "sending" });
  };
  const jumpToLatest = () => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    nearBottom.current = true; setNewBelow(false);
    const last = syncCursor.current; if (last) void acknowledge(selectedId, last);
  };

  return <section className={styles.page}>
    <header className={styles.pageHeader}>
      <div><h1>Tin nhắn</h1><p>Trao đổi với khách thuê</p></div>
      {available && <button type="button" className={styles.primaryButton} onClick={() => setNewOpen(true)} disabled={expired || Boolean(openingKey)}>Nhắn tin mới</button>}
    </header>
    {!available ? <div className={styles.unavailable}><h2>Tin nhắn đang được chuẩn bị</h2><p>Chức năng nhắn tin chưa được mở. Vui lòng quay lại sau.</p></div> : <>
      {!online && <p className={styles.notice} role="status">Đang mất kết nối. Nội dung đang nhập và tin chưa gửi được giữ trên trang này.</p>}
      {expired && <p className={styles.error} role="alert">Phiên đăng nhập đã hết hạn. <Link href="/login?switch=1">Đăng nhập lại</Link> để tiếp tục.</p>}
      <div className={`${styles.workspace} ${selected ? styles.hasSelection : ""}`}>
        <aside className={styles.inbox} aria-label="Danh sách khách thuê">
          <div className={styles.inboxHeader}>
            <div className={styles.inboxHeading}><h2>Khách thuê</h2>{unreadCount > 0 && <span className={styles.badge}>{unreadCount} chưa đọc</span>}</div>
            <label className={styles.srOnly} htmlFor="chat-search">Tìm khách hoặc phòng</label>
            <input id="chat-search" type="search" placeholder="Tìm khách hoặc phòng" value={search} maxLength={100} onChange={event => setSearch(event.target.value)} />
            <div className={styles.filters}>
              <button type="button" aria-pressed={!unreadOnly} className={!unreadOnly ? styles.activeFilter : ""} onClick={() => { setLoadingList(true); setUnreadOnly(false); setCursor(null); setCursorStack([]); }}>Tất cả</button>
              <button type="button" aria-pressed={unreadOnly} className={unreadOnly ? styles.activeFilter : ""} onClick={() => { setLoadingList(true); setUnreadOnly(true); setCursor(null); setCursorStack([]); }}>Chưa đọc</button>
            </div>
          </div>
          {listError && <div className={styles.inlineError} role="alert">{listError} <button type="button" onClick={refreshInbox}>Thử lại</button></div>}
          <div className={styles.conversationList} aria-busy={loadingList}>
            {loadingList && conversations.length === 0 ? <p className={styles.empty}>Đang tải khách thuê...</p> : conversations.length === 0 ? <p className={styles.empty}>{unreadOnly ? "Không có tin nhắn chưa đọc." : debouncedSearch ? "Không tìm thấy khách hoặc phòng phù hợp." : "Không có khách thuê trong phạm vi quản lý."}</p> : conversations.map(conversation => <button
              type="button" key={contactKey(conversation)} className={`${styles.conversation} ${selected && contactKey(selected) === contactKey(conversation) ? styles.selected : ""}`} aria-current={selected && contactKey(selected) === contactKey(conversation) ? "true" : undefined}
              disabled={Boolean(openingKey)} onClick={() => void selectConversation(conversation)}>
              <span className={styles.conversationTop}><strong>{conversation.customerName}</strong>{conversation.lastMessageAt && <time dateTime={conversation.lastMessageAt}>{messageDay(conversation.lastMessageAt)}</time>}</span>
              <span className={styles.room}>{conversation.roomName}{conversation.building ? ` · Tòa ${conversation.building}` : ""}</span>
              <span className={styles.preview}>{openingKey === contactKey(conversation) ? "Đang mở..." : conversation.lastMessage ?? conversation.unavailableReason ?? "Chưa có tin nhắn"}</span>
              {conversation.unreadCount > 0 && <span className={styles.unreadDot} aria-label={`${conversation.unreadCount} tin chưa đọc`}>{conversation.unreadCount}</span>}
            </button>)}
          </div>
          {(cursor || nextCursor) && <div className={styles.pagination}>
            <button type="button" disabled={!cursor || loadingList} onClick={() => { setLoadingList(true); const copy = [...cursorStack]; setCursor(copy.pop() || null); setCursorStack(copy); }}>Trước</button>
            <button type="button" disabled={!nextCursor || loadingList} onClick={() => { setLoadingList(true); setCursorStack(previous => [...previous, cursor ?? ""]); setCursor(nextCursor); }}>Tiếp</button>
          </div>}
        </aside>
        <section className={styles.detail} aria-label="Nội dung cuộc trò chuyện">
          {!selected ? <div className={styles.emptyDetail}><h2>Chọn khách để nhắn tin</h2><p>Danh sách bên trái có sẵn khách thuộc phạm vi quản lý của bạn.</p></div> : <>
            <header className={styles.threadHeader}>
              <button type="button" className={styles.backButton} onClick={() => setSelected(null)}>Quay lại</button>
              <div><h2>{selected.customerName}</h2><p>{selected.roomName}{selected.building ? ` · Tòa ${selected.building}` : ""}</p></div>
            </header>
            {!selected.canMessage && <p className={styles.notice} role="status">{selected.unavailableReason}</p>}
            {historyError && <div className={styles.inlineError} role="alert">{historyError} <button type="button" onClick={() => { resetHistory(); setHistoryKey(value => value + 1); }}>Thử lại</button></div>}
            <div ref={listRef} className={styles.messageList} role="log" aria-label="Lịch sử tin nhắn" aria-live="polite" aria-relevant="additions" aria-busy={historyLoading}
              onScroll={() => {
                const element = listRef.current;
                if (!element) return;
                nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 90;
                if (nearBottom.current) { setNewBelow(false); const last = syncCursor.current; if (last) void acknowledge(selectedId, last); }
              }}>
              {historyLoading && <p className={styles.empty}>Đang tải tin nhắn...</p>}
              {hasOlder && <button type="button" className={styles.olderButton} onClick={loadOlder} disabled={olderLoading}>{olderLoading ? "Đang tải..." : "Xem tin nhắn trước"}</button>}
              {!historyLoading && !historyError && messages.length === 0 && pending.length === 0 && <p className={styles.empty}>Chưa có tin nhắn. Bạn có thể bắt đầu cuộc trao đổi bên dưới.</p>}
              {messages.map((message, index) => <div key={message.id}>
                {(index === 0 || messageDay(message.createdAt) !== messageDay(messages[index - 1].createdAt)) && <p className={styles.day}>{messageDay(message.createdAt)}</p>}
                <article className={`${styles.message} ${message.senderId === actorId ? styles.mine : styles.theirs}`}>
                  <div className={styles.bubble}><span className={styles.sender}>{message.senderId === actorId ? "Bạn" : message.senderName}</span><p dir="auto">{message.body}</p><time dateTime={message.createdAt}>{messageTime(message.createdAt)}{message.senderId === actorId ? " · Đã gửi" : ""}</time></div>
                </article>
              </div>)}
              {pending.filter(item => !messages.some(message => message.clientId === item.clientId && message.senderId === actorId)).map(item => <article key={item.clientId} className={`${styles.message} ${styles.mine}`}>
                <div className={styles.bubble}><span className={styles.sender}>Bạn</span><p dir="auto">{item.body}</p>
                  {item.status === "sending" ? <span className={styles.delivery}>Đang gửi...</span> : <div className={styles.failed}><span>{item.error}</span><button type="button" disabled={sending || !online || expired} onClick={() => void send(selectedId, item)}>Gửi lại</button></div>}
                </div>
              </article>)}
            </div>
            {newBelow && <button type="button" className={styles.newMessages} onClick={jumpToLatest}>Tin nhắn mới</button>}
            <form className={styles.composer} onSubmit={submit}>
              <label className={styles.srOnly} htmlFor="message-draft">Nội dung tin nhắn</label>
              <textarea id="message-draft" rows={3} placeholder="Nhập tin nhắn..." value={draft} disabled={expired || !selected.canMessage || Boolean(openingKey)}
                onChange={event => { setDrafts(previous => ({ ...previous, [selectedId]: event.target.value })); setInputError(""); }}
                onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
              <div className={styles.composerFooter}><span className={count > MESSAGE_MAX_LENGTH ? styles.errorText : styles.counter}>{count}/{MESSAGE_MAX_LENGTH}</span>
                <button type="submit" className={styles.primaryButton} disabled={!selectedId || !selected.canMessage || Boolean(openingKey) || !online || expired || sending || historyLoading || Boolean(historyError) || !draft.trim() || count > MESSAGE_MAX_LENGTH}>{sending ? "Đang gửi..." : "Gửi"}</button>
              </div>
              {inputError && <p className={styles.errorText} role="alert">{inputError}</p>}
            </form>
          </>}
        </section>
      </div>
      <NewConversation open={newOpen} onClose={closeNew} onCreated={conversation => { void selectConversation(conversation); setNewOpen(false); setSearch(""); setUnreadOnly(false); setCursor(null); setCursorStack([]); refreshInbox(); }} onError={handleError} />
    </>}
  </section>;
}

function NewConversation({ open, onClose, onCreated, onError }: { open: boolean; onClose: () => void; onCreated: (conversation: ConversationItem) => void; onError: (error: unknown) => string }) {
  const [search, setSearch] = useState("");
  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError("");
      try { const result = await api<{ contacts: ChatContact[] }>(`/api/messages/contacts?q=${encodeURIComponent(search)}`, undefined, controller.signal); if (!cancelled) setContacts(result.contacts); }
      catch (error) { if (!cancelled) setError(onError(error)); }
      finally { if (!cancelled) setLoading(false); }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [open, search, onError]);
  const create = async (contact: ChatContact) => {
    setCreating(contact.customerId); setError("");
    try { const result = await api<{ conversation: ConversationItem }>("/api/messages", { customerId: contact.customerId, building: contact.building }); onCreated(result.conversation); }
    catch (error) { setError(onError(error)); }
    finally { setCreating(""); }
  };
  return <Modal open={open} title="Nhắn tin mới" onClose={onClose} size="sm" dismissible={!creating}>
    <div className={styles.contacts}>
      <label htmlFor="contact-search">Tìm khách hoặc phòng</label>
      <input id="contact-search" type="search" placeholder="Nhập tên khách hoặc phòng" value={search} maxLength={100} onChange={event => setSearch(event.target.value)} />
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      {loading ? <p className={styles.empty}>Đang tìm khách...</p> : !contacts.length ? <p className={styles.empty}>Không tìm thấy khách phù hợp.</p> : contacts.map(contact => <button type="button" key={contactKey(contact)} disabled={Boolean(creating) || !contact.canMessage} onClick={() => void create(contact)}>
        <strong>{contact.customerName}</strong><span>{contact.roomName}{contact.building ? ` · Tòa ${contact.building}` : ""}</span>{contact.unavailableReason && <span>{contact.unavailableReason}</span>}{creating === contact.customerId && <span>Đang mở...</span>}
      </button>)}
    </div>
  </Modal>;
}
