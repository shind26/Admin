import { actionError } from "@/lib/action-errors";
import { NextResponse } from "next/server";
import { getCurrentAccount, getAccessScope } from "@/lib/session";
import { getDbPool } from "@/lib/db";

export type NotificationItem = {
  id: string;
  type: "issue" | "transfer" | "liquidation" | "meter" | "extension";
  title: string;
  description: string;
  time: string | null;
  link: string;
};

export async function GET() {
  try {
    const account = await getCurrentAccount();
    if (!account) {
      return NextResponse.json({ error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." }, { status: 401 });
    }

    try {
      const scope = getAccessScope(account);
      if (!scope.allBuildings && !scope.building) {
        return NextResponse.json({ error: "Bạn chưa được phân công tòa nhà. Vui lòng liên hệ quản trị viên.", total: 0, items: [] }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
      }
      const pool = getDbPool();

      const [
        issuesResult,
        transfersResult,
        liquidationsResult,
        meterResult,
        extensionRequestsResult,
      ] = await Promise.all([
        // Sự cố báo hỏng chưa hoàn thành
        pool.query<{
          ma_su_co: string;
          ma_phong: string | null;
          noi_dung: string | null;
          danh_muc: string | null;
          muc_do_uu_tien: string | null;
          ngay_bao_cao: string | null;
        }>(
          `SELECT sc.ma_su_co, sc.ma_phong, sc.noi_dung, sc.danh_muc, sc.muc_do_uu_tien,
                  sc.ngay_bao_cao::text AS ngay_bao_cao
           FROM public.su_co_bao_tri sc
           WHERE sc.trang_thai IN ('Chờ xử lý', 'Đang xử lý')
             AND ($1::boolean OR EXISTS (SELECT 1 FROM public.phong p_scope WHERE p_scope.ma_phong = sc.ma_phong AND p_scope.toa_nha = $2))
           ORDER BY sc.ngay_bao_cao DESC NULLS LAST`,
          [scope.allBuildings, scope.building]
        ),

        // Yêu cầu đổi / chuyển phòng từ Mobile App
        pool.query<{
          ma_yeu_cau: string;
          ma_hop_dong_ht: string;
          ma_phong_cu: string;
          ten_phong_cu: string | null;
          ma_phong_moi: string;
          ten_phong_moi: string | null;
          ho_ten_khach: string | null;
          thoi_gian_hen: string | null;
          ngay_tao: string | null;
          ly_do_chuyen: string | null;
        }>(
          `SELECT
             y.ma_yeu_cau,
             y.ma_hop_dong_ht,
             y.ma_phong_cu,
             COALESCE(p_cu.ten_hien_thi, p_cu.ma_phong) AS ten_phong_cu,
             y.ma_phong_moi,
             COALESCE(p_moi.ten_hien_thi, p_moi.ma_phong) AS ten_phong_moi,
             k.ho_ten_khach,
             y.thoi_gian_hen::text AS thoi_gian_hen,
             y.ngay_tao::text AS ngay_tao,
             y.ly_do_chuyen
           FROM public.yeu_cau_chuyen_phong y
           JOIN public.hop_dong hd ON hd.ma_hop_dong = y.ma_hop_dong_ht
           JOIN public.phong p_cu ON p_cu.ma_phong = y.ma_phong_cu
           LEFT JOIN public.phong p_moi ON p_moi.ma_phong = y.ma_phong_moi
           LEFT JOIN public.khach_thue k ON k.ma_khach = hd.ma_khach_dai_dien
           WHERE y.trang_thai_tien_do::text IN ('Chờ duyệt', 'Đang xử lý', 'Chờ khách xác nhận', 'Đã kiểm tra', 'Khách đã xác nhận', 'Chờ chủ duyệt')
             AND hd.trang_thai IN ('Còn hạn', 'Đang thuê')
             AND ($1::boolean OR EXISTS (SELECT 1 FROM public.phong p_scope WHERE p_scope.ma_phong = y.ma_phong_cu AND p_scope.toa_nha = $2))
           ORDER BY y.ngay_tao DESC`,
          [scope.allBuildings, scope.building]
        ),

        // Yêu cầu trả phòng / thanh lý hợp đồng từ Mobile App
        pool.query<{
          ma_thanh_ly: string;
          ma_hop_dong: string;
          ma_phong: string;
          ten_phong: string | null;
          ho_ten_khach: string | null;
          ngay_tra_phong: string | null;
          ngay_gui: string | null;
          ghi_chu: string | null;
        }>(
          `SELECT
             tl.ma_thanh_ly,
             tl.ma_hop_dong,
             hd.ma_phong,
             COALESCE(p.ten_hien_thi, p.ma_phong) AS ten_phong,
             k.ho_ten_khach,
             tl.ngay_tra_phong::text AS ngay_tra_phong,
             COALESCE(to_jsonb(tl)->>'ngay_tao', to_jsonb(tl)->>'ngay_lap') AS ngay_gui,
             tl.ghi_chu
           FROM public.bien_ban_thanh_ly tl
           JOIN public.hop_dong hd ON hd.ma_hop_dong = tl.ma_hop_dong
           JOIN public.phong p ON p.ma_phong = hd.ma_phong
           LEFT JOIN public.khach_thue k ON k.ma_khach = hd.ma_khach_dai_dien
           WHERE hd.trang_thai IN ('Còn hạn', 'Đang thuê')
             AND (tl.trang_thai IN ('CHO_DUYET', 'ChoDuyet', 'Chờ duyệt', 'CHO DUYET') OR (tl.trang_thai IS NULL AND tl.ghi_chu LIKE '%[Trạng thái: CHO_DUYET]%'))
             AND ($1::boolean OR EXISTS (SELECT 1 FROM public.phong p_scope WHERE p_scope.ma_phong = hd.ma_phong AND p_scope.toa_nha = $2))
           ORDER BY tl.ngay_tra_phong ASC`,
          [scope.allBuildings, scope.building]
        ),

        // Số điện nước khách gửi lên chờ duyệt
        pool.query<{
          ma_ky: string;
          thang_nam: string;
          ma_hop_dong: string;
          ma_phong: string;
          ten_phong: string | null;
          ho_ten_khach: string | null;
          ngay_ghi_nhan: string | null;
          chi_so_dien_moi: string | null;
          chi_so_nuoc_moi: string | null;
        }>(
          `SELECT
             cs.ma_ky,
             cs.thang_nam,
             cs.ma_hop_dong,
             hd.ma_phong,
             COALESCE(p.ten_hien_thi, p.ma_phong) AS ten_phong,
             k.ho_ten_khach,
             cs.ngay_ghi_nhan::text AS ngay_ghi_nhan,
             cs.chi_so_dien_moi::text AS chi_so_dien_moi,
             cs.chi_so_nuoc_moi::text AS chi_so_nuoc_moi
           FROM public.chi_so_dien_nuoc cs
           JOIN public.hop_dong hd ON hd.ma_hop_dong = cs.ma_hop_dong
           JOIN public.phong p ON p.ma_phong = hd.ma_phong
           LEFT JOIN public.khach_thue k ON k.ma_khach = hd.ma_khach_dai_dien
           WHERE cs.trang_thai_duyet = 'Chờ duyệt'
             AND ($1::boolean OR EXISTS (SELECT 1 FROM public.phong p_scope WHERE p_scope.ma_phong = hd.ma_phong AND p_scope.toa_nha = $2))
           ORDER BY cs.ngay_ghi_nhan DESC NULLS LAST`,
          [scope.allBuildings, scope.building]
        ),

        // Yêu cầu phụ lục gia hạn hợp đồng chờ duyệt
        pool.query<{
          ma_phu_luc: string;
          ma_hop_dong: string;
          ma_phong: string;
          ten_phong: string | null;
          ho_ten_khach: string | null;
          ngay_gia_han_den: string | null;
          ngay_lap: string | null;
          noi_dung_dieu_chinh: string | null;
        }>(
          `SELECT
             pl.ma_phu_luc,
             pl.ma_hop_dong,
             hd.ma_phong,
             COALESCE(p.ten_hien_thi, p.ma_phong) AS ten_phong,
             k.ho_ten_khach,
             pl.ngay_gia_han_den::text AS ngay_gia_han_den,
             pl.ngay_lap::text AS ngay_lap,
             pl.noi_dung_dieu_chinh
           FROM public.phu_luc_hop_dong pl
           JOIN public.hop_dong hd ON hd.ma_hop_dong = pl.ma_hop_dong
           JOIN public.phong p ON p.ma_phong = hd.ma_phong
           LEFT JOIN public.khach_thue k ON k.ma_khach = hd.ma_khach_dai_dien
           WHERE pl.trang_thai::text IN ('Chờ duyệt', 'ChoDuyet', 'CHO_DUYET')
             AND pl.ma_phong_moi IS NULL
             AND hd.trang_thai IN ('Còn hạn', 'Đang thuê')
             AND ($1::boolean OR EXISTS (SELECT 1 FROM public.phong p_scope WHERE p_scope.ma_phong = hd.ma_phong AND p_scope.toa_nha = $2))
           ORDER BY pl.ngay_lap DESC NULLS LAST`,
          [scope.allBuildings, scope.building]
        ),

      ]);

      const items: NotificationItem[] = [];

      // Sự cố báo hỏng
      for (const sc of issuesResult.rows) {
        let descText = "Cần kiểm tra xử lý";
        if (sc.noi_dung) {
          try {
            const parsed = JSON.parse(sc.noi_dung);
            if (typeof parsed?.mo_ta === "string") descText = parsed.mo_ta;
          } catch {
            descText = sc.noi_dung;
          }
        }
        items.push({
          id: `issue-${sc.ma_su_co}`,
          type: "issue",
          title: `Phòng ${sc.ma_phong || "—"}: Báo hỏng ${sc.danh_muc ? sc.danh_muc.toLowerCase() : "thiết bị"}`,
          description: descText.slice(0, 240),
          time: sc.ngay_bao_cao,
          link: `/su-co?keyword=${encodeURIComponent(sc.ma_phong ?? "")}#issue-${encodeURIComponent(sc.ma_su_co)}`,
        });
      }

      // Yêu cầu đổi / chuyển phòng
      for (const cp of transfersResult.rows) {
        items.push({
          id: `transfer-${cp.ma_yeu_cau}`,
          type: "transfer",
          title: `Phòng ${cp.ten_phong_cu || cp.ma_phong_cu}: Yêu cầu đổi phòng`,
          description: `${cp.ho_ten_khach || "Cư dân"} đề xuất chuyển sang ${cp.ten_phong_moi || cp.ma_phong_moi}`,
          time: cp.ngay_tao,
          link: `/hop-dong#transfer-${encodeURIComponent(cp.ma_yeu_cau)}`,
        });
      }

      // Yêu cầu trả phòng / thanh lý
      for (const tl of liquidationsResult.rows) {
        const dateStr = tl.ngay_tra_phong ? new Date(tl.ngay_tra_phong).toLocaleDateString("vi-VN") : "—";
        items.push({
          id: `liq-${tl.ma_thanh_ly}`,
          type: "liquidation",
          title: `Phòng ${tl.ten_phong || tl.ma_phong}: Yêu cầu trả phòng`,
          description: `${tl.ho_ten_khach || "Cư dân"} báo dọn đi ngày ${dateStr}`,
          time: tl.ngay_gui,
          link: `/hop-dong#liquidation-${encodeURIComponent(tl.ma_thanh_ly)}`,
        });
      }

      // Số điện nước khách gửi lên chờ duyệt
      for (const cs of meterResult.rows) {
        items.push({
          id: `meter-${cs.ma_ky}`,
          type: "meter",
          title: `Phòng ${cs.ten_phong || cs.ma_phong}: Chốt số điện nước kỳ ${cs.thang_nam}`,
          description: `${cs.ho_ten_khach ? `${cs.ho_ten_khach} đã gửi: ` : ""}Điện: ${cs.chi_so_dien_moi || "—"}, Nước: ${cs.chi_so_nuoc_moi || "—"}`,
          time: cs.ngay_ghi_nhan,
          link: `/dien-nuoc?keyword=${encodeURIComponent(cs.ma_phong)}#meter-${encodeURIComponent(cs.ma_ky)}`,
        });
      }

      // Yêu cầu phụ lục gia hạn hợp đồng chờ duyệt
      for (const pl of extensionRequestsResult.rows) {
        const dateStr = pl.ngay_gia_han_den ? new Date(pl.ngay_gia_han_den).toLocaleDateString("vi-VN") : "kỳ mới";
        items.push({
          id: `pl-${pl.ma_phu_luc}`,
          type: "extension",
          title: `Phòng ${pl.ten_phong || pl.ma_phong}: Yêu cầu gia hạn hợp đồng`,
          description: `${pl.ho_ten_khach || "Cư dân"} xin gia hạn đến ${dateStr}`,
          time: pl.ngay_lap,
          link: `/hop-dong#extension-${encodeURIComponent(pl.ma_phu_luc)}`,
        });
      }

      // Sắp xếp thông báo mới nhất lên đầu
      const timestamp = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;
      items.sort((a, b) => timestamp(b.time) - timestamp(a.time) || a.id.localeCompare(b.id));

      return NextResponse.json({
        total: items.length,
        items,
      }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      console.error("Lỗi lấy thông báo hệ thống:", error);
      return NextResponse.json({ error: "Chưa thể tải thông báo. Vui lòng thử lại sau.", total: 0, items: [] }, { status: 500 });
    }
  } catch (error) {
    return actionError(error, NextResponse.json({ error: "Chưa thể tải thông báo. Vui lòng thử lại.", total: 0, items: [] }, { status: 503 }));
  }
}
