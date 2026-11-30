"use client";

import { useState } from "react";
import { useSafeActionState } from "@/components/use-safe-action-state";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UserX, X, AlertTriangle, LoaderCircle, Unlock } from "lucide-react";
import type { PaidReservationRow } from "@/lib/queries";
import { convertReservationToContract, cancelReservation, type ReservationFormState } from "@/app/(admin)/phong/actions";
import type { ContractFormState } from "./actions";
import styles from "@/components/business.module.css";
import dialogStyles from "./room-transfer-dialog.module.css";

const initialContractState: ContractFormState = { error: null, success: null };
const initialResState: ReservationFormState = { error: null, success: null };

function money(num: number | string | null | undefined) {
  if (!num) return "0 đ";
  return `${Number(num).toLocaleString("vi-VN")} đ`;
}

function date(str: string | null | undefined) {
  if (!str) return "—";
  return new Date(str).toLocaleDateString("vi-VN");
}

export function PendingReservationsQueue({
  reservations,
}: {
  reservations: PaidReservationRow[];
}) {
  const router = useRouter();
  const [selectedRes, setSelectedRes] = useState<PaidReservationRow | null>(null);
  const [cancelRes, setCancelRes] = useState<PaidReservationRow | null>(null);

  // Convert to contract state
  const [contractState, contractAction, contractPending] = useSafeActionState(
    convertReservationToContract,
    initialContractState,
  );

  // Form dates for modal
  const initialMoveIn = selectedRes?.ngay_du_kien_o
    ? selectedRes.ngay_du_kien_o.slice(0, 10)
    : selectedRes?.ngay_het_han
      ? selectedRes.ngay_het_han.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  const [ngayBd, setNgayBd] = useState<string>(initialMoveIn);
  const [ngayKt, setNgayKt] = useState<string>(() => {
    const d = new Date(initialMoveIn);
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [copied, setCopied] = useState(false);

  // Cancel reservation states
  const [cancelState, cancelAction, cancelPending] = useSafeActionState(
    cancelReservation,
    initialResState,
  );
  const [xuLyTienCoc, setXuLyTienCoc] = useState<"TichThu" | "HoanLai">("TichThu");
  const [soTienHoanLai, setSoTienHoanLai] = useState("");

  if (!reservations || reservations.length === 0) {
    return null;
  }

  const handleOpenConvert = (res: PaidReservationRow) => {
    setSelectedRes(res);
    const moveIn = res.ngay_du_kien_o
      ? res.ngay_du_kien_o.slice(0, 10)
      : res.ngay_het_han
        ? res.ngay_het_han.slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    setNgayBd(moveIn);
    const d = new Date(moveIn);
    d.setFullYear(d.getFullYear() + 1);
    setNgayKt(d.toISOString().slice(0, 10));
  };

  const handleCopyCredentials = () => {
    if (!contractState.tempPassword || !contractState.username) return;
    const nameStr = contractState.tenantName ? ` ${contractState.tenantName}` : "";
    const msg = `[Nhà trọ Kiều Giang] Xin chào${nameStr}, hợp đồng thuê phòng ${selectedRes?.ma_phong} của bạn đã được kích hoạt. Tài khoản ứng dụng cư dân: SĐT: ${contractState.username} | Mật khẩu mặc định: ${contractState.tempPassword}. Vui lòng đăng nhập và xác nhận bàn giao nhận phòng.`;
    navigator.clipboard.writeText(msg);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const selectedCocGiu = selectedRes ? Number(selectedRes.so_tien_the_chan || 0) : 0;
  const selectedTongCoc = selectedRes?.tien_dat_coc ? Number(selectedRes.tien_dat_coc) : 0;
  const selectedCocConLai = Math.max(0, selectedTongCoc - selectedCocGiu);

  return (
    <>
      <section
        style={{
          marginBottom: 24,
          background: "var(--bg-surface)",
          borderRadius: 14,
          border: "1px solid var(--primary-subtle)",
          overflow: "hidden",
          boxShadow: "0 2px 8px rgba(74, 144, 194, 0.08)",
        }}
      >
        {/* Header section with light sky blue theme */}
        <div
          style={{
            background: "var(--bg-subtle)",
            borderBottom: "1px solid var(--primary-subtle)",
            padding: "14px 20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                Khách đặt cọc giữ chỗ chờ lập hợp đồng
              </h2>
            </div>
          </div>

          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              padding: "4px 10px",
              borderRadius: 999,
              background: "var(--primary-subtle)",
              color: "var(--primary)",
              border: "1px solid var(--border-strong)",
            }}
          >
            {reservations.length} phòng cần xử lý
          </span>
        </div>

        {/* Bảng danh sách các phiếu cọc chờ lập HĐ */}
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Phòng</th>
                <th>Khách thuê</th>
                <th>Hẹn nhận phòng</th>
                <th>Số người</th>
                <th>Tiền đã cọc</th>
                <th>Cần thu thêm</th>
                <th style={{ textAlign: "right" }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {reservations.map((res) => {
                const cocGiu = Number(res.so_tien_the_chan || 0);
                const tongCoc = res.tien_dat_coc ? Number(res.tien_dat_coc) : 0;
                const conLai = Math.max(0, tongCoc - cocGiu);

                const rawName = (res.ten_phong || res.ma_phong || "").trim();
                const roomTitle = rawName.toLowerCase().startsWith("phòng") ? rawName : `Phòng ${rawName}`;

                return (
                  <tr key={res.ma_giu_cho}>
                    <td>
                      <strong style={{ color: "var(--text-main)", fontWeight: 700 }}>
                        {roomTitle}
                      </strong>
                    </td>
                    <td>
                      <div>
                        <strong style={{ color: "var(--text-main)" }}>
                          {res.ho_ten_khach || "—"}
                        </strong>
                        {res.so_dt && (
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 1 }}>
                            {res.so_dt}
                          </div>
                        )}
                      </div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                        {date(res.ngay_du_kien_o || res.ngay_het_han)}
                      </span>
                    </td>
                    <td>
                      <span>{res.so_nguoi_o || 1} người</span>
                    </td>
                    <td>
                      <strong style={{ color: "var(--text-main)", fontWeight: 700 }}>
                        {money(res.so_tien_the_chan)}
                      </strong>
                    </td>
                    <td>
                      <strong style={{ color: "var(--text-main)", fontWeight: 700 }}>
                        {money(conLai)}
                      </strong>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: 6, alignItems: "center", justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          onClick={() => handleOpenConvert(res)}
                          style={{
                            background: "var(--primary)",
                            color: "var(--bg-surface)",
                            border: "none",
                            borderRadius: 6,
                            padding: "6px 12px",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            whiteSpace: "nowrap",
                          }}
                        >
                          Tạo hợp đồng
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelRes(res);
                            setSoTienHoanLai("");
                          }}
                          style={{
                            background: "var(--bg-surface)",
                            color: "var(--status-danger-text)",
                            border: "1px solid var(--status-danger-border)",
                            borderRadius: 6,
                            padding: "6px 10px",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                            whiteSpace: "nowrap",
                          }}
                        >
                          Hủy cọc
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Lập hợp đồng từ cọc giữ chỗ */}
      {selectedRes && (
        <div className={dialogStyles.backdrop} onClick={(event) => {
          if (event.target === event.currentTarget && !contractPending) setSelectedRes(null);
        }}>
          <section className={dialogStyles.panel} style={{ maxWidth: 640 }} role="dialog" aria-modal="true" aria-labelledby="reservation-contract-title">
            <header className={dialogStyles.header}>
              <div>
                <h2 id="reservation-contract-title">Lập hợp đồng thuê phòng</h2>
                <p>{selectedRes.ten_phong?.toLowerCase().startsWith("phòng") ? selectedRes.ten_phong : `Phòng ${selectedRes.ten_phong || selectedRes.ma_phong}`}</p>
              </div>
              <button type="button" className={styles.linkButton} style={{ padding: "7px 14px", fontSize: 13 }} onClick={() => setSelectedRes(null)} disabled={contractPending}>Đóng</button>
            </header>
            <form action={async (formData) => { await contractAction(formData); router.refresh(); }} className={dialogStyles.form} style={{ padding: 20 }}>
              <input type="hidden" name="maGiuCho" value={selectedRes.ma_giu_cho} />
              <input type="hidden" name="maPhong" value={selectedRes.ma_phong} />
              {contractState.error && <p className={dialogStyles.error} role="alert">{contractState.error}</p>}
              <div className={dialogStyles.grid} style={{ fontSize: 13, gap: "10px 16px", lineHeight: 1.6 }}>
                <div>Khách đại diện: <strong>{selectedRes.ho_ten_khach}</strong></div>
                <div>Số điện thoại: <strong>{selectedRes.so_dt}</strong></div>
                <div>Số người ở: <strong>{selectedRes.so_nguoi_o || 1} người</strong></div>
                <div>Ngày hẹn: <strong>{date(selectedRes.ngay_du_kien_o || selectedRes.ngay_het_han)}</strong></div>
              </div>
              <dl className={dialogStyles.summary}>
                <div><dt>Tổng tiền cọc quy định</dt><dd>{money(selectedTongCoc)}</dd></div>
                <div><dt>Đã thanh toán cọc giữ chỗ</dt><dd>{money(selectedCocGiu)}</dd></div>
                <div className={dialogStyles.total}><dt>Cần đóng thêm khi nhận phòng</dt><dd>{money(selectedCocConLai)}</dd></div>
              </dl>
              <div className={dialogStyles.grid}>
                <div className={styles.formField}>
                  <label htmlFor="reservation-contract-rent">Giá thuê thỏa thuận (đ/tháng)</label>
                  <input id="reservation-contract-rent" type="number" name="giaThueThoaThuan" defaultValue={selectedRes.gia_thue ? Number(selectedRes.gia_thue) : 0} required />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="reservation-contract-deposit">Tổng tiền cọc hợp đồng (đ)</label>
                  <input id="reservation-contract-deposit" type="number" name="tienDatCoc" defaultValue={selectedTongCoc} required />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="reservation-contract-start">Ngày bắt đầu ở</label>
                  <input id="reservation-contract-start" type="date" name="ngayBd" value={ngayBd} onChange={(event) => setNgayBd(event.target.value)} required />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="reservation-contract-end">Ngày kết thúc hợp đồng</label>
                  <input id="reservation-contract-end" type="date" name="ngayKt" value={ngayKt} onChange={(event) => setNgayKt(event.target.value)} required />
                </div>
              </div>
              {contractState.tempPassword && contractState.username && (
                <div className={dialogStyles.summary}>
                  <strong>Đã lập hợp đồng và cấp tài khoản cư dân</strong>
                  <p>SĐT: <strong>{contractState.username}</strong> · Mật khẩu mặc định: <strong>{contractState.tempPassword}</strong></p>
                  <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", margin: 0 }}>
                    <button type="button" onClick={handleCopyCredentials} className={styles.linkButton}>{copied ? "Đã sao chép" : "Sao chép SMS/Zalo"}</button>
                    {contractState.maHopDong && <Link href={`/hop-dong/${contractState.maHopDong}`} style={{ color: "var(--primary)" }}>Xem chi tiết hợp đồng</Link>}
                  </div>
                </div>
              )}
              <footer className={dialogStyles.actions}>
                <button type="submit" className={styles.primaryButton} disabled={contractPending}>{contractPending ? "Đang xử lý..." : "Xác nhận tạo hợp đồng"}</button>
              </footer>
            </form>
          </section>
        </div>
      )}
      {/* ── MODAL: HỦY GIỮ CHỖ / XỬ LÝ KHÁCH BỎ CỌC ── */}
      {cancelRes && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            overflowY: "auto",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !cancelPending) setCancelRes(null);
          }}
        >
          <div
            style={{
              background: "var(--bg-surface)",
              borderRadius: 16,
              maxWidth: 540,
              width: "100%",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              border: "1px solid var(--border)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "16px 20px",
                borderBottom: "1px solid var(--border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "var(--status-danger-bg)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div
                  style={{
                    background: "var(--status-danger-bg)",
                    color: "var(--status-danger-text)",
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <UserX size={20} />
                </div>
                <div>
                  <h2 style={{ fontSize: 16, fontWeight: 800, color: "var(--status-danger-text)", margin: 0 }}>
                    Xử lý Khách bỏ cọc / Hủy giữ chỗ
                  </h2>
                  <p style={{ fontSize: 12, color: "var(--status-danger-text)", margin: "2px 0 0", display: "flex", gap: 14, flexWrap: "wrap" }}>
                    <span>Phòng {cancelRes.ten_phong} ({cancelRes.ma_phong})</span>
                    <span>Khách: {cancelRes.ho_ten_khach}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCancelRes(null)}
                disabled={cancelPending}
                style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)" }}
              >
                <X size={20} />
              </button>
            </div>

            <form
              action={async (formData) => {
                await cancelAction(formData);
                setCancelRes(null);
                router.refresh();
              }}
              style={{ padding: 20 }}
            >
              <input type="hidden" name="maGiuCho" value={cancelRes.ma_giu_cho} />
              <input type="hidden" name="maPhong" value={cancelRes.ma_phong} />

              {cancelState.error && (
                <div style={{ background: "var(--status-danger-bg)", border: "1px solid var(--status-danger-border)", color: "var(--status-danger-text)", padding: "10px", borderRadius: 8, fontSize: 13, marginBottom: 12 }}>
                  <AlertTriangle size={16} /> {cancelState.error}
                </div>
              )}

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "var(--text-main)", marginBottom: 6 }}>
                  Phương án xử lý tiền cọc ({money(cancelRes.so_tien_the_chan)})
                </label>
                <div style={{ display: "flex", gap: 10 }}>
                  <label
                    style={{
                      flex: 1,
                      padding: 10,
                      borderRadius: 8,
                      border: xuLyTienCoc === "TichThu" ? "2px solid var(--status-danger-text)" : "1px solid var(--border)",
                      background: xuLyTienCoc === "TichThu" ? "var(--status-danger-bg)" : "var(--bg-surface)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="xuLyTienCoc"
                      value="TichThu"
                      checked={xuLyTienCoc === "TichThu"}
                      onChange={() => setXuLyTienCoc("TichThu")}
                      style={{ marginRight: 6 }}
                    />
                    <strong style={{ color: "var(--status-danger-text)" }}>Tịch thu tiền cọc</strong>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>
                      Khách bỏ cọc hoặc quá hạn hẹn. Tiền cọc sung quỹ tòa nhà.
                    </div>
                  </label>

                  <label
                    style={{
                      flex: 1,
                      padding: 10,
                      borderRadius: 8,
                      border: xuLyTienCoc === "HoanLai" ? "2px solid var(--status-success-text)" : "1px solid var(--border)",
                      background: xuLyTienCoc === "HoanLai" ? "var(--status-success-bg)" : "var(--bg-surface)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="xuLyTienCoc"
                      value="HoanLai"
                      checked={xuLyTienCoc === "HoanLai"}
                      onChange={() => setXuLyTienCoc("HoanLai")}
                      style={{ marginRight: 6 }}
                    />
                    <strong style={{ color: "var(--status-success-text)" }}>Hoàn trả lại cọc</strong>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>
                      Thỏa thuận hoàn trả toàn bộ hoặc một phần cho khách.
                    </div>
                  </label>
                </div>
              </div>

              {xuLyTienCoc === "HoanLai" && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginBottom: 4 }}>
                    Số tiền hoàn trả lại cho khách (VNĐ)
                  </label>
                  <input
                    type="number"
                    name="soTienHoanLai"
                    min={0}
                    max={Number(cancelRes.so_tien_the_chan)}
                    value={soTienHoanLai}
                    placeholder="0"
                    onChange={(e) => setSoTienHoanLai(e.target.value)}
                    style={{ width: "100%", padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border)", fontWeight: 700 }}
                  />
                </div>
              )}

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginBottom: 4 }}>
                  Lý do hủy giữ chỗ / bỏ cọc
                </label>
                <textarea
                  name="lyDoHuy"
                  rows={2}
                  placeholder="Khách thay đổi kế hoạch không thuê nữa..."
                  style={{ width: "100%", padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border)" }}
                />
              </div>

              <div
                style={{
                  fontSize: 12,
                  color: "var(--status-danger-text)",
                  background: "var(--status-danger-bg)",
                  padding: "10px 12px",
                  borderRadius: 8,
                  marginBottom: 16,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Unlock size={16} /> Khi xác nhận: Phòng <strong>{cancelRes.ten_phong}</strong> sẽ được <strong>MỞ KHÓA</strong> và tự động chuyển về trạng thái <strong>Trống</strong> để đón khách mới.
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setCancelRes(null)}
                  disabled={cancelPending}
                  style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg-surface)", cursor: "pointer" }}
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={cancelPending}
                  style={{
                    padding: "8px 18px",
                    borderRadius: 8,
                    border: "none",
                    background: "var(--status-danger-text)",
                    color: "var(--bg-surface)",
                    fontWeight: 700,
                    cursor: cancelPending ? "not-allowed" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {cancelPending ? <LoaderCircle size={16} className="animate-spin" /> : <Unlock size={16} />}
                  Xác nhận Hủy cọc & Mở khóa phòng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

