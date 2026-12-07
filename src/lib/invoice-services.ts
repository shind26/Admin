import "server-only";
import crypto from "node:crypto";
import type { PoolClient } from "pg";

export class InvoiceServiceError extends Error {}
export type InvoiceServiceLine = { id: string; name: string; quantity: number; price: number; amount: number; saved: boolean };

function nonnegative(raw: unknown) {
  const value = raw == null || raw === "" ? NaN : Number(raw);
  if (!Number.isFinite(value) || value < 0) throw new InvoiceServiceError("Số lượng hoặc đơn giá dịch vụ chưa hợp lệ. Vui lòng kiểm tra bảng dịch vụ.");
  return value;
}

export function serviceMonth(raw: string) {
  const value = raw.replace(/^(\d{2})\/(\d{4})$/, "$2-$1");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new InvoiceServiceError("Kỳ hóa đơn chưa hợp lệ.");
  return value;
}

export function monthlyServiceQuantity(unit: string, people: number, vehicles: number): number | null {
  const normalized = unit.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, "");
  if (!normalized.includes("thang")) return null;
  if (normalized === "nguoi/thang") return people;
  if (normalized === "xe/thang") return vehicles;
  if (["phong/thang", "thang"].includes(normalized)) return 1;
  throw new InvoiceServiceError("Có dịch vụ theo tháng chưa rõ cách tính. Vui lòng dùng đơn vị phòng/tháng, người/tháng hoặc xe/tháng.");
}

/** Read-only plan. Period snapshots win; otherwise preserve that contract's last approved price. */
export async function getInvoiceServiceLines(db: PoolClient, contractId: string, meterId: string, rawMonth: string): Promise<InvoiceServiceLine[]> {
  const month = serviceMonth(rawMonth);
  const period=await db.query(`SELECT 1 FROM public.chi_so_dien_nuoc WHERE ma_ky=$1 AND ma_hop_dong=$2
    AND (CASE WHEN thang_nam LIKE '__/____' THEN substring(thang_nam FROM 4)||'-'||substring(thang_nam FROM 1 FOR 2) ELSE thang_nam END)=$3`,[meterId,contractId,month]);
  if(!period.rows.length) throw new InvoiceServiceError("Kỳ dịch vụ không khớp hợp đồng. Vui lòng tải lại trước khi lập hóa đơn.");
  const { rows: saved } = await db.query<{ ma_dich_vu: string; ten_dich_vu: string; so_luong: string; don_gia: string }>(
    `SELECT ct.ma_dich_vu,dv.ten_dich_vu,ct.so_luong::text,ct.don_gia::text
     FROM public.chi_tiet_dich_vu ct JOIN public.dich_vu dv ON dv.ma_dich_vu=ct.ma_dich_vu
     WHERE ct.ma_ky=$1 AND ct.ma_dich_vu NOT IN ('DV_DIEN','DV_NUOC')`, [meterId]);
  const { rows: catalog } = await db.query<{ ma_dich_vu: string; ten_dich_vu: string; don_vi_tinh: string; don_gia: string }>(
    `SELECT ma_dich_vu,ten_dich_vu,don_vi_tinh,don_gia::text FROM public.dich_vu
     WHERE COALESCE(dang_ap_dung,true) AND ma_dich_vu NOT IN ('DV_DIEN','DV_NUOC') ORDER BY ma_dich_vu`);
  const { rows: previous } = await db.query<{ ma_dich_vu: string; don_gia: string }>(
    `SELECT DISTINCT ON(ct.ma_dich_vu) ct.ma_dich_vu,ct.don_gia::text
     FROM public.chi_tiet_dich_vu ct JOIN public.chi_so_dien_nuoc cs ON cs.ma_ky=ct.ma_ky
     WHERE cs.ma_hop_dong=$1 AND cs.ma_ky<>$2 AND cs.trang_thai_duyet='Đã duyệt'
       AND (CASE WHEN cs.thang_nam LIKE '__/____' THEN substring(cs.thang_nam FROM 4)||'-'||substring(cs.thang_nam FROM 1 FOR 2) ELSE cs.thang_nam END)<$3
       AND ct.ma_dich_vu NOT IN ('DV_DIEN','DV_NUOC')
     ORDER BY ct.ma_dich_vu,(CASE WHEN cs.thang_nam LIKE '__/____' THEN substring(cs.thang_nam FROM 4)||'-'||substring(cs.thang_nam FROM 1 FOR 2) ELSE cs.thang_nam END) DESC,cs.ngay_ghi_nhan DESC,cs.ma_ky DESC`, [contractId, meterId, month]);
  const { rows: counts } = await db.query<{ people: number; vehicles: number }>(
    `WITH tenants AS (
       SELECT ma_khach_dai_dien AS ma_khach FROM public.hop_dong WHERE ma_hop_dong=$1 AND ma_khach_dai_dien IS NOT NULL
       UNION SELECT ma_khach FROM public.chi_tiet_hop_dong_khach_thue WHERE ma_hop_dong=$1
         AND trang_thai_luu_tru IN ('Đang ở','DangO') AND (ngay_vao_o IS NULL OR ngay_vao_o<($2::date+INTERVAL '1 month'))
     ) SELECT (SELECT COUNT(*)::int FROM tenants) AS people,
       (SELECT COUNT(*)::int FROM public.phuong_tien pt JOIN tenants t ON t.ma_khach=pt.ma_khach
        WHERE pt.trang_thai::text IN ('HoatDong','DaDuyet','Đã duyệt')
          AND (pt.ma_phong IS NULL OR pt.ma_phong=(SELECT ma_phong FROM public.hop_dong WHERE ma_hop_dong=$1))
          AND (pt.ngay_dang_ky IS NULL OR pt.ngay_dang_ky<($2::date+INTERVAL '1 month'))) AS vehicles`, [contractId, `${month}-01`]);
  const lines: InvoiceServiceLine[] = saved.map(row => {
    const quantity = nonnegative(row.so_luong), price = nonnegative(row.don_gia);
    return { id: row.ma_dich_vu, name: row.ten_dich_vu, quantity, price, amount: Math.round(quantity * price * 100) / 100, saved: true };
  });
  for (const service of catalog) {
    if (lines.some(line => line.id === service.ma_dich_vu)) continue;
    const quantity = monthlyServiceQuantity(service.don_vi_tinh, counts[0]?.people ?? 0, counts[0]?.vehicles ?? 0);
    if (quantity === null) continue;
    const price = nonnegative(previous.find(row => row.ma_dich_vu === service.ma_dich_vu)?.don_gia ?? service.don_gia);
    lines.push({ id: service.ma_dich_vu, name: service.ten_dich_vu, quantity, price, amount: Math.round(quantity * price * 100) / 100, saved: false });
  }
  return lines;
}

