"use server";

import { actionError, ACTION_UNAVAILABLE } from "@/lib/action-errors";

import { getInvoiceServiceLines, appendInvoiceServiceDetails, InvoiceServiceError, type InvoiceServiceLine } from "@/lib/invoice-services";
import { meterReviewVersion } from "@/lib/meter-review";
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { createNotification } from "@/lib/notifications";
import { getDbPool } from "@/lib/db";
import { getContractUtilityRates } from "@/lib/contract-rates";
import { assertContractInScope, assertMeterInScope, assertRoomInScope } from "@/lib/guards";
import { getCurrentAccount, requireScope } from "@/lib/session";

export type MeterFormState = { error: string | null; success: string | null };

const METER_STATUSES = ["Chờ duyệt", "Đã duyệt", "Từ chối"];

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function number(formData: FormData, key: string) {
  const raw = text(formData, key);
  if (!raw) return null;
  const parsed = Number(raw.replace(/,/g, "."));
  return Number.isFinite(parsed) ? parsed : null;
}

/** Kiểm tra theo MeterController.ValidateForm. */
async function validate(
  maHopDong: string,
  thangNam: string,
  chiSoDienCu: number | null,
  chiSoDienMoi: number | null,
  chiSoNuocCu: number | null,
  chiSoNuocMoi: number | null,
  trangThai: string,
  currentId?: string,
  db: Pick<PoolClient, "query"> = getDbPool(),
): Promise<string | null> {
  if ([chiSoDienCu, chiSoDienMoi, chiSoNuocCu, chiSoNuocMoi].some(value => value === null || !Number.isFinite(value) || value < 0)) return "Chỉ số điện nước phải là số không âm và không được bỏ trống.";
  if (
    chiSoDienCu !== null &&
    chiSoDienMoi !== null &&
    chiSoDienMoi < chiSoDienCu
  ) {
    return "Chỉ số điện mới phải lớn hơn hoặc bằng chỉ số cũ.";
  }
  if (
    chiSoNuocCu !== null &&
    chiSoNuocMoi !== null &&
    chiSoNuocMoi < chiSoNuocCu
  ) {
    return "Chỉ số nước mới phải lớn hơn hoặc bằng chỉ số cũ.";
  }
  if (!METER_STATUSES.includes(trangThai))
    return "Trạng thái duyệt không hợp lệ.";

  const { rows: contractRows } = await db.query(
    "SELECT 1 FROM public.hop_dong WHERE ma_hop_dong = $1 LIMIT 1",
    [maHopDong],
  );
  if (contractRows.length === 0) return "Hợp đồng không tồn tại.";

  const { rows: duplicateRows } = await db.query(
    `SELECT 1 FROM public.chi_so_dien_nuoc
     WHERE ma_hop_dong = $1
       AND (CASE WHEN thang_nam LIKE '__/____' THEN substring(thang_nam FROM 4) || '-' || substring(thang_nam FROM 1 FOR 2) ELSE thang_nam END) = $2
       AND ($3::text IS NULL OR ma_ky <> $3)
     LIMIT 1`,
    [maHopDong, thangNam, currentId ?? null],
  );
  if (duplicateRows.length > 0) return "Hợp đồng đã có chỉ số trong kỳ này.";

  return null;
}

/** Ghi chỉ số theo MeterController.Create. */
class MeterInputError extends Error {}

