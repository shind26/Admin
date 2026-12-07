"use client";

import { useSafeActionState } from "@/components/use-safe-action-state";
import { setTenantAccountStatus, type TenantAccountState } from "./tenant-account-actions";
import styles from "@/components/business.module.css";

const initialState: TenantAccountState = { error: null, success: null };

export function TenantAccountButton({ tenantId, accountId, name, status }: {
  tenantId: string;
  accountId: string;
  name: string;
  status: string | null;
}) {
  const [state, formAction, pending] = useSafeActionState(setTenantAccountStatus, initialState);
  if (status !== "HoatDong" && status !== "Khoa") return null;
  const locked = status === "Khoa";
  return (
    <div style={{ marginTop: 8 }}>
      <form action={formAction} onSubmit={event => {
        const message = locked
          ? `Mở khóa tài khoản app của ${name}?`
          : `Khóa tài khoản app của ${name}? Khách sẽ không thể đăng nhập cho đến khi được mở khóa.`;
        if (!window.confirm(message)) event.preventDefault();
      }}>
        <input type="hidden" name="maKhach" value={tenantId} />
        <input type="hidden" name="maTaiKhoan" value={accountId} />
        <input type="hidden" name="trangThaiCu" value={status} />
        <input type="hidden" name="trangThaiMoi" value={locked ? "HoatDong" : "Khoa"} />
        <button type="submit" className={locked ? styles.linkButton : styles.dangerSmall} disabled={pending}>
          {pending ? "Đang xử lý..." : locked ? "Mở khóa" : "Khóa tài khoản"}
        </button>
      </form>
      {state.error && <p role="alert" className={styles.rowError} style={{ whiteSpace: "normal", maxWidth: 240 }}>{state.error}</p>}
      {state.success && <span role="status" className={styles.muted}>{state.success}</span>}
    </div>
  );
}
