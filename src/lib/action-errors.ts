import "server-only";
import { unstable_rethrow } from "next/navigation";

/** Giữ nguyên chuyển hướng của Next.js; chỉ gửi thông báo an toàn về giao diện. */
export function actionError<T>(error: unknown, fallback: T): T {
  unstable_rethrow(error);
  console.error("Không thể hoàn tất yêu cầu:", error);
  return fallback;
}

export const ACTION_UNAVAILABLE = "Hệ thống đang tạm gián đoạn. Vui lòng thử lại sau ít phút.";