/** Caller holds the contract lock and creates invoice + details in the same transaction. */
export async function saveInvoiceServiceSnapshots(db: PoolClient, meterId: string, lines: InvoiceServiceLine[]) {
  for (const line of lines) {
    if (line.saved) continue;
    const result = await db.query(`INSERT INTO public.chi_tiet_dich_vu(ma_ky,ma_dich_vu,so_luong,don_gia)
      VALUES($1,$2,$3,$4) ON CONFLICT(ma_ky,ma_dich_vu) DO NOTHING`, [meterId, line.id, line.quantity, line.price]);
    if (!result.rowCount) {
      const existing = (await db.query("SELECT so_luong,don_gia FROM public.chi_tiet_dich_vu WHERE ma_ky=$1 AND ma_dich_vu=$2", [meterId, line.id])).rows[0];
      if (!existing || Number(existing.so_luong) !== line.quantity || Number(existing.don_gia) !== line.price) throw new InvoiceServiceError("Phí dịch vụ kỳ này đã thay đổi. Vui lòng tải lại trước khi lập hóa đơn.");
    }
  }
}

export async function appendInvoiceServiceDetails(db: PoolClient, invoiceId: string, meterId: string, lines: InvoiceServiceLine[]) {
  await saveInvoiceServiceSnapshots(db, meterId, lines);
  for (const line of lines.filter(line => line.amount > 0)) {
    const detailId = "CT" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    await db.query(`INSERT INTO public.chi_tiet_hoa_don(ma_cthd,ma_hoa_don,ten_khoan_thu,so_luong,don_gia,thanh_tien)
      VALUES($1,$2,$3,$4,$5,$6)`, [detailId, invoiceId, `Dịch vụ: ${line.name}`.slice(0, 100), line.quantity, line.price, line.amount]);
  }
}

