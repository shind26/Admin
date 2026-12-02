import "server-only";
import type { PoolClient } from "pg";

export const PAID_HOLD_STATUSES = ["DangGiu", "DaThanhToan", "Đã thanh toán", "Đang giữ"];

/** Khóa phòng trước phiếu để các thao tác giữ chỗ không tranh chấp nhau. */
export async function lockReservationRoom(client: PoolClient, roomId: string) {
  const result = await client.query("SELECT ma_phong FROM public.phong WHERE ma_phong=$1 FOR UPDATE", [roomId]);
  if (!result.rows[0]) throw new Error("Không tìm thấy phòng cần xử lý giữ chỗ.");
}

export async function releaseReservationRoom(client: PoolClient, roomId: string) {
  const { rowCount } = await client.query(
    `UPDATE public.phong p SET trang_thai='Trống' WHERE p.ma_phong=$1
     AND p.trang_thai::text IN ('Đã đặt cọc','Đã cọc')
     AND NOT EXISTS (SELECT 1 FROM public.giu_cho gc WHERE gc.ma_phong=p.ma_phong
       AND gc.trang_thai::text IN ('DangGiu','DaThanhToan','Đã thanh toán','Đang giữ','ChoThanhToan','Chờ thanh toán'))
     AND NOT EXISTS (SELECT 1 FROM public.hop_dong hd WHERE hd.ma_phong=p.ma_phong
       AND hd.trang_thai::text IN ('Còn hạn','Đang thuê','Chờ TL','Chờ thanh lý'))`, [roomId],
  );
  return rowCount === 1;
}

