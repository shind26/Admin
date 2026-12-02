import "server-only";
import type { PoolClient } from "pg";
import { getDbPool } from "@/lib/db";
import { getAccessScope, type AccountRow } from "@/lib/session";
import { normalizeMessage, validMessage, type ConversationItem, type ChatContact, type MessageItem } from "./messaging-types";
import { TENANT_ACCOUNT_ROLES } from "./tenant-account-role";

// Fixed allowlist from source code, never interpolated from request data.
const tenantRolesSql = `(${TENANT_ACCOUNT_ROLES.map(role => `'${role}'`).join(",")})`;

export class MessagingError extends Error {
  constructor(message: string, public readonly status = 400) { super(message); }
}
export function messagingEnabled() { return process.env.MESSAGING_ENABLED === "true"; }
export type ChatActor = AccountRow & { chatClient?: "customer" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function threadId(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new MessagingError("Cuộc trò chuyện không hợp lệ.");
  return value;
}
export function messageId(value: unknown): string {
  if (typeof value !== "string" || !/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > BigInt("9223372036854775807")) {
    throw new MessagingError("Mốc tin nhắn không hợp lệ.");
  }
  return value;
}
function permissions(account: ChatActor) {
  if (account.vai_tro === "KhachThue" && account.chatClient === "customer" && account.da_doi_mat_khau) {
    if (!messagingEnabled()) throw new MessagingError("Chức năng nhắn tin chưa được mở. Vui lòng quay lại sau.", 503);
    return { allBuildings: true, building: null, customerId: account.ma_tai_khoan };
  }
  if (!["Admin", "QuanLy"].includes(account.vai_tro ?? "") || !account.da_doi_mat_khau) {
    throw new MessagingError("Bạn cần đăng nhập bằng tài khoản quản trị đã đổi mật khẩu để tiếp tục.", 403);
  }
  if (!messagingEnabled()) throw new MessagingError("Chức năng nhắn tin chưa được mở. Vui lòng quay lại sau.", 503);
  const scope = getAccessScope(account);
  if (!scope.allBuildings && !scope.building) throw new MessagingError("Tài khoản chưa được phân công tòa nhà. Vui lòng liên hệ quản trị viên.", 403);
  return { ...scope, customerId: null };
}
type ThreadRow = { id: string; customer_account_id: string; customer_name: string; building: string; room_id: string; room_name: string; last_message_at: Date | string; last_message_id: string | null };
type MessageRow = { id: string; thread_id: string; sender_account_id: string; sender_name: string; sender_role: string; client_id: string; body: string; created_at: Date | string };
const iso = (date: Date | string) => new Date(date).toISOString();
const message = (row: MessageRow): MessageItem => ({ id: String(row.id), threadId: row.thread_id, senderId: row.sender_account_id,
  senderName: row.sender_name, senderRole: row.sender_role, clientId: row.client_id, body: row.body, createdAt: iso(row.created_at) });
function conversation(row: ThreadRow & { last_body?: string | null; unread_count?: number; can_message?: boolean; unavailable_reason?: string | null }): ConversationItem {
  return { id: row.id, customerId: row.customer_account_id, customerName: row.customer_name, building: row.building,
    roomId: row.room_id, roomName: row.room_name, lastMessageAt: iso(row.last_message_at), lastMessageId: row.last_message_id ? String(row.last_message_id) : null,
    lastMessage: row.last_body ?? null, unreadCount: Number(row.unread_count ?? 0),
    canMessage: row.can_message ?? true, unavailableReason: row.unavailable_reason ?? null };
}
async function accessibleThread(account: ChatActor, id: string, client?: PoolClient, lock = false) {
  const scope = permissions(account);
  const { rows } = await (client ?? getDbPool()).query<ThreadRow>(
    `SELECT t.* FROM messaging.threads t WHERE t.id=$1 AND ($2::boolean OR t.building=$3)
     AND ($4::text IS NULL OR t.customer_account_id=$4) ${lock ? "FOR UPDATE OF t" : ""}`,
    [threadId(id), scope.allBuildings, scope.building, scope.customerId],
  );
  if (!rows[0]) throw new MessagingError("Không tìm thấy cuộc trò chuyện trong phạm vi quản lý của bạn.", 404);
  return rows[0];
}

// Hiện cả khách chưa có hội thoại, khách cũ và khách chưa có tài khoản app.
// Mỗi khách có một mục cho từng tòa, ưu tiên phòng đang ở rồi đến hợp đồng gần nhất tại tòa đó.
const CONTACTS = `WITH candidates AS (
  SELECT DISTINCT ON (COALESCE(tk.ma_tai_khoan::text,'tenant:' || k.ma_khach),COALESCE(p.toa_nha,''))
    COALESCE(tk.ma_tai_khoan::text,'tenant:' || k.ma_khach) AS customer_id,
    COALESCE(NULLIF(k.ho_ten_khach,''),NULLIF(tk.ho_ten,''),k.ma_khach) AS customer_name,
    COALESCE(p.toa_nha,'') AS building,COALESCE(p.ma_phong,'') AS room_id,
    COALESCE(NULLIF(p.ten_hien_thi,''),p.ma_phong,'Chưa có phòng') AS room_name,
    (COALESCE(tk.vai_tro IN ${tenantRolesSql},false) AND NULLIF(btrim(p.toa_nha),'') IS NOT NULL) AS can_message,
    CASE WHEN NOT COALESCE(tk.vai_tro IN ${tenantRolesSql},false) THEN 'Khách chưa có tài khoản ứng dụng.'
      WHEN NULLIF(btrim(p.toa_nha),'') IS NULL THEN 'Khách chưa được gán phòng hoặc tòa nhà.' ELSE NULL END AS unavailable_reason
  FROM public.khach_thue k LEFT JOIN public.tai_khoan tk ON k.ma_tai_khoan=tk.ma_tai_khoan
  LEFT JOIN LATERAL (
    SELECT hd.ma_hop_dong,hd.ma_phong,hd.ngay_bd,
      (hd.trang_thai IN ('Còn hạn','Đang thuê') AND (hd.ma_khach_dai_dien=k.ma_khach OR EXISTS (
        SELECT 1 FROM public.chi_tiet_hop_dong_khach_thue ct WHERE ct.ma_hop_dong=hd.ma_hop_dong AND ct.ma_khach=k.ma_khach
          AND (ct.trang_thai_luu_tru IS NULL OR ct.trang_thai_luu_tru IN ('Đang ở','DangO'))))) AS current_stay
    FROM public.hop_dong hd WHERE hd.ma_khach_dai_dien=k.ma_khach OR EXISTS (
      SELECT 1 FROM public.chi_tiet_hop_dong_khach_thue ct WHERE ct.ma_hop_dong=hd.ma_hop_dong AND ct.ma_khach=k.ma_khach)
  ) current_contract ON true LEFT JOIN public.phong p ON p.ma_phong=current_contract.ma_phong
  WHERE true
    AND ($1::boolean OR p.toa_nha=$2)
  ORDER BY COALESCE(tk.ma_tai_khoan::text,'tenant:' || k.ma_khach),COALESCE(p.toa_nha,''),
    current_contract.current_stay DESC NULLS LAST,current_contract.ngay_bd DESC NULLS LAST,current_contract.ma_hop_dong DESC,k.ma_khach
)`;
type ContactRow = { customer_id: string; customer_name: string; building: string; room_id: string; room_name: string; can_message: boolean; unavailable_reason: string | null };
export async function listChatContacts(account: ChatActor, search = "") {
  const scope = permissions(account);
  const { rows } = await getDbPool().query<ContactRow>(
    `${CONTACTS} SELECT * FROM candidates c WHERE ($3='' OR c.customer_name ILIKE '%' || $3 || '%' OR c.room_id ILIKE '%' || $3 || '%' OR c.room_name ILIKE '%' || $3 || '%')
     AND ($4::text IS NULL OR c.customer_id=$4)
     ORDER BY c.customer_name,c.customer_id,c.building LIMIT 50`, [scope.allBuildings, scope.building, search.slice(0, 100), scope.customerId],
  );
  return rows.map((row): ChatContact => ({ customerId: row.customer_id, customerName: row.customer_name, building: row.building, roomId: row.room_id, roomName: row.room_name, canMessage: row.can_message, unavailableReason: row.unavailable_reason }));
}
export async function openChat(account: ChatActor, customerId: string, building?: string) {
  const scope = permissions(account);
  if (scope.customerId && customerId !== scope.customerId) throw new MessagingError("Bạn chỉ có thể mở cuộc trò chuyện của mình.", 403);
  if (!customerId || customerId.length > 150) throw new MessagingError("Vui lòng chọn khách thuê.");
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<ContactRow>(
      `${CONTACTS} SELECT * FROM candidates c WHERE c.customer_id=$3 AND c.can_message AND ($4::text IS NULL OR c.building=$4)`, [scope.allBuildings, scope.building, customerId, building ?? null],
    );
    const contact = rows[0];
    if (!contact) throw new MessagingError("Không tìm thấy khách có tài khoản ứng dụng trong tòa được chọn. Vui lòng tải lại danh sách khách.", 404);
    const result = await client.query<ThreadRow>(
      `INSERT INTO messaging.threads(customer_account_id,customer_name,building,room_id,room_name) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT(customer_account_id,building) DO UPDATE SET customer_name=excluded.customer_name,room_id=excluded.room_id,room_name=excluded.room_name RETURNING *`,
      [contact.customer_id, contact.customer_name, contact.building, contact.room_id, contact.room_name],
    );
    await client.query("COMMIT");
    return conversation(result.rows[0]);
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
export async function listChats(account: ChatActor, options: { search?: string; unread?: boolean; cursor?: string } = {}) {
  const scope = permissions(account);
  let cursor: { time: string | null; name: string; customerId: string; building: string } | null = null;
  if (options.cursor) {
    if (options.cursor.length > 4096) throw new MessagingError("Mốc danh sách không hợp lệ.");
    try {
      const parsed = JSON.parse(Buffer.from(options.cursor, "base64url").toString("utf8"));
      if ((parsed.time !== null && (typeof parsed.time !== "string" || !Number.isFinite(Date.parse(parsed.time))))
        || typeof parsed.name !== "string" || parsed.name.length > 300
        || typeof parsed.customerId !== "string" || !parsed.customerId || parsed.customerId.length > 150
        || typeof parsed.building !== "string" || parsed.building.length > 150) throw new Error();
      cursor = { time: parsed.time, name: parsed.name, customerId: parsed.customerId, building: parsed.building };
    } catch { throw new MessagingError("Danh sách đã thay đổi. Vui lòng tải lại."); }
  }
  type InboxRow = Omit<ThreadRow, "id" | "last_message_at"> & {
    id: string | null; last_message_at: Date | string | null; sort_time: string | null;
    last_body: string | null; unread_count: number; can_message: boolean; unavailable_reason: string | null;
  };
  const { rows } = await getDbPool().query<InboxRow>(
    `${CONTACTS}, recipients AS (
      SELECT t.id,c.customer_id AS customer_account_id,c.customer_name,c.building,c.room_id,c.room_name,
        CASE WHEN t.last_message_id IS NOT NULL THEN t.last_message_at END AS last_message_at,
        t.last_message_id,c.can_message,c.unavailable_reason
      FROM candidates c LEFT JOIN messaging.threads t ON t.customer_account_id=c.customer_id AND t.building=c.building
      WHERE ($11::text IS NULL OR c.customer_id=$11)
      UNION ALL
      SELECT t.id,t.customer_account_id,t.customer_name,t.building,t.room_id,t.room_name,
        CASE WHEN t.last_message_id IS NOT NULL THEN t.last_message_at END,t.last_message_id,
        COALESCE(tk.vai_tro IN ${tenantRolesSql},false),
        CASE WHEN NOT COALESCE(tk.vai_tro IN ${tenantRolesSql},false) THEN 'Khách chưa có tài khoản ứng dụng.' ELSE NULL END
      FROM messaging.threads t LEFT JOIN public.tai_khoan tk ON tk.ma_tai_khoan=t.customer_account_id
      WHERE ($1::boolean OR t.building=$2) AND ($11::text IS NULL OR t.customer_account_id=$11) AND NOT EXISTS (
        SELECT 1 FROM candidates c WHERE c.customer_id=t.customer_account_id AND c.building=t.building)
    ), inbox AS (
      SELECT t.*,lm.body AS last_body,t.last_message_at::text AS sort_time,
        (SELECT count(*)::int FROM messaging.messages m WHERE m.thread_id=t.id AND m.sender_account_id<>$3
          AND m.id>COALESCE(r.last_read_id,0)) AS unread_count
      FROM recipients t LEFT JOIN messaging.messages lm ON lm.id=t.last_message_id
      LEFT JOIN messaging.reads r ON r.thread_id=t.id AND r.account_id=$3
    ) SELECT * FROM inbox WHERE ($4='' OR customer_name ILIKE '%' || $4 || '%' OR room_id ILIKE '%' || $4 || '%' OR room_name ILIKE '%' || $4 || '%')
      AND (NOT $5::boolean OR unread_count>0)
      AND (NOT $6::boolean
        OR ($7::timestamptz IS NOT NULL AND (last_message_at<$7 OR last_message_at IS NULL
          OR (last_message_at=$7 AND (customer_name,customer_account_id,building)>($8::text,$9::text,$10::text))))
        OR ($7::timestamptz IS NULL AND last_message_at IS NULL AND (customer_name,customer_account_id,building)>($8::text,$9::text,$10::text)))
    ORDER BY last_message_at DESC NULLS LAST,customer_name,customer_account_id,building LIMIT 51`,
    [scope.allBuildings, scope.building, account.ma_tai_khoan, (options.search ?? "").slice(0, 100), options.unread ?? false,
      Boolean(cursor), cursor?.time ?? null, cursor?.name ?? null, cursor?.customerId ?? null, cursor?.building ?? null, scope.customerId],
  );
  const summary = await getDbPool().query<{ count: number }>(
    `SELECT count(*)::int AS count FROM messaging.messages m JOIN messaging.threads t ON t.id=m.thread_id
     LEFT JOIN messaging.reads r ON r.thread_id=t.id AND r.account_id=$1
     WHERE ($2::boolean OR t.building=$3) AND ($4::text IS NULL OR t.customer_account_id=$4)
       AND m.sender_account_id<>$1 AND m.id>COALESCE(r.last_read_id,0)`,
    [account.ma_tai_khoan, scope.allBuildings, scope.building, scope.customerId],
  );
  const page = rows.slice(0, 50), last = page.at(-1);
  return { conversations: page.map((row): ConversationItem => ({ id: row.id, customerId: row.customer_account_id,
    customerName: row.customer_name, building: row.building, roomId: row.room_id, roomName: row.room_name,
    lastMessageAt: row.last_message_at ? iso(row.last_message_at) : null, lastMessage: row.last_body,
    lastMessageId: row.last_message_id ? String(row.last_message_id) : null, unreadCount: Number(row.unread_count),
    canMessage: row.can_message, unavailableReason: row.unavailable_reason })), unreadCount: Number(summary.rows[0]?.count ?? 0),
    nextCursor: rows.length > 50 && last ? Buffer.from(JSON.stringify({ time: last.sort_time, name: last.customer_name, customerId: last.customer_account_id, building: last.building })).toString("base64url") : null };
}
export async function chatHistory(account: ChatActor, id: string, options: { before?: string; after?: string } = {}) {
  permissions(account);
  if (options.before && options.after) throw new MessagingError("Yêu cầu tải tin nhắn không hợp lệ.");
  const before = options.before ? messageId(options.before) : null;
  const after = options.after === "0" ? "0" : options.after ? messageId(options.after) : null;
  await accessibleThread(account, id);
  const { rows } = await getDbPool().query<MessageRow>(
    `SELECT m.* FROM messaging.messages m WHERE m.thread_id=$1 AND ($2::bigint IS NULL OR m.id<$2) AND ($3::bigint IS NULL OR m.id>$3)
     ORDER BY m.id ${after ? "ASC" : "DESC"} LIMIT 51`, [id, before, after],
  );
  const page = rows.slice(0, 50);
  return { messages: (after ? page : page.reverse()).map(message), hasMore: rows.length > 50 };
}
export async function sendChatMessage(account: ChatActor, id: string, raw: unknown, clientId: unknown) {
  permissions(account);
  if (typeof raw !== "string" || typeof clientId !== "string" || !UUID.test(clientId)) throw new MessagingError("Tin nhắn gửi lên không hợp lệ.");
  const body = normalizeMessage(raw);
  if (!validMessage(body)) throw new MessagingError("Tin nhắn cần có nội dung, tối đa 2.000 ký tự và không chứa ký tự điều khiển.");
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    const thread = await accessibleThread(account, id, client, true);
    const existing = await client.query<MessageRow>("SELECT * FROM messaging.messages WHERE thread_id=$1 AND sender_account_id=$2 AND client_id=$3", [id, account.ma_tai_khoan, clientId]);
    if (existing.rows[0]) {
      if (existing.rows[0].body !== body) throw new MessagingError("Yêu cầu gửi lại không khớp nội dung ban đầu. Vui lòng tạo tin nhắn mới.", 409);
      await client.query("COMMIT");
      return message(existing.rows[0]);
    }
    // Giữ tài khoản người nhận ổn định cho đến khi giao dịch gửi tin hoàn tất.
    const recipient = await client.query(
      `SELECT ma_tai_khoan FROM public.tai_khoan WHERE ma_tai_khoan=$1 AND vai_tro IN ${tenantRolesSql} FOR SHARE`,
      [thread.customer_account_id],
    );
    if (!recipient.rows[0]) throw new MessagingError("Khách không còn tài khoản ứng dụng hợp lệ. Vui lòng tải lại danh sách khách.", 409);
    const limit = await client.query<{ attempts: number }>(
      `WITH expired AS (DELETE FROM messaging.send_limits WHERE account_id IN
        (SELECT account_id FROM messaging.send_limits WHERE resets_at<=now() AND account_id<>$1 LIMIT 100))
       INSERT INTO messaging.send_limits(account_id,attempts,resets_at) VALUES ($1,1,now()+interval '1 minute')
       ON CONFLICT(account_id) DO UPDATE SET attempts=CASE WHEN send_limits.resets_at<=now() THEN 1 ELSE send_limits.attempts+1 END,
       resets_at=CASE WHEN send_limits.resets_at<=now() THEN now()+interval '1 minute' ELSE send_limits.resets_at END RETURNING attempts`,
      [account.ma_tai_khoan],
    );
    if (limit.rows[0].attempts > 30) throw new MessagingError("Bạn gửi tin quá nhanh. Vui lòng đợi một phút rồi thử lại.", 429);
    const { rows } = await client.query<MessageRow>(
      `INSERT INTO messaging.messages(thread_id,sender_account_id,sender_name,sender_role,client_id,body) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [id, account.ma_tai_khoan, account.ho_ten || (account.vai_tro === "KhachThue" ? "Khách thuê" : "Ban quản lý"), account.vai_tro, clientId, body],
    );
    await client.query("UPDATE messaging.threads SET last_message_id=$2,last_message_at=$3 WHERE id=$1", [id, rows[0].id, rows[0].created_at]);
    await client.query("COMMIT");
    return message(rows[0]);
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
export async function markChatRead(account: ChatActor, id: string, lastId: unknown) {
  permissions(account);
  const last = messageId(lastId);
  await accessibleThread(account, id);
  const { rowCount } = await getDbPool().query(
    `INSERT INTO messaging.reads(thread_id,account_id,last_read_id)
     SELECT $1,$2,m.id FROM messaging.messages m WHERE m.thread_id=$1 AND m.id=$3
     ON CONFLICT(thread_id,account_id) DO UPDATE SET last_read_id=GREATEST(reads.last_read_id,excluded.last_read_id)`,
    [id, account.ma_tai_khoan, last],
  );
  if (!rowCount) throw new MessagingError("Không tìm thấy tin nhắn cần đánh dấu đã đọc.", 404);
  return { success: true };
}
