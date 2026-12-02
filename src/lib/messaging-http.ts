import "server-only";
import { unstable_rethrow } from "next/navigation";
import { getCurrentAccount } from "@/lib/session";
import { chatHistory, listChatContacts, listChats, markChatRead, messagingEnabled, MessagingError, openChat, sendChatMessage } from "./messaging";

type Operation = "inbox" | "contacts" | "open" | "history" | "send" | "read";
function response(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", Pragma: "no-cache", Vary: "Cookie" } });
}
export async function readMessagingJson(request: Request, requireOrigin = true): Promise<Record<string, unknown>> {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  // Next có thể dùng localhost cho request.url khi chạy sau máy chủ nội bộ.
  // Host do trình duyệt gửi vẫn phải khớp chính xác; không chấp nhận origin tùy ý.
  const host = request.headers.get("host");
  if (requireOrigin && (!origin || (origin !== url.origin && (!host || origin !== `${url.protocol}//${host}`)))) {
    throw new MessagingError("Yêu cầu không hợp lệ. Vui lòng tải lại trang và thử lại.", 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new MessagingError("Dữ liệu gửi lên không hợp lệ.", 415);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new MessagingError("Vui lòng nhập đầy đủ thông tin.");
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const part = await reader.read(); if (part.done) break;
      size += part.value.byteLength;
      if (size > 16384) { await reader.cancel(); throw new MessagingError("Tin nhắn quá dài. Vui lòng rút ngắn nội dung.", 413); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value;
  } catch { throw new MessagingError("Dữ liệu gửi lên không hợp lệ."); }
}
export async function messagingRequest(request: Request, operation: Operation, id = "") {
  try {
    const actor = await getCurrentAccount();
    if (!actor) throw new MessagingError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", 401);
    if (!["Admin", "QuanLy"].includes(actor.vai_tro ?? "") || !actor.da_doi_mat_khau) {
      throw new MessagingError("Vui lòng hoàn tất đăng nhập và đổi mật khẩu để sử dụng tin nhắn.", 403);
    }
    if (!messagingEnabled()) throw new MessagingError("Chức năng nhắn tin chưa được mở. Vui lòng quay lại sau.", 503);
    const url = new URL(request.url);
    const q = url.searchParams.get("q") ?? "";
    if (q.length > 100) throw new MessagingError("Từ khóa tìm kiếm quá dài.");
    if (operation === "inbox") return response(await listChats(actor, { search: q, unread: url.searchParams.get("unread") === "1", cursor: url.searchParams.get("cursor") ?? undefined }));
    if (operation === "contacts") return response({ contacts: await listChatContacts(actor, q) });
    if (operation === "history") return response(await chatHistory(actor, id, { before: url.searchParams.get("before") ?? undefined, after: url.searchParams.get("after") ?? undefined }));
    const body = await readMessagingJson(request);
    if (operation === "open") {
      if (typeof body.customerId !== "string") throw new MessagingError("Vui lòng chọn khách thuê.");
      if (body.building !== undefined && (typeof body.building !== "string" || body.building.length > 150)) throw new MessagingError("Tòa nhà được chọn không hợp lệ.");
      return response({ conversation: await openChat(actor, body.customerId, body.building as string | undefined) });
    }
    if (operation === "send") return response({ message: await sendChatMessage(actor, id, body.body, body.clientId) });
    return response(await markChatRead(actor, id, body.lastMessageId));
  } catch (error) {
    if (error instanceof MessagingError) return response({ error: error.message }, error.status);
    unstable_rethrow(error);
    // Chỉ log mã lỗi vận hành; không log nội dung, tài khoản hay token.
    const code = (error as { code?: string })?.code;
    console.error("Messaging request failed", { operation, code: typeof code === "string" ? code : "unavailable" });
    return response({ error: "Chưa thể tải hoặc gửi tin nhắn lúc này. Vui lòng thử lại sau ít phút." }, 503);
  }
}
