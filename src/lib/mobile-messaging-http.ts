import "server-only";
import { unstable_rethrow } from "next/navigation";
import { getDbPool } from "./db";
import { verifyPassword } from "./password";
import { computePasswordStamp } from "./session-token";
import { checkLoginRateLimit, recordFailedLogin, resetLoginRateLimit } from "./rate-limit";
import { createMobileMessageToken, verifyMobileMessageToken, MOBILE_ACCESS_MS, MOBILE_REFRESH_MS } from "./mobile-message-token";
import { chatHistory, listChatContacts, listChats, markChatRead, messagingEnabled, MessagingError, openChat, sendChatMessage, type ChatActor } from "./messaging";
import { readMessagingJson } from "./messaging-http";
import { isTenantAccountRole } from "./tenant-account-role";

type Customer = { ma_tai_khoan: string; ten_dang_nhap: string | null; mat_khau: string | null;
  ho_ten: string | null; vai_tro: string | null; trang_thai: string | null; da_doi_mat_khau: boolean | null };
const columns = "ma_tai_khoan,ten_dang_nhap,mat_khau,ho_ten,vai_tro,trang_thai,da_doi_mat_khau";
const DUMMY_PASSWORD_HASH = "$2b$11$JcYB8o9y2Ym0PoNfOSymIeAp1YVbVRzEP35Ke4Uipom1oCA/p.z6G";
function response(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", Pragma: "no-cache", Vary: "Authorization" } });
}
function requireEnabled() {
  if (!messagingEnabled() || process.env.MOBILE_MESSAGING_ENABLED !== "true") throw new MessagingError("Tin nhắn chưa sẵn sàng. Vui lòng quay lại sau.", 503);
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) throw new MessagingError("Chưa thể kết nối tin nhắn. Vui lòng thử lại sau.", 503);
}
function requireCustomer(account: Customer | undefined): asserts account is Customer {
  if (!account || !isTenantAccountRole(account.vai_tro) || account.trang_thai !== "HoatDong") {
    throw new MessagingError("Tài khoản không còn quyền sử dụng tin nhắn. Vui lòng đăng nhập lại hoặc liên hệ ban quản lý.", 403);
  }
  if (!account.da_doi_mat_khau) throw new MessagingError("Vui lòng đổi mật khẩu tài khoản trước khi sử dụng tin nhắn.", 403);
}
function actor(account: Customer): ChatActor {
  return { ma_tai_khoan: account.ma_tai_khoan, ten_dang_nhap: account.ten_dang_nhap,
    ho_ten: account.ho_ten, vai_tro: "KhachThue", co_so_van_hanh: null, da_doi_mat_khau: true, chatClient: "customer" };
}
function issue(account: Customer) {
  const now = Date.now(), stamp = computePasswordStamp(account.mat_khau), secret = process.env.SESSION_SECRET!;
  return { account: { id: account.ma_tai_khoan, name: account.ho_ten || "Khách thuê" },
    accessToken: createMobileMessageToken({ sub: account.ma_tai_khoan, stamp, exp: now + MOBILE_ACCESS_MS, kind: "access" }, secret),
    refreshToken: createMobileMessageToken({ sub: account.ma_tai_khoan, stamp, exp: now + MOBILE_REFRESH_MS, kind: "refresh" }, secret),
    expiresAt: new Date(now + MOBILE_ACCESS_MS).toISOString() };
}
async function customerFromToken(token: unknown, kind: "access" | "refresh") {
  const claims = verifyMobileMessageToken(token, kind, process.env.SESSION_SECRET!);
  if (!claims) throw new MessagingError("Phiên nhắn tin đã hết hạn. Vui lòng xác thực lại tài khoản.", 401);
  const { rows } = await getDbPool().query<Customer>(`SELECT ${columns} FROM public.tai_khoan WHERE ma_tai_khoan=$1 LIMIT 1`, [claims.sub]);
  const account = rows[0]; requireCustomer(account);
  if (computePasswordStamp(account.mat_khau) !== claims.stamp) throw new MessagingError("Mật khẩu đã thay đổi. Vui lòng xác thực lại tin nhắn.", 401);
  return account;
}
function failure(error: unknown) {
  if (error instanceof MessagingError) return response({ error: error.message }, error.status);
  unstable_rethrow(error);
  const code = (error as { code?: string })?.code;
  console.error("Mobile messaging unavailable", { code: typeof code === "string" ? code : "unavailable" });
  return response({ error: "Chưa thể tải hoặc gửi tin nhắn. Vui lòng thử lại sau ít phút." }, 503);
}
export async function mobileMessagingSession(request: Request) {
  try {
    requireEnabled();
    const body = await readMessagingJson(request, false);
    if (typeof body.refreshToken === "string") return response(issue(await customerFromToken(body.refreshToken, "refresh")));
    if (typeof body.username !== "string" || !body.username.trim() || body.username.length > 150
      || typeof body.password !== "string" || !body.password || body.password.length > 1024) throw new MessagingError("Vui lòng nhập mật khẩu tài khoản của bạn.");
    const name = body.username.trim(), key = `mobile-chat:${name.toLowerCase()}`;
    const ip = (request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "local").slice(0, 100);
    const ipKey = `mobile-chat-ip:${ip}`;
    if (!checkLoginRateLimit(key).allowed || !checkLoginRateLimit(ipKey).allowed) throw new MessagingError("Bạn đã thử quá nhiều lần. Vui lòng đợi 5 phút rồi thử lại.", 429);
    const { rows } = await getDbPool().query<Customer>(`SELECT ${columns} FROM public.tai_khoan WHERE ten_dang_nhap=$1 LIMIT 1`, [name]);
    const account = rows[0];
    const verified = await verifyPassword(body.password, account?.mat_khau || DUMMY_PASSWORD_HASH);
    if (!account || !verified) {
      recordFailedLogin(key, 5);
      recordFailedLogin(ipKey, 30);
      throw new MessagingError("Tài khoản hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.", 401);
    }
    requireCustomer(account); resetLoginRateLimit(key);
    return response(issue(account));
  } catch (error) { return failure(error); }
}
export async function mobileMessagingRequest(request: Request, operation: "inbox" | "contacts" | "open" | "history" | "send" | "read", id = "") {
  try {
    requireEnabled();
    const authorization = request.headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) throw new MessagingError("Vui lòng xác thực tài khoản để mở tin nhắn.", 401);
    const customer = await customerFromToken(authorization.slice(7), "access"), current = actor(customer);
    const url = new URL(request.url), q = url.searchParams.get("q") ?? "";
    if (q.length > 100) throw new MessagingError("Từ khóa tìm kiếm quá dài.");
    if (operation === "inbox") return response(await listChats(current, { search: q, cursor: url.searchParams.get("cursor") ?? undefined }));
    if (operation === "contacts") return response({ contacts: await listChatContacts(current, q) });
    if (operation === "history") return response(await chatHistory(current, id, { before: url.searchParams.get("before") ?? undefined, after: url.searchParams.get("after") ?? undefined }));
    const body = await readMessagingJson(request, false);
    if (operation === "open") {
      if (typeof body.building !== "string" || !body.building || body.building.length > 150) throw new MessagingError("Vui lòng chọn tòa nhà cần liên hệ.");
      return response({ conversation: await openChat(current, customer.ma_tai_khoan, body.building) });
    }
    if (operation === "send") return response({ message: await sendChatMessage(current, id, body.body, body.clientId) });
    return response(await markChatRead(current, id, body.lastMessageId));
  } catch (error) { return failure(error); }
}
