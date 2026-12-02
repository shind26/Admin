import Link from "next/link";
import { Suspense } from "react";

import { AdminShell } from "@/components/admin-shell";
import { AdminPageSkeleton } from "@/components/admin-skeleton";
import { getContractDetail, getTenantOptions } from "@/lib/queries";
import { ScopeQuery } from "@/lib/scope";
import { requireScope } from "@/lib/session";
import { contractRatesEnabled, getContractUtilityRates, type UtilityRates } from "@/lib/contract-rates";
import { ContractPrintBar } from "./print-bar";
import {
  AddOccupantForm,
  RemoveOccupantButton,
  ProvisionOccupantButton,
} from "../contract-forms";


import { PendingExtensionsQueue } from "../pending-extensions";
import type { PendingContractExtension } from "@/lib/queries";
import styles from "./contract-detail.module.css";

type Params = Promise<{ maHopDong: string }>;

/** Đồng bộ thông tin Bên A với ManHinhChiTietHopDong.dart của app khách. */
const BEN_A = {
  coSo: "HỆ THỐNG NHÀ TRỌ KIÊU GIANG",
  ten: "TRỊNH MỸ DUYÊN",
  cccd: "079198004663",
  noiCap: "Cục CS QLHC về TTXH",
  diaChiCoSo:
    "Kiêu Giang House, P. Hiệp Bình Chánh, TP. Thủ Đức, TP.HCM",
  dienThoai: "0328 004 663",
};

function money(value: string | null | undefined) {
  if (value === null || value === undefined) return "—";
  return `${Number(value).toLocaleString("vi-VN")} đ`;
}

function date(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("vi-VN");
}

function formatRoomName(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "—";
  const str = String(value).trim().replace(/\s*•\s*/g, "  ");
  return str.toLowerCase().startsWith("phòng") ? str : `Phòng ${str}`;
}

