"use server";

import { actionError, ACTION_UNAVAILABLE } from "@/lib/action-errors";

import { revalidatePath } from "next/cache";
import { getDbPool } from "@/lib/db";
import { assertContractInScope, assertInvoiceInScope, assertIssueInScope } from "@/lib/guards";
import { getCurrentAccount, requireScope } from "@/lib/session";
import { createNotification } from "@/lib/notifications";
import { ScopeQuery } from "@/lib/scope";
import { getInvoiceDetail } from "@/lib/queries";

export type InvoiceFormState = { error: string | null; success: string | null };

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function money(formData: FormData, key: string) {
  const raw = text(formData, key);
  if (!raw) return 0;
  const parsed = Number(raw.replace(/,/g, "."));
  return Number.isFinite(parsed) ? parsed : 0;
}


/** Tạo hóa đơn phát sinh / thu đột xuất ngoài chu kỳ. */
export async function createInvoice(
  _previous: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Phiên đăng nhập đã hết hạn.", success: null };
    const { scope } = await requireScope();

    const maHopDong = text(formData, "maHopDong");
    const maSuCo = text(formData, "maSuCo");
    const loaiPhatSinh = text(formData, "loaiPhatSinh") || "Khac";
    const tenKhoanThu = text(formData, "tenKhoanThu");
    const soTien = money(formData, "soTien");
    const ngayLap = text(formData, "ngayLap") || new Date().toISOString().slice(0, 10);
    const hanDongTien = text(formData, "hanDongTien") || new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

    if (!maHopDong) return { error: "Vui lòng chọn hợp đồng / phòng.", success: null };
    if (!tenKhoanThu) return { error: "Vui lòng nhập tên khoản thu / lý do phát sinh.", success: null };
    if (soTien <= 0) return { error: "Số tiền phát sinh phải lớn hơn 0 đ.", success: null };
    if (maSuCo && (!Number.isSafeInteger(soTien) || soTien > 9999999999)) {
      return { error: "Vui lòng nhập số tiền nguyên hợp lệ bằng đồng Việt Nam.", success: null };
    }
    if (hanDongTien < ngayLap) {
      return { error: "Hạn đóng tiền không được trước ngày lập hóa đơn.", success: null };
    }
    if (maSuCo && [ngayLap, hanDongTien].some((date) => !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
      return { error: "Vui lòng chọn ngày lập và hạn đóng tiền hợp lệ.", success: null };
    }

    const contractGuard = await assertContractInScope(maHopDong, scope);
    if (contractGuard) return { error: contractGuard, success: null };
    if (maSuCo) {
      const issueGuard = await assertIssueInScope(maSuCo, scope);
      if (issueGuard) return { error: issueGuard, success: null };
    }

    const client = await getDbPool().connect();
    try {
      await client.query("BEGIN");

      // Khóa phiếu trước khi kiểm tra trùng để hai lần bấm không tạo hai hóa đơn.
      const issuePrefix = maSuCo ? `[Sự cố ${maSuCo}] ` : "";
      if (maSuCo) {
        const { rows: issues } = await client.query<{
          ma_phong: string; ma_khach_bao: string | null; trang_thai: string; toa_nha: string | null;
        }>(
          `SELECT sc.ma_phong, sc.ma_khach_bao, sc.trang_thai, p.toa_nha
           FROM public.su_co_bao_tri sc JOIN public.phong p ON p.ma_phong=sc.ma_phong
           WHERE sc.ma_su_co=$1 FOR UPDATE OF sc`, [maSuCo],
        );
        const issue = issues[0];
        if (!issue || (!scope.allBuildings && issue.toa_nha !== scope.building)) {
          await client.query("ROLLBACK");
          return { error: "Không tìm thấy sự cố trong phạm vi quản lý của bạn.", success: null };
        }
        if (!["Đã hoàn thành", "Đã xử lý"].includes(issue.trang_thai)) {
          await client.query("ROLLBACK");
          return { error: "Chỉ lập hóa đơn sau khi sự cố đã hoàn thành.", success: null };
        }
        const { rows: matches } = await client.query(
          `SELECT 1 FROM public.hop_dong hd
           WHERE hd.ma_hop_dong=$1 AND hd.ma_phong=$2 AND hd.trang_thai IN ('Còn hạn','Đang thuê')
             AND ($3::text IS NULL OR hd.ma_khach_dai_dien=$3 OR EXISTS (
               SELECT 1 FROM public.chi_tiet_hop_dong_khach_thue ct
               WHERE ct.ma_hop_dong=hd.ma_hop_dong AND ct.ma_khach=$3)) FOR UPDATE OF hd`,
          [maHopDong, issue.ma_phong, issue.ma_khach_bao],
        );
        if (!matches.length) {
          await client.query("ROLLBACK");
          return { error: "Vui lòng chọn hợp đồng còn hạn của phòng và khách đã báo sự cố.", success: null };
        }
        const { rows: existing } = await client.query(
          `SELECT 1 FROM public.chi_tiet_hoa_don ct JOIN public.hoa_don hd ON hd.ma_hoa_don=ct.ma_hoa_don
           WHERE left(ct.ten_khoan_thu,length($1))=$1 AND hd.trang_thai IS DISTINCT FROM 'Đã hủy' LIMIT 1`,
          [issuePrefix],
        );
        if (existing.length) {
          await client.query("ROLLBACK");
          return { error: "Sự cố này đã có hóa đơn. Vui lòng kiểm tra danh sách hóa đơn.", success: null };
        }
      }

      const { rows: contractRows } = await client.query<{
        ma_phong: string;
        toa_nha: string | null;
        rep_tai_khoan: string | null;
      }>(
        `SELECT hd.ma_phong, p.toa_nha, k.ma_tai_khoan AS rep_tai_khoan
         FROM public.hop_dong hd
         LEFT JOIN public.phong p ON p.ma_phong = hd.ma_phong
         LEFT JOIN public.khach_thue k ON k.ma_khach = hd.ma_khach_dai_dien
         WHERE hd.ma_hop_dong = $1 LIMIT 1`,
        [maHopDong],
      );
      if (contractRows.length === 0) {
        await client.query("ROLLBACK");
        return { error: "Hợp đồng không tồn tại.", success: null };
      }
      const contract = contractRows[0];

      const maHoaDon = "HDPS" + crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
      const tienPhong = !maSuCo && loaiPhatSinh === "TienPhongLe" ? soTien : 0;
      const tienDichVuKhac = maSuCo || loaiPhatSinh !== "TienPhongLe" ? soTien : 0;

      await client.query(
        `INSERT INTO public.hoa_don
           (ma_hoa_don, ma_hop_dong, loai_giao_dich, tien_phong, tien_dien_nuoc,
            tien_dich_vu_khac, no_cu, tong_tien, ngay_lap, han_dong_tien, trang_thai)
         VALUES ($1, $2, 'Phát sinh', $3, 0, $4, 0, $5, $6, $7, 'Chưa thanh toán')`,
        [
          maHoaDon,
          maHopDong,
          tienPhong,
          tienDichVuKhac,
          soTien,
          ngayLap,
          hanDongTien,
        ],
      );

      const maCthd = "CT" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
      await client.query(
        `INSERT INTO public.chi_tiet_hoa_don
           (ma_cthd, ma_hoa_don, ten_khoan_thu, so_luong, don_gia, thanh_tien)
         VALUES ($1, $2, $3, 1, $4, $4)`,
        [maCthd, maHoaDon, issuePrefix + tenKhoanThu, soTien],
      );

      if (maSuCo) {
        await client.query("UPDATE public.su_co_bao_tri SET chi_phi_sua_chua=$2 WHERE ma_su_co=$1", [maSuCo, soTien]);
      }

      // Gửi thông báo đến bảng thong_bao cho chủ phòng
      if (contract.rep_tai_khoan) {
        await createNotification(
          {
            maTaiKhoan: contract.rep_tai_khoan,
            maPhong: contract.ma_phong,
            toaNha: contract.toa_nha,
            tieuDe: "Hóa đơn phát sinh mới",
            noiDung: `Ban quản lý đã lập hóa đơn phát sinh: ${tenKhoanThu} (${Number(soTien).toLocaleString("vi-VN")} đ). Hạn đóng: ${hanDongTien}.`,
            loaiThongBao: "HoaDon",
            duLieuDinhKem: {
              ma_hoa_don: maHoaDon,
              so_tien: soTien,
              ten_khoan_thu: tenKhoanThu,
            },
          },
          client,
        );
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      console.error("Create incidental invoice error:", err);
      return {
        error: "Không thể lưu hóa đơn phát sinh. Hãy kiểm tra dữ liệu và thử lại.",
        success: null,
      };
    } finally {
      client.release();
    }

    revalidatePath("/hoa-don");
    if (maSuCo) revalidatePath("/su-co");
    return { error: null, success: "Tạo hóa đơn phát sinh thành công." };
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}


/** Xóa hóa đơn (chỉ cho phép khi chưa có phiếu thu). */
export async function deleteInvoice(
  _previous: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Phiên đăng nhập đã hết hạn.", success: null };
    const { scope } = await requireScope();

    const maHoaDon = text(formData, "maHoaDon");
    if (!maHoaDon) return { error: "Thiếu mã hóa đơn.", success: null };

    const invoiceGuard = await assertInvoiceInScope(maHoaDon, scope);
    if (invoiceGuard) return { error: invoiceGuard, success: null };

    const client = await getDbPool().connect();
    try {
      await client.query("BEGIN");

      await client.query("SELECT ma_hoa_don FROM public.hoa_don WHERE ma_hoa_don = $1 FOR UPDATE", [maHoaDon]);
      const { rows } = await client.query<{ has_receipt: number }>(
        `SELECT COUNT(*)::int AS has_receipt FROM public.phieu_thu WHERE ma_hoa_don = $1`,
        [maHoaDon],
      );
      if ((rows[0]?.has_receipt ?? 0) > 0) {
        await client.query("ROLLBACK");
        return {
          error: "Không thể xóa hóa đơn đã có phiếu thu thanh toán.",
          success: null,
        };
      }

      // Xóa chi tiết hóa đơn trước (nếu có)
      await client.query("DELETE FROM public.chi_tiet_hoa_don WHERE ma_hoa_don = $1", [maHoaDon]);

      const { rowCount } = await client.query(
        "DELETE FROM public.hoa_don WHERE ma_hoa_don = $1",
        [maHoaDon],
      );
      if (rowCount === 0) {
        await client.query("ROLLBACK");
        return { error: "Không tìm thấy hóa đơn.", success: null };
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      console.error("Delete invoice error:", err);
      return { error: "Không thể xóa hóa đơn. Hãy thử lại.", success: null };
    } finally {
      client.release();
    }

    revalidatePath("/hoa-don");
    return { error: null, success: "Đã xóa hóa đơn." };
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, success: null });
  }
}

/** Lấy chi tiết hóa đơn theo mã (có kiểm tra phạm vi quyền). */
export async function getInvoiceDetailAction(maHoaDon: string) {
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Phiên đăng nhập đã hết hạn.", data: null };
    const { scope } = await requireScope();

    const invoiceGuard = await assertInvoiceInScope(maHoaDon, scope);
    if (invoiceGuard) return { error: invoiceGuard, data: null };

    const scopeQuery = new ScopeQuery(scope);
    const data = await getInvoiceDetail(maHoaDon, scopeQuery);
    if (!data) return { error: "Không tìm thấy hóa đơn.", data: null };

    return { error: null, data };
  } catch (error) {
    return actionError(error, { error: ACTION_UNAVAILABLE, data: null });
  }
}
