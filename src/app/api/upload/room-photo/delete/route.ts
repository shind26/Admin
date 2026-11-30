import { actionError } from "@/lib/action-errors";
import { NextResponse } from "next/server";
import { getCurrentAccount, getAccessScope } from "@/lib/session";
import {
  getStorageConfig,
  objectPathFromPublicUrl,
  removeObjects,
  safeRoomFolder,
} from "@/lib/storage";

/**
 * Xóa một ảnh phòng khỏi Supabase Storage.
 *
 * Chỉ xóa được ảnh nằm trong bucket của hệ thống — URL dán từ nơi khác sẽ bị bỏ qua,
 * để tránh xóa nhầm tài nguyên bên ngoài.
 */
export async function POST(request: Request) {
  try {
    const account = await getCurrentAccount();
    if (!account) {
      return NextResponse.json(
        { error: "Phiên đăng nhập đã hết hạn." },
        { status: 401 },
      );
    }

    const config = getStorageConfig();
    if (!config) {
      return NextResponse.json(
        { error: "Chức năng quản lý ảnh chưa sẵn sàng. Vui lòng liên hệ người quản trị để được hỗ trợ." },
        { status: 501 },
      );
    }

    let payload: { url?: string; maPhong?: string };
    try {
      payload = (await request.json()) as { url?: string; maPhong?: string };
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 },
      );
    }

    const objectPath = objectPathFromPublicUrl(config, payload.url);
    if (!objectPath) {
      // URL ngoài hệ thống hoặc rỗng: không có gì để xóa, coi như thành công.
      return NextResponse.json({ removed: 0, skipped: true });
    }

    // Quản lý tòa chỉ được xóa ảnh của phòng thuộc tòa mình.
    const scope = getAccessScope(account);
    const maPhong = (payload.maPhong ?? "").trim();
    if (!maPhong || !objectPath.startsWith(`${safeRoomFolder(maPhong)}/`)) {
      return NextResponse.json({ error: "Đường dẫn ảnh không thuộc phòng được chọn." }, { status: 403 });
    }
    if (!scope.allBuildings) {
      const { getDbPool } = await import("@/lib/db");
      const { rows } = await getDbPool().query<{ ok: number }>(
        `SELECT 1 AS ok FROM public.phong WHERE ma_phong = $1 AND toa_nha = $2 LIMIT 1`,
        [maPhong, scope.building],
      );
      if (rows.length === 0) {
        return NextResponse.json(
          { error: "Bạn không có quyền xóa ảnh của phòng thuộc cơ sở khác." },
          { status: 403 },
        );
      }
    }

    const removed = await removeObjects(config, [objectPath]);
    if (removed.length === 0) {
      return NextResponse.json(
        { error: "Chưa thể xóa ảnh. Vui lòng thử lại sau ít phút." },
        { status: 502 },
      );
    }

    return NextResponse.json({ removed: removed.length });
  } catch (error) {
    return actionError(error, NextResponse.json({ error: "Chưa thể xử lý ảnh. Vui lòng thử lại sau ít phút." }, { status: 503 }));
  }
}