function text(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function isRep(vaiTro: string | null) {
  return (
    vaiTro === "Đại diện hợp đồng" ||
    vaiTro === "DaiDien" ||
    vaiTro === "Khách đại diện"
  );
}

function isLiving(status: string | null) {
  return status === "Đang ở" || status === "DangO";
}

function daysLeft(ngayKt: string | null) {
  if (!ngayKt) return null;
  return Math.round(
    (new Date(ngayKt).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) /
      86_400_000,
  );
}

function ContractDetailContent({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <ContractBody params={params} />
    </Suspense>
  );
}

async function ContractBody({ params }: { params: Params }) {
  const { scope } = await requireScope();
  const scopeQuery = new ScopeQuery(scope);
  const { maHopDong } = await params;
  const [bundle, tenantOptions] = await Promise.all([
    getContractDetail(decodeURIComponent(maHopDong), scopeQuery),
    getTenantOptions(scopeQuery),
  ]);

  if (!bundle) {
    return (
      <AdminShell active="contract">
        <div className={styles.backRow}>
          <Link href="/hop-dong" className={styles.backLink}>
            Quay lại danh sách hợp đồng
          </Link>
        </div>
        <section className={styles.section}>
          <p className={styles.muted}>
            Không tìm thấy hợp đồng này, hoặc hợp đồng thuộc cơ sở bạn không có
            quyền truy cập.
          </p>
        </section>
      </AdminShell>
    );
  }

  const { hopDong, nguoiO, phuLuc, hoaDon, bienBanThanhLy } = bundle;
  const utilityRates = contractRatesEnabled() ? await getContractUtilityRates(hopDong.ma_hop_dong) : null;

  const pendingExtension = phuLuc.find(
    (pl) =>
      (pl.trang_thai === "Chờ duyệt" || pl.trang_thai === "ChoDuyet" || pl.trang_thai === "CHO_DUYET") &&
      !pl.ma_phong_moi,
  );
  const pendingExtensionItem: PendingContractExtension | null = pendingExtension
    ? {
        ma_phu_luc: pendingExtension.ma_phu_luc,
        ma_hop_dong: hopDong.ma_hop_dong,
        ngay_lap: pendingExtension.ngay_lap || "",
        ngay_gia_han_den: pendingExtension.ngay_gia_han_den || "",
        gia_thue_moi: Number(pendingExtension.gia_thue_moi) || 0,
        noi_dung_dieu_chinh: pendingExtension.noi_dung_dieu_chinh,
        trang_thai: pendingExtension.trang_thai || "Chờ duyệt",
        ma_phong: hopDong.ma_phong || "",
        ten_phong: hopDong.phong_ten || hopDong.ma_phong,
        toa_nha: hopDong.phong_toa,
        ten_khach: hopDong.khach_ho_ten,
        so_dt: hopDong.khach_so_dt,
        cccd: hopDong.khach_cccd,
        ma_tai_khoan: null,
        ngay_kt_hien_tai: hopDong.ngay_kt,
        gia_thue_hien_tai: Number(hopDong.gia_thue_thoa_thuan) || 0,
      }
    : null;
  const remaining = daysLeft(hopDong.ngay_kt);
  const trangThaiHienThi =
    remaining !== null &&
    remaining <= 30 &&
    hopDong.trang_thai !== "Đã thanh lý"
      ? remaining <= 0
        ? "Đã hết hạn"
        : `Sắp hết hạn (còn ${remaining} ngày)`
      : text(hopDong.trang_thai);

  return (
    <AdminShell active="contract">
      <div className={styles.screenOnlyContent}>
        <div className={styles.backRow}>
          <Link href="/hop-dong" className={styles.backLink}>
            Quay lại danh sách hợp đồng
          </Link>
        </div>

      {/* ── Tiêu đề & Nút thanh lý / Đổi phòng ── */}
      <div className={styles.headCard}>
        <div>
          <h1 className={styles.code}>{hopDong.ma_hop_dong}</h1>
          <div className={styles.sub}>
            <span>{formatRoomName(hopDong.phong_ten)} ({text(hopDong.ma_phong)})</span>
            <span>{text(hopDong.phong_toa)}</span>
            {hopDong.phong_tang !== null && <span>Tầng {hopDong.phong_tang}</span>}
            <span>{text(hopDong.khach_ho_ten)}</span>
          </div>
        </div>
        <div style={{ textAlign: "right", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span
              className={styles.statusPill}
            >
              {trangThaiHienThi}
            </span>
          </div>
          <div className={styles.days}>
            {date(hopDong.ngay_bd)} → {date(hopDong.ngay_kt)}
          </div>
        </div>
      </div>

      {/* ── Banner: Yêu cầu gia hạn hợp đồng đang chờ duyệt từ Mobile ── */}
      {pendingExtensionItem && (
        <PendingExtensionsQueue requests={[pendingExtensionItem]} plain />
      )}

      {bienBanThanhLy && (bienBanThanhLy.trang_thai === "DA_DUYET" || hopDong.trang_thai === "Đã thanh lý") && (
        <div
          style={{
            background: "var(--bg-surface)",
            border: "1px solid var(--primary-subtle)",
            borderRadius: 14,
            padding: "16px 20px",
            marginBottom: 16,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                color: "var(--primary)",
                fontWeight: 800,
                fontSize: 14,
              }}
            >
              BIÊN BẢN THANH LÝ HỢP ĐỒNG ({bienBanThanhLy.ma_thanh_ly})
              <span
                style={{
                  background: "var(--bg-surface)",
                  color: "var(--status-success-text)",
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: 999,
                  border: "1px solid var(--status-success-border)",
                }}
              >
                ĐÃ HOÀN TẤT
              </span>
            </div>
            <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 700 }}>
              Ngày trả phòng: {date(bienBanThanhLy.ngay_tra_phong)}
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 12,
            }}
          >
            <div
              style={{
                background: "var(--bg-surface)",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--primary-subtle)",
              }}
            >
              <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Số điện chốt cuối</div>
              <strong style={{ fontSize: 16, color: "var(--text-main)" }}>
                {Number(bienBanThanhLy.chi_so_dien_cuoi).toLocaleString()} kWh
              </strong>
            </div>

            <div
              style={{
                background: "var(--bg-surface)",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--primary-subtle)",
              }}
            >
              <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Số nước chốt cuối</div>
              <strong style={{ fontSize: 16, color: "var(--text-main)" }}>
                {Number(bienBanThanhLy.chi_so_nuoc_cuoi).toLocaleString()} m³
              </strong>
            </div>

            <div
              style={{
                background: "var(--bg-surface)",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--primary-subtle)",
              }}
            >
              <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Tiền cọc đã hoàn lại khách</div>
              <strong style={{ fontSize: 16, color: "var(--status-success-text)" }}>
                {money(bienBanThanhLy.tien_coc_hoan_lai)}
              </strong>
            </div>

            {Number(bienBanThanhLy.tien_kh_tra_them || 0) > 0 && (
              <div
                style={{
                  background: "var(--bg-surface)",
                  padding: "10px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--primary-subtle)",
                }}
              >
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Tiền khách đã trả thêm</div>
                <strong style={{ fontSize: 16, color: "var(--status-danger-text)" }}>
                  {money(bienBanThanhLy.tien_kh_tra_them)}
                </strong>
              </div>
            )}
          </div>

          {bienBanThanhLy.ghi_chu && (
            <div
              style={{
                marginTop: 12,
                fontSize: 12.5,
                color: "var(--text-muted)",
                background: "var(--bg-surface)",
                padding: "8px 12px",
                borderRadius: 8,
                border: "1px solid var(--primary-subtle)",
              }}
            >
              <strong>Nội dung nghiệm thu bàn giao:</strong> {bienBanThanhLy.ghi_chu}
            </div>
          )}
        </div>
      )}

            {/* ── Trạng thái bàn giao phòng từ Mobile App ── */}
      <div
        style={{
          background: "var(--bg-surface)",
          border: "1px solid var(--border)",
          borderRadius: 12,
          padding: "12px 16px",
          marginTop: 14,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-main)" }}>
              Xác nhận bàn giao phòng & Kiểm kê tài sản
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {hopDong.da_xac_nhan_ban_giao
                ? `Đã xác nhận bàn giao phòng (${date(hopDong.ngay_xac_nhan_ban_giao)})`
                : "Chờ khách thuê xác nhận bàn giao phòng"}
            </div>
          </div>
        </div>
        <span className={styles.statusPill}>
          {hopDong.da_xac_nhan_ban_giao ? "Đã bàn giao" : "Chờ bàn giao"}
        </span>
      </div>
      </div>

      {/* ── Các cách xuất hợp đồng (Chỉ in phần này) ── */}
      <ContractPrintBar maHopDong={hopDong.ma_hop_dong}>
        <PrintDocument bundle={bundle} rates={utilityRates} />
      </ContractPrintBar>

      {/* ── Thông tin chi tiết trên giao diện admin ── */}
      <div className={styles.screenOnlyContent}>
      <section className={styles.section} style={{ marginTop: 16 }}>
        <h2 className={styles.sectionTitle}>Bên A — Bên cho thuê</h2>
        <dl className={styles.grid}>
          <div className={styles.field}>
            <dt>Tên cơ sở</dt>
            <dd>{BEN_A.coSo}</dd>
          </div>
          <div className={styles.field}>
            <dt>Đại diện chủ trọ</dt>
            <dd>{BEN_A.ten}</dd>
          </div>
          <div className={styles.field}>
            <dt>CCCD/ĐKKD</dt>
            <dd>{BEN_A.cccd}</dd>
          </div>
          <div className={styles.field}>
            <dt>Nơi cấp</dt>
            <dd>{BEN_A.noiCap}</dd>
          </div>
          <div className={styles.field}>
            <dt>Hotline quản lý</dt>
            <dd>{BEN_A.dienThoai} (24/7)</dd>
          </div>
          <div className={styles.field} style={{ gridColumn: "1 / -1" }}>
            <dt>Địa chỉ cơ sở</dt>
            <dd>{BEN_A.diaChiCoSo}</dd>
          </div>
        </dl>
      </section>
      <div className={styles.columns} style={{ marginTop: 16 }}>
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Bên B — Khách thuê</h2>
          <dl className={styles.grid}>
            <div className={styles.field}>
              <dt>Họ tên</dt>
              <dd>{text(hopDong.khach_ho_ten)}</dd>
            </div>
            <div className={styles.field}>
              <dt>CCCD</dt>
              <dd>{text(hopDong.khach_cccd)}</dd>
            </div>
            <div className={styles.field}>
              <dt>Số điện thoại</dt>
              <dd>{text(hopDong.khach_so_dt)}</dd>
            </div>
            <div className={styles.field} style={{ gridColumn: "1 / -1" }}>
              <dt>Địa chỉ thường trú</dt>
              <dd>{text(hopDong.khach_dia_chi)}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Điều khoản thuê</h2>
          <dl className={styles.grid}>
            {utilityRates && <>
              <div className={styles.field}>
                <dt>Đơn giá điện theo hợp đồng</dt>
                <dd>{utilityRates.donGiaDien === null ? "Chưa xác nhận" : `${money(String(utilityRates.donGiaDien))}/kWh`}</dd>
              </div>
              <div className={styles.field}>
                <dt>Đơn giá nước theo hợp đồng</dt>
                <dd>{utilityRates.donGiaNuoc === null ? "Chưa xác nhận" : `${money(String(utilityRates.donGiaNuoc))}/m³`}</dd>
              </div>
            </>}
            <div className={styles.field}>
              <dt>Giá thuê thỏa thuận</dt>
              <dd>{money(hopDong.gia_thue_thoa_thuan)}</dd>
            </div>
            <div className={styles.field}>
              <dt>Tiền đặt cọc</dt>
              <dd>{money(hopDong.tien_dat_coc)}</dd>
            </div>
            <div className={styles.field}>
              <dt>Chu kỳ thu tiền</dt>
              <dd>
                {hopDong.chu_ky_thu_tien
                  ? `${hopDong.chu_ky_thu_tien} tháng/lần`
                  : "—"}
              </dd>
            </div>
            <div className={styles.field}>
              <dt>Ngày ký</dt>
              <dd>{date(hopDong.ngay_ky)}</dd>
            </div>
            <div className={styles.field}>
              <dt>Diện tích</dt>
              <dd>
                {hopDong.phong_dien_tich
                  ? `${hopDong.phong_dien_tich} m²`
                  : "—"}
              </dd>
            </div>
            <div className={styles.field}>
              <dt>Loại phòng</dt>
              <dd>{text(hopDong.phong_loai)}</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* ── Người ở trong phòng ── */}
      <section className={styles.section} style={{ marginTop: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 10 }}>
          <h2 className={styles.sectionTitle} style={{ margin: 0 }}>
            Người ở trong phòng
          </h2>
          <AddOccupantForm
            maHopDong={hopDong.ma_hop_dong}
            tenants={tenantOptions}
          />
        </div>
        {nguoiO.length === 0 ? (
          <p className={styles.empty}>Chưa ghi nhận người ở cùng.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Họ tên</th>
                <th>CCCD</th>
                <th>Số điện thoại</th>
                <th>Vai trò</th>
                <th>Ngày vào ở</th>
                <th>Trạng thái lưu trú</th>
                <th style={{ textAlign: "right" }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {nguoiO.map((nguoi) => {
                const rep = isRep(nguoi.vai_tro);
                const living = isLiving(nguoi.trang_thai_luu_tru);
                const needsAccount =
                  !rep &&
                  (!nguoi.ma_tai_khoan ||
                    nguoi.trang_thai_luu_tru === "Chờ cấp tài khoản" ||
                    nguoi.trang_thai_luu_tru === "Chờ duyệt");
                return (
                  <tr key={nguoi.ma_khach}>
                    <td style={{ fontWeight: 600 }}>
                      {text(nguoi.ho_ten_khach)}
                    </td>
                    <td>{text(nguoi.cccd)}</td>
                    <td>{text(nguoi.so_dt)}</td>
                    <td style={{ color: "var(--text-main)" }}>
                      {rep ? "Đại diện HĐ" : "Người ở cùng"}
                    </td>
                    <td>{date(nguoi.ngay_vao_o)}</td>
                    <td style={{ color: "var(--text-main)" }}>
                      {needsAccount ? "Chờ cấp tài khoản" : living ? "Đang ở" : "Đã rời đi"}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        {needsAccount && (
                          <ProvisionOccupantButton
                            maHopDong={hopDong.ma_hop_dong}
                            maKhach={nguoi.ma_khach}
                            hoTen={nguoi.ho_ten_khach ?? "Khách"}
                            soDt={nguoi.so_dt}
                          />
                        )}
                        {!rep && (living || needsAccount) && (
                          <RemoveOccupantButton
                            maHopDong={hopDong.ma_hop_dong}
                            maKhach={nguoi.ma_khach}
                            hoTen={nguoi.ho_ten_khach ?? nguoi.ma_khach}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* ── Phụ lục ── */}
      <section className={styles.section} style={{ marginTop: 16 }}>
        <h2 className={styles.sectionTitle}>
          Phụ lục hợp đồng
        </h2>
        {phuLuc.length === 0 ? (
          <p className={styles.empty}>Chưa có phụ lục nào.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Mã phụ lục</th>
                <th>Ngày lập</th>
                <th>Gia hạn đến</th>
                <th>Giá thuê mới</th>
                <th>Chênh lệch cọc</th>
                <th>Nội dung điều chỉnh</th>
              </tr>
            </thead>
            <tbody>
              {phuLuc.map((pl) => (
                <tr key={pl.ma_phu_luc}>
                  <td style={{ fontWeight: 600 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                      <span>{pl.ma_phu_luc}</span>
                    </div>
                  </td>
                  <td>{date(pl.ngay_lap)}</td>
                  <td>{date(pl.ngay_gia_han_den)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{money(pl.gia_thue_moi)}</td>
                  <td>{money(pl.chenh_lech_tien_coc)}</td>
                  <td>{text(pl.noi_dung_dieu_chinh)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* ── Hóa đơn ── */}
      <section className={styles.section} style={{ marginTop: 16 }}>
        <h2 className={styles.sectionTitle}>
          Hóa đơn của hợp đồng
        </h2>
        {hoaDon.length === 0 ? (
          <p className={styles.empty}>Chưa có hóa đơn nào.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Mã hóa đơn</th>
                <th>Tổng tiền</th>
                <th>Đã thu</th>
                <th>Ngày lập</th>
                <th>Hạn đóng</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {hoaDon.map((hd) => (
                <tr key={hd.ma_hoa_don}>
                  <td style={{ fontWeight: 600 }}>{hd.ma_hoa_don}</td>
                  <td>{money(hd.tong_tien)}</td>
                  <td>{money(hd.da_thu)}</td>
                  <td>{date(hd.ngay_lap)}</td>
                  <td>{date(hd.han_dong_tien)}</td>
                  <td>{text(hd.trang_thai)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* ── Chữ ký ── */}
      <section className={styles.section} style={{ marginTop: 16 }}>
        <h2 className={styles.sectionTitle}>Chữ ký</h2>
        <div className={styles.signGrid}>
          <div className={styles.signBox}>
            <div className={styles.signLabel}>Bên A — {BEN_A.ten}</div>
            {hopDong.chu_ky_ben_a ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={hopDong.chu_ky_ben_a}
                alt="Chữ ký Bên A"
                className={styles.signImage}
              />
            ) : (
              <div className={styles.signEmpty}>Chưa có chữ ký</div>
            )}
          </div>
          <div className={styles.signBox}>
            <div className={styles.signLabel}>
              Bên B — {text(hopDong.khach_ho_ten)}
            </div>
            {hopDong.chu_ky_ben_b ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={hopDong.chu_ky_ben_b}
                alt="Chữ ký Bên B"
                className={styles.signImage}
              />
            ) : (
              <div className={styles.signEmpty}>Chưa có chữ ký</div>
            )}
          </div>
        </div>
      </section>
      </div>
    </AdminShell>
  );
}

/** Bản in A4 theo mẫu hợp đồng thuê phòng. */
function PrintDocument({
  bundle,
  rates,
}: {
  bundle: NonNullable<Awaited<ReturnType<typeof getContractDetail>>>;
  rates?: UtilityRates | null;
}) {
  const { hopDong, nguoiO, phuLuc } = bundle;

  return (
    <div className={styles.printDoc} id="contract-print-doc">
      <div className={styles.printHeader}>
        <div className={styles.printNation}>
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        <div className={styles.printMotto}>Độc lập — Tự do — Hạnh phúc</div>
        <div className={styles.printRule} />
      </div>

      <div className={styles.printTitle}>HỢP ĐỒNG THUÊ NHÀ Ở</div>
      <div className={styles.printMeta}>
        Số: {hopDong.ma_hop_dong} &nbsp;&nbsp;&nbsp;&nbsp; Ngày {date(hopDong.ngay_ky)}
      </div>

      <p style={{ textAlign: "center", fontStyle: "italic", marginBottom: 14 }}>
        Hôm nay, ngày {date(hopDong.ngay_ky)}, tại Hệ thống Nhà trọ Kiêu Giang,
        chúng tôi gồm:
      </p>

      <div className={styles.printSection}>
        <div className={styles.printSectionTitle}>BÊN CHO THUÊ (BÊN A)</div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Tên cơ sở:</span>
          <span>{BEN_A.coSo}</span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Người đại diện pháp lý / Quản lý:</span>
          <span>{BEN_A.ten}</span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>CCCD/ĐKKD số:</span>
          <span>
            {BEN_A.cccd} — Cấp tại: {BEN_A.noiCap}
          </span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Địa chỉ cơ sở:</span>
          <span>{hopDong.phong_toa || BEN_A.diaChiCoSo}</span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Điện thoại hotline / BQL:</span>
          <span>{BEN_A.dienThoai}</span>
        </div>
      </div>

      <div className={styles.printSection}>
        <div className={styles.printSectionTitle}>BÊN THUÊ (BÊN B)</div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Ông/Bà:</span>
          <span>{text(hopDong.khach_ho_ten)}</span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>CMND/CCCD số:</span>
          <span>{text(hopDong.khach_cccd)}</span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Địa chỉ thường trú:</span>
          <span>{text(hopDong.khach_dia_chi)}</span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Số điện thoại:</span>
          <span>{text(hopDong.khach_so_dt)}</span>
        </div>
      </div>

      <div className={styles.printSection}>
        <div className={styles.printSectionTitle}>ĐIỀU 1 — NỘI DUNG THUÊ</div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Phòng thuê:</span>
          <span>
            {text(hopDong.phong_ten)} ({text(hopDong.ma_phong)}) —{" "}
            {text(hopDong.phong_toa)}
            {hopDong.phong_tang !== null ? `, tầng ${hopDong.phong_tang}` : ""}
            {hopDong.phong_dien_tich
              ? `, diện tích ${hopDong.phong_dien_tich} m²`
              : ""}
          </span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Thời hạn thuê:</span>
          <span>
            Từ ngày {date(hopDong.ngay_bd)} đến ngày {date(hopDong.ngay_kt)}
          </span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Giá thuê:</span>
          <span>{money(hopDong.gia_thue_thoa_thuan)}/tháng</span>
        </div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Chu kỳ thanh toán:</span>
          <span>
            {hopDong.chu_ky_thu_tien
              ? `${hopDong.chu_ky_thu_tien} tháng/lần`
              : "Theo thỏa thuận"}
          </span>
        </div>
        {rates && <>
          <div className={styles.printRow}>
            <span className={styles.printRowLabel}>Đơn giá điện:</span>
            <span>{rates.donGiaDien === null ? "Chưa xác nhận" : `${money(String(rates.donGiaDien))}/kWh`}</span>
          </div>
          <div className={styles.printRow}>
            <span className={styles.printRowLabel}>Đơn giá nước:</span>
            <span>{rates.donGiaNuoc === null ? "Chưa xác nhận" : `${money(String(rates.donGiaNuoc))}/m³`}</span>
          </div>
        </>}
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Số người ở tối đa:</span>
          <span>02 người</span>
        </div>
      </div>

      <div className={styles.printSection}>
        <div className={styles.printSectionTitle}>ĐIỀU 2 — ĐẶT CỌC</div>
        <div className={styles.printRow}>
          <span className={styles.printRowLabel}>Tiền đặt cọc:</span>
          <span>
            {money(hopDong.tien_dat_coc)} (Bên B thanh toán ngay khi ký hợp
            đồng)
          </span>
        </div>
      </div>

      {nguoiO.length > 0 && (
        <div className={styles.printSection}>
          <div className={styles.printSectionTitle}>
            ĐIỀU 3 — DANH SÁCH NGƯỜI Ở CÙNG
          </div>
          <table className={styles.table} style={{ fontFamily: "inherit" }}>
            <thead>
              <tr>
                <th>STT</th>
                <th>Họ tên</th>
                <th>CCCD</th>
                <th>Vai trò</th>
              </tr>
            </thead>
            <tbody>
              {nguoiO.map((nguoi, index) => (
                <tr key={nguoi.ma_khach}>
                  <td>{index + 1}</td>
                  <td>{text(nguoi.ho_ten_khach)}</td>
                  <td>{text(nguoi.cccd)}</td>
                  <td>{isRep(nguoi.vai_tro) ? "Đại diện hợp đồng" : "Thành viên ở cùng"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {phuLuc.length > 0 && (
        <div className={styles.printSection}>
          <div className={styles.printSectionTitle}>
            ĐIỀU 4 — GIA HẠN HỢP ĐỒNG
          </div>
          <table className={styles.table} style={{ fontFamily: "inherit" }}>
            <thead>
              <tr>
                <th>STT</th>
                <th>Mã phụ lục</th>
                <th>Ngày lập</th>
                <th>Gia hạn đến</th>
                <th>Giá thuê mới</th>
                <th>Nội dung điều chỉnh</th>
              </tr>
            </thead>
            <tbody>
              {phuLuc.map((pl, index) => (
                <tr key={pl.ma_phu_luc}>
                  <td>{index + 1}</td>
                  <td>{pl.ma_phu_luc}</td>
                  <td>{date(pl.ngay_lap)}</td>
                  <td>{date(pl.ngay_gia_han_den)}</td>
                  <td>{money(pl.gia_thue_moi)}</td>
                  <td>{text(pl.noi_dung_dieu_chinh)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className={styles.printSection}>
        <div className={styles.printSectionTitle}>ĐIỀU 5 — CAM KẾT CHUNG</div>
        <p style={{ margin: 0 }}>
          Hai bên cam kết thực hiện đúng các điều khoản đã ghi trong hợp đồng.
          Hợp đồng được lập thành 02 bản, mỗi bên giữ 01 bản có giá trị pháp lý
          như nhau.
        </p>
      </div>

      <div className={styles.printSigns}>
        <div className={styles.printSignCol}>
          <div className={styles.printSignTitle}>BÊN CHO THUÊ (BÊN A)</div>
          <div className={styles.printSignHint}>(Ký, ghi rõ họ tên)</div>
          {hopDong.chu_ky_ben_a ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={hopDong.chu_ky_ben_a}
              alt="Chữ ký Bên A"
              className={styles.printSignImage}
            />
          ) : (
            <div style={{ height: 70 }} />
          )}
          <div style={{ marginTop: 6 }}>{BEN_A.ten}</div>
        </div>
        <div className={styles.printSignCol}>
          <div className={styles.printSignTitle}>BÊN THUÊ (BÊN B)</div>
          <div className={styles.printSignHint}>(Ký, ghi rõ họ tên)</div>
          {hopDong.chu_ky_ben_b ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={hopDong.chu_ky_ben_b}
              alt="Chữ ký Bên B"
              className={styles.printSignImage}
            />
          ) : (
            <div style={{ height: 70 }} />
          )}
          <div style={{ marginTop: 6 }}>{text(hopDong.khach_ho_ten)}</div>
        </div>
      </div>

      <div
        className="noPrint"
        style={{ marginTop: 20, fontSize: 11, color: "var(--text-muted)" }}
      >
        Bản in xem trước — dùng nút “In / Lưu PDF” để xuất
        tệp.
      </div>
    </div>
  );
}

export default function ContractDetailPage({ params }: { params: Params }) {
  return <ContractDetailContent params={params} />;
}
