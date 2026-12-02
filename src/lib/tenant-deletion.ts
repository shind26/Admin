import "server-only";
import { getDbPool } from "./db";
import type { AccessScope } from "./session";

export class TenantDeletionError extends Error {}

/** Preserve cancelled deposit records while removing an unused tenant profile. */
export async function deleteTenantRecord(id: string, scope: AccessScope) {
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    const tenant = await client.query<{ ho_ten_khach: string | null; so_dt: string | null }>(
      "SELECT ho_ten_khach,so_dt FROM public.khach_thue WHERE ma_khach=$1 FOR UPDATE", [id],
    );
    if (!tenant.rows[0]) throw new TenantDeletionError("Không tìm thấy khách thuê.");
    const holds = await client.query<{ trang_thai: string; toa_nha: string | null }>(
      `SELECT g.trang_thai::text,p.toa_nha FROM public.giu_cho g
       LEFT JOIN public.phong p ON p.ma_phong=g.ma_phong WHERE g.ma_khach=$1 FOR UPDATE OF g`, [id],
    );
    if (!scope.allBuildings && (!scope.building || holds.rows.length === 0
      || holds.rows.some(h => h.toa_nha !== scope.building))) {
      throw new TenantDeletionError("Bạn không có quyền xóa hồ sơ khách ngoài tòa nhà được giao.");
    }
    const related = await client.query<{ contract: boolean; incident: boolean; vehicle: boolean; stay: boolean }>(
      `SELECT
       (EXISTS(SELECT 1 FROM public.hop_dong WHERE ma_khach_dai_dien=$1)
        OR EXISTS(SELECT 1 FROM public.chi_tiet_hop_dong_khach_thue WHERE ma_khach=$1)) AS contract,
       EXISTS(SELECT 1 FROM public.su_co_bao_tri WHERE ma_khach_bao=$1) AS incident,
       EXISTS(SELECT 1 FROM public.phuong_tien WHERE ma_khach=$1) AS vehicle,
       EXISTS(SELECT 1 FROM public.dang_ky_khach_qua_dem WHERE ma_khach_dang_ky=$1) AS stay`, [id],
    );
    const links = related.rows[0];
    if (links.contract) throw new TenantDeletionError("Chưa thể xóa khách vì hồ sơ đang liên kết với hợp đồng thuê.");
    if (links.incident) throw new TenantDeletionError("Chưa thể xóa khách vì hồ sơ đang liên kết với phiếu sự cố.");
    if (links.vehicle) throw new TenantDeletionError("Vui lòng xóa đăng ký phương tiện của khách trước khi xóa hồ sơ.");
    if (links.stay) throw new TenantDeletionError("Chưa thể xóa khách vì hồ sơ đang liên kết với đăng ký khách qua đêm.");
    if (holds.rows.some(h => !["DaHuy", "Đã hủy"].includes(h.trang_thai))) {
      throw new TenantDeletionError("Vui lòng xử lý và hủy các phiếu giữ chỗ còn lại trước khi xóa khách.");
    }
    if (holds.rows.length) {
      const column = await client.query<{ attnotnull: boolean }>(
        `SELECT attnotnull FROM pg_attribute WHERE attrelid='public.giu_cho'::regclass
         AND attname='ma_khach' AND NOT attisdropped`,
      );
      if (column.rows[0]?.attnotnull !== false) {
        throw new TenantDeletionError("Chức năng xóa khách có cọc đã hủy chưa được kích hoạt. Vui lòng liên hệ quản trị hệ thống.");
      }
      const snapshot = JSON.stringify({ ma_khach: id, ho_ten_khach: tenant.rows[0].ho_ten_khach, so_dt: tenant.rows[0].so_dt });
      await client.query(
        `UPDATE public.giu_cho SET ghi_chu=concat_ws(E'\n',NULLIF(ghi_chu,''),$2::text),ma_khach=NULL
         WHERE ma_khach=$1 AND trang_thai::text IN ('DaHuy','Đã hủy')`,
        [id, `[Thông tin khách trước khi xóa hồ sơ] ${snapshot}`],
      );
    }
    await client.query("DELETE FROM public.khach_thue WHERE ma_khach=$1", [id]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
