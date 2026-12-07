"use client";

import { useActionState } from "react";

export const ACTION_CONNECTION_ERROR = "Chưa nhận được kết quả. Vui lòng kiểm tra kết nối mạng và kiểm tra lại dữ liệu trước khi thử lại.";

/** Giữ form đang nhập khi không nhận được phản hồi từ máy chủ. */
export function useSafeActionState<State extends { error: string | null }, Payload>(
  action: (state: State, payload: Payload) => Promise<State>,
  initialState: State,
) {
  return useActionState<State, Payload>(async (previous: State, payload: Payload): Promise<State> => {
    try {
      const result = await action(previous, payload);
      if ("success" in result && result.success && typeof window !== "undefined") {
        window.dispatchEvent(new Event("admin-notifications-refresh"));
      }
      return result;
    } catch {
      return {
        ...previous,
        error: ACTION_CONNECTION_ERROR,
        ...("success" in previous ? { success: typeof previous.success === "boolean" ? false : null } : {}),
      };
    }
  }, initialState as Awaited<State>);
}
