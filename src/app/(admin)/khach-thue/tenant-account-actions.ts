"use server";

import { revalidatePath } from "next/cache";
import { actionError, ACTION_UNAVAILABLE } from "@/lib/action-errors";
import { getDbPool } from "@/lib/db";
import { assertTenantInScope } from "@/lib/guards";
import { getCurrentAccount, requireScope } from "@/lib/session";

export type TenantAccountState = { error: string | null; success: string | null };

function text(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Change only the linked customer's login status; never passwords or rental records. */
export async function setTenantAccountStatus(
  _previous: TenantAccountState,
  data: FormData,
): Promise<TenantAccountState> {
  try {
    if (!await getCurrentAccount()) return { error: "Phiên đăng nhập đã hết hạn.", success: null };
    const { scope } = await requireScope();
    const tenantId = text(data, "maKhach");
    const accountId = text(data, "maTaiKhoan");
    const previousStatus = text(data, "trangThaiCu");
    const nextStatus = text(data, "trangThaiMoi");
    if (!tenantId || !accountId) return { error: "Khách chưa có tài khoản app để khóa hoặc mở khóa.", success: null };
    if (!((previousStatus === "HoatDong" && nextStatus === "Khoa") ||
          (previousStatus === "Khoa" && nextStatus === "HoatDong"))) {
      return { error: "Trạng thái tài khoản không phù hợp. Vui lòng tải lại danh sách.", success: null };
    }
    const denied = await assertTenantInScope(tenantId, scope);
    if (denied) return { error: denied, success: null };

    // Restrict the account ID by its real profile link and recheck the displayed status atomically.
    // A shared account requires an administrator: locking it can affect residents in other buildings.
    const { rowCount } = await getDbPool().query(
      `UPDATE public.tai_khoan tk SET trang_thai = $1
       WHERE tk.ma_tai_khoan = $2 AND tk.trang_thai = $3
         AND tk.vai_tro IN ('KhachThue', 'Đại diện hợp đồng', 'Thành viên ở cùng')
         AND EXISTS (
           SELECT 1 FROM public.khach_thue k
           WHERE k.ma_khach = $4 AND k.ma_tai_khoan = tk.ma_tai_khoan
         )
         AND ($5::boolean OR NOT EXISTS (
           SELECT 1 FROM public.khach_thue other
           WHERE other.ma_tai_khoan = tk.ma_tai_khoan AND other.ma_khach <> $4
         ))`,
      [nextStatus, accountId, previousStatus, tenantId, scope.allBuildings],
    );
    if (rowCount !== 1) {
      return { error: "Chưa thể đổi trạng thái. Vui lòng tải lại danh sách; nếu tài khoản dùng chung, hãy nhờ quản trị viên xử lý.", success: null };
    }
    revalidatePath("/khach-thue");
    return { error: null, success: nextStatus === "Khoa" ? "Đã khóa tài khoản app." : "Đã mở khóa tài khoản app." };
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}
