import "server-only";
import type { PoolClient } from "pg";
import { getDbPool } from "@/lib/db";

type Queryable = Pick<PoolClient, "query">;
export type UtilityRates = { donGiaDien: number | null; donGiaNuoc: number | null };

// Chỉ bật sau khi chủ dự án duyệt và áp dụng migration lưu giá theo hợp đồng.
export function contractRatesEnabled() {
  return process.env.CONTRACT_RATES_ENABLED === "true";
}

function price(raw: unknown): number | null {
  const value = raw == null || raw === "" ? NaN : Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

async function catalogRates(db: Queryable, lock = false): Promise<UtilityRates> {
  const { rows } = await db.query<{ ma_dich_vu: string; don_gia: string | null }>(
    `SELECT ma_dich_vu, don_gia::text AS don_gia FROM public.dich_vu
     WHERE ma_dich_vu IN ('DV_DIEN', 'DV_NUOC') AND COALESCE(dang_ap_dung, true)
     ${lock ? "FOR SHARE" : ""}`,
  );
  return {
    donGiaDien: price(rows.find(row => row.ma_dich_vu === "DV_DIEN")?.don_gia),
    donGiaNuoc: price(rows.find(row => row.ma_dich_vu === "DV_NUOC")?.don_gia),
  };
}

export async function getContractUtilityRates(contractId: string, db: Queryable = getDbPool()): Promise<UtilityRates> {
  if (!contractRatesEnabled()) return catalogRates(db);
  const { rows } = await db.query<{ don_gia_dien: string | null; don_gia_nuoc: string | null }>(
    "SELECT don_gia_dien::text, don_gia_nuoc::text FROM public.hop_dong WHERE ma_hop_dong=$1", [contractId],
  );
  // Không thay giá hợp đồng cũ bằng giá danh mục khi thiếu dữ liệu đã thỏa thuận.
  return { donGiaDien: price(rows[0]?.don_gia_dien), donGiaNuoc: price(rows[0]?.don_gia_nuoc) };
}

/** Gọi ngay sau INSERT hợp đồng, trong cùng giao dịch tạo hợp đồng. */
export async function captureContractUtilityRates(client: PoolClient, contractId: string) {
  if (!contractRatesEnabled()) return;
  const rates = await catalogRates(client, true);
  if (rates.donGiaDien === null || rates.donGiaNuoc === null) {
    throw new Error("Chưa có đơn giá điện, nước hợp lệ để lập hợp đồng.");
  }
  const result = await client.query(
    `UPDATE public.hop_dong SET don_gia_dien=$2,don_gia_nuoc=$3
     WHERE ma_hop_dong=$1 AND don_gia_dien IS NULL AND don_gia_nuoc IS NULL`,
    [contractId, rates.donGiaDien, rates.donGiaNuoc],
  );
  if (result.rowCount !== 1) throw new Error("Không thể chốt đơn giá điện, nước cho hợp đồng mới.");
}