async function saveMeterReading(formData: FormData, editing: boolean, approving = false): Promise<MeterFormState> {
  const account = await getCurrentAccount();
  if (!account) return { error: "Phiên đăng nhập đã hết hạn.", success: null };
  const { scope } = await requireScope();
  const maHopDong = text(formData, "maHopDong");
  const maKy = editing ? text(formData, "maKy") : "DN" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
  if (!maKy || !maHopDong) return { error: "Thiếu mã kỳ hoặc hợp đồng.", success: null };
  const guard = await assertContractInScope(maHopDong, scope);
  if (guard) return { error: guard, success: null };
  if (editing) {
    const meterGuard = await assertMeterInScope(maKy, scope);
    if (meterGuard) return { error: meterGuard, success: null };
  }
  const recordedAt = text(formData, "ngayGhiNhan") || (editing ? new Date().toISOString() : "");
  if (!editing && (
    !/^\d{4}-\d{2}-\d{2}$/.test(recordedAt) ||
    !Number.isFinite(Date.parse(`${recordedAt}T00:00:00Z`)) ||
    new Date(`${recordedAt}T00:00:00Z`).toISOString().slice(0, 10) !== recordedAt
  )) return { error: "Ngày ghi nhận không hợp lệ.", success: null };
  const rawPeriod = editing ? text(formData, "thangNam") : recordedAt.slice(0, 7);
  const thangNam = /^\d{2}\/\d{4}$/.test(rawPeriod) ? rawPeriod.slice(3) + "-" + rawPeriod.slice(0, 2) : rawPeriod;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(thangNam)) return { error: "Tháng ghi chỉ số không hợp lệ. Vui lòng chọn lại ngày ghi nhận.", success: null };
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    // Serialize periods of a contract, including validation and invoice generation.
    await client.query("SELECT ma_hop_dong FROM public.hop_dong WHERE ma_hop_dong = $1 FOR UPDATE", [maHopDong]);
    let oldDien = number(formData, "chiSoDienCu");
    let oldNuoc = number(formData, "chiSoNuocCu");
    const status = !editing || approving ? "Đã duyệt" : "Chờ duyệt";
    if (editing) {
      const { rows } = await client.query(
        "SELECT *, ngay_ghi_nhan::text AS ngay_ghi_nhan FROM public.chi_so_dien_nuoc WHERE ma_ky = $1 FOR UPDATE", [maKy]);
      if (!rows[0]) throw new MeterInputError("Không tìm thấy kỳ ghi chỉ số.");
      const current = rows[0];
      if (current.trang_thai_duyet !== "Chờ duyệt") {
        throw new MeterInputError("Chỉ số đã được duyệt hoặc từ chối. Không thể chỉnh sửa lại.");
      }
      const currentPeriod = current.thang_nam.replace(/^(\d{2})\/(\d{4})$/, "$2-$1");
      if (maHopDong !== current.ma_hop_dong || thangNam !== currentPeriod) {
        throw new MeterInputError("Hợp đồng hoặc kỳ ghi đã thay đổi. Vui lòng tải lại danh sách.");
      }
      if (approving && text(formData, "reviewVersion") !== meterReviewVersion(current)) {
        throw new MeterInputError("Chỉ số hoặc ảnh khách gửi đã thay đổi từ khi mở form. Vui lòng đóng form và mở lại để kiểm tra.");
      }
      if (!approving && text(formData, "trangThai") && text(formData, "trangThai") !== "Chờ duyệt") {
        throw new MeterInputError("Vui lòng mở form Duyệt chỉ số để kiểm tra và xác nhận duyệt.");
      }
      if (current.chi_so_dien_cu === null || current.chi_so_nuoc_cu === null) {
        throw new MeterInputError("Kỳ này chưa đủ chỉ số cũ. Vui lòng đối chiếu dữ liệu bàn giao trước khi duyệt.");
      }
      oldDien = Number(current.chi_so_dien_cu);
      oldNuoc = Number(current.chi_so_nuoc_cu);
    }
    const newDien = number(formData, "chiSoDienMoi");
    const newNuoc = number(formData, "chiSoNuocMoi");
    const problem = await validate(maHopDong, thangNam, oldDien, newDien, oldNuoc, newNuoc, status, editing ? maKy : undefined, client);
    if (problem) throw new MeterInputError(problem);
    const anhDien = text(formData, "anhDien") || text(formData, "anhCongToDien") || null;
    const anhNuoc = text(formData, "anhNuoc") || text(formData, "anhCongToNuoc") || null;
    if (editing) {
      const result = await client.query(
        `UPDATE public.chi_so_dien_nuoc SET chi_so_dien_moi=$2,chi_so_nuoc_moi=$3,trang_thai_duyet=$4
         WHERE ma_ky=$1 AND trang_thai_duyet='Chờ duyệt'`, [maKy, newDien, newNuoc, status]);
      if (result.rowCount !== 1) throw new MeterInputError("Kỳ chỉ số vừa được xử lý. Vui lòng tải lại danh sách.");
    } else {
      await client.query(
        `INSERT INTO public.chi_so_dien_nuoc
         (ma_ky,ma_hop_dong,thang_nam,chi_so_dien_cu,chi_so_dien_moi,chi_so_nuoc_cu,chi_so_nuoc_moi,ngay_ghi_nhan,trang_thai_duyet,anh_dien,anh_nuoc)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [maKy, maHopDong, thangNam, oldDien, newDien, oldNuoc, newNuoc, recordedAt, status, anhDien, anhNuoc],
      );
    }
    if (status === "Đã duyệt") {
      await syncMeterToInvoice(client, maKy);
      await client.query(
        `UPDATE public.phong SET chi_so_dien=$1, chi_so_nuoc=$2, ngay_cap_nhat_chi_so=NOW()
         WHERE ma_phong=(SELECT ma_phong FROM public.hop_dong WHERE ma_hop_dong=$3)`,
        [newDien, newNuoc, maHopDong],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    if (!(error instanceof MeterInputError || error instanceof InvoiceServiceError)) console.error("Save meter reading:", error);
    return { error: (error instanceof MeterInputError || error instanceof InvoiceServiceError) ? error.message : "Không thể lưu chỉ số và đồng bộ hóa đơn. Vui lòng thử lại.", success: null };
  } finally {
    client.release();
  }
  revalidatePath("/dien-nuoc");
  revalidatePath("/phong");
  revalidatePath("/hoa-don");
  return { error: null, success: approving ? "Đã duyệt chỉ số và đồng bộ hóa đơn thành công." : "Lưu chỉ số điện nước thành công." };
}

export async function createMeterReading(_previous: MeterFormState, formData: FormData): Promise<MeterFormState> {
  try {
    return await saveMeterReading(formData, false);
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}

export async function updateMeterReading(_previous: MeterFormState, formData: FormData): Promise<MeterFormState> {
  try {
    return await saveMeterReading(formData, true);
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}


/** Xóa kỳ ghi chỉ số theo MeterController.Delete (chặn khi có chi tiết dịch vụ). */
export async function deleteMeterReading(
  _previous: MeterFormState,
  formData: FormData,
): Promise<MeterFormState> {
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Phiên đăng nhập đã hết hạn.", success: null };
    const { scope } = await requireScope();

    const maKy = text(formData, "maKy");
    if (!maKy) return { error: "Thiếu mã kỳ.", success: null };

    const meterGuard = await assertMeterInScope(maKy, scope);
    if (meterGuard) return { error: meterGuard, success: null };

    try {
      const { rows } = await getDbPool().query<{ used: number }>(
        `SELECT EXISTS(SELECT 1 FROM public.chi_tiet_dich_vu WHERE ma_ky = $1)::int AS used`,
        [maKy],
      );
      if ((rows[0]?.used ?? 0) === 1) {
        return {
          error: "Không thể xóa kỳ đã phát sinh chi tiết dịch vụ.",
          success: null,
        };
      }

      const { rowCount } = await getDbPool().query(
        "DELETE FROM public.chi_so_dien_nuoc WHERE ma_ky = $1",
        [maKy],
      );
      if (rowCount === 0)
        return { error: "Không tìm thấy kỳ ghi chỉ số.", success: null };
    } catch {
      return {
        error: "Không thể xóa kỳ ghi chỉ số. Hãy thử lại.",
        success: null,
      };
    }

    revalidatePath("/dien-nuoc");
    return { error: null, success: "Đã xóa kỳ ghi chỉ số." };
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}

/**
 * Tự động kết chuyển chỉ số điện nước sang chi tiết dịch vụ và Hóa đơn (Auto-Billing).
 */
async function syncMeterToInvoice(
  client: PoolClient,
  maKy: string,
): Promise<{
  maHoaDon: string;
  tienDien: number;
  tienNuoc: number;
  tongDienNuoc: number;
  tienDichVu: number;
}> {
  // 1. Lấy thông tin kỳ chỉ số và hợp đồng
  const { rows: meterRows } = await client.query(
    `SELECT cs.*, c.ma_phong, c.gia_thue_thoa_thuan, k.ho_ten_khach
     FROM public.chi_so_dien_nuoc cs
     JOIN public.hop_dong c ON c.ma_hop_dong = cs.ma_hop_dong
     LEFT JOIN public.khach_thue k ON k.ma_khach = c.ma_khach_dai_dien
     WHERE cs.ma_ky = $1
     LIMIT 1`,
    [maKy],
  );
  if (meterRows.length === 0) {
    throw new Error("Không tìm thấy kỳ ghi chỉ số.");
  }
  const m = meterRows[0];
  const dienTieuThu = Math.max(
    0,
    Number(m.chi_so_dien_moi || 0) - Number(m.chi_so_dien_cu || 0),
  );
  const nuocTieuThu = Math.max(
    0,
    Number(m.chi_so_nuoc_moi || 0) - Number(m.chi_so_nuoc_cu || 0),
  );

  // 2. Dùng đơn giá đã chốt của hợp đồng, không lấy lại giá mới từ danh mục.
  const { donGiaDien, donGiaNuoc } = await getContractUtilityRates(m.ma_hop_dong, client);
  if (donGiaDien === null || donGiaNuoc === null) {
    throw new Error("Chưa có đơn giá điện, nước của hợp đồng. Vui lòng kiểm tra mức giá đã thỏa thuận trước khi lập hóa đơn.");
  }
  const tienDien = Math.round(dienTieuThu * donGiaDien);
  const tienNuoc = Math.round(nuocTieuThu * donGiaNuoc);
  const tongDienNuoc = tienDien + tienNuoc;

  // 4. Tìm hoặc tạo hóa đơn
  const { rows: existingHd } = await client.query(
    `SELECT hd.ma_hoa_don,hd.ma_ky,hd.tien_phong,hd.tien_dich_vu_khac,hd.no_cu,hd.tong_tien,hd.trang_thai
     FROM public.hoa_don hd LEFT JOIN public.chi_so_dien_nuoc original ON original.ma_ky=hd.ma_ky
     WHERE hd.ma_hop_dong=$2 AND (hd.ma_ky=$1 OR
       (CASE WHEN original.thang_nam LIKE '__/____' THEN substring(original.thang_nam FROM 4)||'-'||substring(original.thang_nam FROM 1 FOR 2) ELSE original.thang_nam END)
       =(CASE WHEN $3::text LIKE '__/____' THEN substring($3::text FROM 4)||'-'||substring($3::text FROM 1 FOR 2) ELSE $3::text END))
     ORDER BY (hd.ma_ky=$1) DESC FOR UPDATE OF hd`,[maKy,m.ma_hop_dong,m.thang_nam]);

  if (existingHd.length>1) throw new InvoiceServiceError("Kỳ này có nhiều hóa đơn. Vui lòng đối chiếu trước khi thay đổi chỉ số.");
  const existing=existingHd[0];
  if(existing) {
    if(existing.ma_ky!==maKy) throw new InvoiceServiceError("Kỳ này đã có hóa đơn gắn với một bản ghi chỉ số khác. Vui lòng đối chiếu để tránh thu trùng.");
    const receipts=await client.query("SELECT 1 FROM public.phieu_thu WHERE ma_hoa_don=$1 LIMIT 1",[existing.ma_hoa_don]);
    if(existing.trang_thai!=="Chưa thanh toán" || receipts.rows.length) throw new InvoiceServiceError("Hóa đơn kỳ này đã có thanh toán hoặc phiếu thu. Không thể tự đổi số tiền; vui lòng đối chiếu với ban quản lý.");
  }
  let serviceLines: InvoiceServiceLine[]=[];
  // New invoices only: never backfill service charges into an already-issued invoice.
  const addServiceLines=!existing;
  if(addServiceLines) serviceLines=await getInvoiceServiceLines(client,m.ma_hop_dong,maKy,m.thang_nam);
  const serviceTotal=serviceLines.reduce((sum,line)=>sum+line.amount,0);
  const finalRent=Number(existing?.tien_phong ?? m.gia_thue_thoa_thuan ?? 0);
  const finalDebt=Number(existing?.no_cu ?? 0);
  const finalServices=addServiceLines?serviceTotal:Number(existing?.tien_dich_vu_khac ?? 0);

  // 3. Cập nhật chi_tiet_dich_vu cho ma_ky (Lưu ý: thanh_tien là GENERATED ALWAYS AS ...)
  await client.query(
    `DELETE FROM public.chi_tiet_dich_vu WHERE ma_ky = $1 AND ma_dich_vu IN ('DV_DIEN', 'DV_NUOC')`,
    [maKy],
  );
  await client.query(
    `INSERT INTO public.chi_tiet_dich_vu (ma_ky, ma_dich_vu, so_luong, don_gia)
     VALUES ($1, 'DV_DIEN', $2, $3), ($1, 'DV_NUOC', $4, $5)`,
    [maKy, dienTieuThu, donGiaDien, nuocTieuThu, donGiaNuoc],
  );

  let targetInvoiceId = existingHd[0]?.ma_hoa_don;

  if (targetInvoiceId) {
    const tienPhong = Number(existingHd[0].tien_phong ?? 0);
    const tienDvk = finalServices;
    const noCu = Number(existingHd[0].no_cu ?? 0);
    const newTotal = tienPhong + tongDienNuoc + tienDvk + noCu;

    await client.query(
      `UPDATE public.hoa_don
       SET ma_ky = $1, tien_dien_nuoc = $2, tong_tien = $3
       WHERE ma_hoa_don = $4`,
      [maKy, tongDienNuoc, newTotal, targetInvoiceId],
    );

    // Xóa dòng điện nước cũ nếu có trong chi_tiet_hoa_don
    await client.query(
      `DELETE FROM public.chi_tiet_hoa_don
       WHERE ma_hoa_don = $1 AND ten_khoan_thu NOT ILIKE 'Dịch vụ:%' AND (ten_khoan_thu ILIKE '%điện%' OR ten_khoan_thu ILIKE '%nước%')`,
      [targetInvoiceId],
    );

    // Thêm 2 dòng mới cho điện và nước (ma_cthd tối đa 10 ký tự)
    const cthd1 = "CT" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const cthd2 = "CT" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    await client.query(
      `INSERT INTO public.chi_tiet_hoa_don (ma_cthd, ma_hoa_don, ten_khoan_thu, so_luong, don_gia, thanh_tien)
       VALUES
         ($1, $2, $3, $4, $5, $6),
         ($7, $8, $9, $10, $11, $12)`,
      [
        cthd1,
        targetInvoiceId,
        `Tiền điện (${dienTieuThu} kWh)`,
        dienTieuThu,
        donGiaDien,
        tienDien,
        cthd2,
        targetInvoiceId,
        `Tiền nước (${nuocTieuThu} m³)`,
        nuocTieuThu,
        donGiaNuoc,
        tienNuoc,
      ],
    );
  } else {
    // Tạo hóa đơn mới
    targetInvoiceId = "HD" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const tienPhong = Number(m.gia_thue_thoa_thuan ?? 0);
    const tienDvk = finalServices;
    const noCu = 0;
    const tongTien = tienPhong + tongDienNuoc + tienDvk + noCu;

    const now = new Date();
    const ngayLap = now.toISOString().slice(0, 10);
    const dueDate = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
    const hanDongTien = dueDate.toISOString().slice(0, 10);

    await client.query(
      `INSERT INTO public.hoa_don
         (ma_hoa_don, ma_hop_dong, loai_giao_dich, tien_phong, tien_dien_nuoc,
          tien_dich_vu_khac, no_cu, tong_tien, ngay_lap, han_dong_tien, trang_thai, ma_ky)
       VALUES ($1, $2, 'Tiền phòng & Dịch vụ', $3, $4, $5, $6, $7, $8, $9, 'Chưa thanh toán', $10)`,
      [
        targetInvoiceId,
        m.ma_hop_dong,
        tienPhong,
        tongDienNuoc,
        tienDvk,
        noCu,
        tongTien,
        ngayLap,
        hanDongTien,
        maKy,
      ],
    );

    // Chèn chi tiết: Tiền thuê phòng, Tiền điện, Tiền nước
    const cthdP = "CT" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const cthdD = "CT" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const cthdN = "CT" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

    await client.query(
      `INSERT INTO public.chi_tiet_hoa_don (ma_cthd, ma_hoa_don, ten_khoan_thu, so_luong, don_gia, thanh_tien)
       VALUES
         ($1, $2, $3, 1, $4, $4),
         ($5, $2, $6, $7, $8, $9),
         ($10, $2, $11, $12, $13, $14)`,
      [
        cthdP,
        targetInvoiceId,
        `Tiền thuê phòng kỳ ${m.thang_nam}`,
        tienPhong,
        cthdD,
        `Tiền điện (${dienTieuThu} kWh)`,
        dienTieuThu,
        donGiaDien,
        tienDien,
        cthdN,
        `Tiền nước (${nuocTieuThu} m³)`,
        nuocTieuThu,
        donGiaNuoc,
        tienNuoc,
      ],
    );
  }

  if(addServiceLines) await appendInvoiceServiceDetails(client,targetInvoiceId,maKy,serviceLines);
  // Existing detail triggers categorize by words; write authoritative categories after all detail changes.
  await client.query(`UPDATE public.hoa_don SET tien_phong=$2,tien_dien_nuoc=$3,tien_dich_vu_khac=$4,no_cu=$5,tong_tien=$6 WHERE ma_hoa_don=$1`,
    [targetInvoiceId,finalRent,tongDienNuoc,finalServices,finalDebt,finalRent+tongDienNuoc+finalServices+finalDebt]);
  return { maHoaDon: targetInvoiceId, tienDien, tienNuoc, tongDienNuoc, tienDichVu: finalServices };
}

/** Review corrected readings and approve them atomically with room meters and billing. */
export async function approveMeterReading(_previous: MeterFormState, formData: FormData): Promise<MeterFormState> {
  try {
    if (!(formData instanceof FormData)) {
      return { error: "Vui lòng mở form Duyệt chỉ số để kiểm tra trước khi xác nhận.", success: null };
    }
    return await saveMeterReading(formData, true, true);
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}

/** Từ chối kỳ ghi chỉ số (1-click) */
export async function rejectMeterReading(
  maKy: string,
): Promise<MeterFormState> {
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Phiên đăng nhập đã hết hạn.", success: null };
    const { scope } = await requireScope();

    if (!maKy) return { error: "Thiếu mã kỳ.", success: null };
    const meterGuard = await assertMeterInScope(maKy, scope);
    if (meterGuard) return { error: meterGuard, success: null };

    try {
      const { rows: currentRows } = await getDbPool().query<{ trang_thai_duyet: string }>(
        "SELECT trang_thai_duyet FROM public.chi_so_dien_nuoc WHERE ma_ky = $1 LIMIT 1",
        [maKy],
      );
      if (currentRows.length === 0) return { error: "Không tìm thấy kỳ ghi chỉ số.", success: null };
      if (currentRows[0].trang_thai_duyet !== "Chờ duyệt") {
        return {
          error: "Chỉ số này đã được duyệt hoặc từ chối nên không thể thay đổi nữa. Vui lòng tải lại danh sách.",
          success: null,
        };
      }

      const { rowCount } = await getDbPool().query(
        `UPDATE public.chi_so_dien_nuoc
         SET trang_thai_duyet = 'Từ chối'
         WHERE ma_ky = $1 AND trang_thai_duyet='Chờ duyệt'`,
        [maKy],
      );
      if (rowCount === 0) return { error: "Không tìm thấy kỳ ghi chỉ số.", success: null };
    } catch (err) {
      console.error("Reject meter error:", err);
      return { error: "Không thể từ chối chỉ số.", success: null };
    }

    revalidatePath("/dien-nuoc");
    return { error: null, success: "Đã đánh dấu từ chối chỉ số." };
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}

/** Legacy bulk entry cannot bypass the review form. */
export async function batchApproveMeterReadings(_maKyList: string[]): Promise<MeterFormState> {
  void _maKyList;
  try {
    if (!await getCurrentAccount()) return { error: "Phiên đăng nhập đã hết hạn.", success: null };
    return { error: "Vui lòng mở từng kỳ để kiểm tra chỉ số rồi xác nhận duyệt.", success: null };
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}

/**
 * Chủ trọ/quản lý cập nhật trực tiếp chỉ số điện nước cho phòng
 * (Dùng khi thay đồng hồ, kiểm tra định kỳ hoặc hiệu chỉnh).
 */
export async function updateRoomMetersDirectly(
  _previous: MeterFormState,
  formData: FormData,
): Promise<MeterFormState> {
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Phiên đăng nhập đã hết hạn.", success: null };
    const { scope } = await requireScope();

    const maPhong = text(formData, "maPhong");
    if (!maPhong) return { error: "Thiếu mã phòng.", success: null };

    const roomGuard = await assertRoomInScope(maPhong, scope);
    if (roomGuard) return { error: roomGuard, success: null };

    const chiSoDien = number(formData, "chiSoDien");
    const chiSoNuoc = number(formData, "chiSoNuoc");

    if (chiSoDien === null || chiSoDien < 0) {
      return { error: "Chỉ số điện không được âm.", success: null };
    }
    if (chiSoNuoc === null || chiSoNuoc < 0) {
      return { error: "Chỉ số nước không được âm.", success: null };
    }

    try {
      const { rowCount } = await getDbPool().query(
        `UPDATE public.phong
         SET
           chi_so_dien = $1,
           chi_so_nuoc = $2,
           ngay_cap_nhat_chi_so = NOW()
         WHERE ma_phong = $3`,
        [chiSoDien, chiSoNuoc, maPhong],
      );

      if (rowCount === 0) {
        return { error: "Không tìm thấy phòng.", success: null };
      }
    } catch (err) {
      console.error("Direct room meter update error:", err);
      return { error: "Không thể cập nhật chỉ số phòng.", success: null };
    }

    revalidatePath("/phong");
    revalidatePath(`/phong/${encodeURIComponent(maPhong)}`);
    revalidatePath("/dien-nuoc");
    return {
      error: null,
      success: `Đã cập nhật chỉ số phòng ${maPhong}: Điện ${chiSoDien} kWh, Nước ${chiSoNuoc} m³.`,
    };
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}

/** Gửi thông báo nhắc khách thuê nộp ảnh chỉ số qua App mobile */
export async function remindTenantToSubmitMeter(
  maHopDong: string,
  maPhong: string,
  thangNam: string,
): Promise<{ success: boolean; message: string }> {
  try {
    const account = await getCurrentAccount();
    if (!account) return { success: false, message: "Phiên đăng nhập đã hết hạn." };
    const { scope } = await requireScope();

    const contractGuard = await assertContractInScope(maHopDong, scope);
    if (contractGuard) return { success: false, message: contractGuard };

    const { rows } = await getDbPool().query<{ ma_tai_khoan: string | null; ma_phong: string; toa_nha: string | null }>(
      `SELECT k.ma_tai_khoan, p.ma_phong, p.toa_nha FROM public.hop_dong hd
       JOIN public.phong p ON p.ma_phong=hd.ma_phong JOIN public.khach_thue k ON k.ma_khach=hd.ma_khach_dai_dien
       WHERE hd.ma_hop_dong=$1 AND hd.ma_phong=$2`, [maHopDong, maPhong],
    );
    if (!rows[0]?.ma_tai_khoan) return { success: false, message: "Không tìm thấy cư dân có tài khoản App trong phòng này." };
    try {
      await createNotification({ maTaiKhoan: rows[0].ma_tai_khoan, maPhong, toaNha: rows[0].toa_nha,
        tieuDe: "Nhắc gửi chỉ số điện nước", noiDung: `Vui lòng gửi ảnh công tơ phòng ${maPhong} cho kỳ ${thangNam}.`,
        loaiThongBao: "HoaDon", duLieuDinhKem: { ma_hop_dong: maHopDong, thang_nam: thangNam } });
    } catch (error) {
      console.error("Meter reminder:", error);
      return { success: false, message: "Không gửi được thông báo. Vui lòng thử lại." };
    }
    return {
      success: true,
      message: `Đã gửi thông báo nhắc phòng ${maPhong} chụp ảnh công tơ kỳ ${thangNam} qua ứng dụng di động!`,
    };
  } catch (error) {
    return actionError(error, { success: false, message: ACTION_UNAVAILABLE });
  }
}
