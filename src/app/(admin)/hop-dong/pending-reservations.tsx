"use client";

import { useState } from "react";
import { useSafeActionState } from "@/components/use-safe-action-state";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { PaidReservationRow } from "@/lib/queries";
import {
  convertReservationToContract,
  cancelReservation,
  type ReservationFormState,
} from "@/app/(admin)/phong/actions";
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
  const [selectedRes, setSelectedRes] = useState<PaidReservationRow | null>(
    null,
  );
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
    async (previous: ReservationFormState, formData: FormData) => {
      const result = await cancelReservation(previous, formData);
      if (result.success) {
        setCancelRes(null);
        router.refresh();
      }
      return result;
    },
    initialResState,
  );
  const [xuLyTienCoc, setXuLyTienCoc] = useState<"TichThu" | "HoanLai">(
    "TichThu",
  );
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
    const nameStr = contractState.tenantName
      ? ` ${contractState.tenantName}`
      : "";
    const msg = `[Nhà trọ Kiều Giang] Xin chào${nameStr}, hợp đồng thuê phòng ${selectedRes?.ma_phong} của bạn đã được kích hoạt. Tài khoản ứng dụng cư dân: SĐT: ${contractState.username} | Mật khẩu mặc định: ${contractState.tempPassword}. Vui lòng đăng nhập và xác nhận bàn giao nhận phòng.`;
    navigator.clipboard.writeText(msg);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const selectedCocGiu = selectedRes
    ? Number(selectedRes.so_tien_the_chan || 0)
    : 0;
  const selectedTongCoc = selectedRes?.tien_dat_coc
    ? Number(selectedRes.tien_dat_coc)
    : 0;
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
              <h2
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: "var(--text-main)",
                  margin: 0,
                }}
              >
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
                const roomTitle = rawName.toLowerCase().startsWith("phòng")
                  ? rawName
                  : `Phòng ${rawName}`;

                return (
                  <tr key={res.ma_giu_cho}>
                    <td>
                      <strong
                        style={{ color: "var(--text-main)", fontWeight: 700 }}
                      >
                        {roomTitle}
                      </strong>
                    </td>
                    <td>
                      <div>
                        <strong style={{ color: "var(--text-main)" }}>
                          {res.ho_ten_khach || "—"}
                        </strong>
                        {res.so_dt && (
                          <div
                            style={{
                              fontSize: 11.5,
                              color: "var(--text-muted)",
                              marginTop: 1,
                            }}
                          >
                            {res.so_dt}
                          </div>
                        )}
                      </div>
                    </td>
                    <td>
                      <span
                        style={{ fontWeight: 600, color: "var(--text-main)" }}
                      >
                        {date(res.ngay_du_kien_o || res.ngay_het_han)}
                      </span>
                    </td>
                    <td>
                      <span>{res.so_nguoi_o || 1} người</span>
                    </td>
                    <td>
                      <strong
                        style={{ color: "var(--text-main)", fontWeight: 700 }}
                      >
                        {money(res.so_tien_the_chan)}
                      </strong>
                    </td>
                    <td>
                      <strong
                        style={{ color: "var(--text-main)", fontWeight: 700 }}
                      >
                        {money(conLai)}
                      </strong>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div
                        style={{
                          display: "inline-flex",
                          gap: 6,
                          alignItems: "center",
                          justifyContent: "flex-end",
                        }}
                      >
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
                            setXuLyTienCoc("TichThu");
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
        <div
          className={dialogStyles.backdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget && !contractPending)
              setSelectedRes(null);
          }}
        >
          <section
            className={dialogStyles.panel}
            style={{ maxWidth: 640 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="reservation-contract-title"
          >
            <header className={dialogStyles.header}>
              <div>
                <h2 id="reservation-contract-title">Lập hợp đồng thuê phòng</h2>
                <p>
                  {selectedRes.ten_phong?.toLowerCase().startsWith("phòng")
                    ? selectedRes.ten_phong
                    : `Phòng ${selectedRes.ten_phong || selectedRes.ma_phong}`}
                </p>
              </div>
              <button
                type="button"
                className={styles.linkButton}
                style={{ padding: "7px 14px", fontSize: 13 }}
                onClick={() => setSelectedRes(null)}
                disabled={contractPending}
              >
                Đóng
              </button>
            </header>
            <form
              action={async (formData) => {
                await contractAction(formData);
                router.refresh();
              }}
              className={dialogStyles.form}
              style={{ padding: 20 }}
            >
              <input
                type="hidden"
                name="maGiuCho"
                value={selectedRes.ma_giu_cho}
              />
              <input
                type="hidden"
                name="maPhong"
                value={selectedRes.ma_phong}
              />
              {contractState.error && (
                <p className={dialogStyles.error} role="alert">
                  {contractState.error}
                </p>
              )}
              <div
                className={dialogStyles.grid}
                style={{ fontSize: 13, gap: "10px 16px", lineHeight: 1.6 }}
              >
                <div>
                  Khách đại diện: <strong>{selectedRes.ho_ten_khach}</strong>
                </div>
                <div>
                  Số điện thoại: <strong>{selectedRes.so_dt}</strong>
                </div>
                <div>
                  Số người ở:{" "}
                  <strong>{selectedRes.so_nguoi_o || 1} người</strong>
                </div>
                <div>
                  Ngày hẹn:{" "}
                  <strong>
                    {date(
                      selectedRes.ngay_du_kien_o || selectedRes.ngay_het_han,
                    )}
                  </strong>
                </div>
              </div>
              <dl className={dialogStyles.summary}>
                <div>
                  <dt>Tổng tiền cọc quy định</dt>
                  <dd>{money(selectedTongCoc)}</dd>
                </div>
                <div>
                  <dt>Đã thanh toán cọc giữ chỗ</dt>
                  <dd>{money(selectedCocGiu)}</dd>
                </div>
                <div className={dialogStyles.total}>
                  <dt>Cần đóng thêm khi nhận phòng</dt>
                  <dd>{money(selectedCocConLai)}</dd>
                </div>
              </dl>
              <div className={dialogStyles.grid}>
                <div className={styles.formField}>
                  <label htmlFor="reservation-contract-rent">
                    Giá thuê thỏa thuận (đ/tháng)
                  </label>
                  <input
                    id="reservation-contract-rent"
                    type="number"
                    name="giaThueThoaThuan"
                    defaultValue={
                      selectedRes.gia_thue ? Number(selectedRes.gia_thue) : 0
                    }
                    required
                  />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="reservation-contract-deposit">
                    Tổng tiền cọc hợp đồng (đ)
                  </label>
                  <input
                    id="reservation-contract-deposit"
                    type="number"
                    name="tienDatCoc"
                    defaultValue={selectedTongCoc}
                    required
                  />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="reservation-contract-start">
                    Ngày bắt đầu ở
                  </label>
                  <input
                    id="reservation-contract-start"
                    type="date"
                    name="ngayBd"
                    value={ngayBd}
                    onChange={(event) => setNgayBd(event.target.value)}
                    required
                  />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="reservation-contract-end">
                    Ngày kết thúc hợp đồng
                  </label>
                  <input
                    id="reservation-contract-end"
                    type="date"
                    name="ngayKt"
                    value={ngayKt}
                    onChange={(event) => setNgayKt(event.target.value)}
                    required
                  />
                </div>
              </div>
              {contractState.tempPassword && contractState.username && (
                <div className={dialogStyles.summary}>
                  <strong>Đã lập hợp đồng và cấp tài khoản cư dân</strong>
                  <p>
                    SĐT: <strong>{contractState.username}</strong> · Mật khẩu
                    mặc định: <strong>{contractState.tempPassword}</strong>
                  </p>
                  <div
                    style={{
                      display: "flex",
                      gap: 12,
                      alignItems: "center",
                      flexWrap: "wrap",
                      margin: 0,
                    }}
                  >
                    <button
                      type="button"
                      onClick={handleCopyCredentials}
                      className={styles.linkButton}
                    >
                      {copied ? "Đã sao chép" : "Sao chép SMS/Zalo"}
                    </button>
                    {contractState.maHopDong && (
                      <Link
                        href={`/hop-dong/${contractState.maHopDong}`}
                        style={{ color: "var(--primary)" }}
                      >
                        Xem chi tiết hợp đồng
                      </Link>
                    )}
                  </div>
                </div>
              )}
              <footer className={dialogStyles.actions}>
                <button
                  type="submit"
                  className={styles.primaryButton}
                  disabled={contractPending}
                >
                  {contractPending ? "Đang xử lý..." : "Xác nhận tạo hợp đồng"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
      {/* Hủy cọc giữ chỗ */}
      {cancelRes && (
        <div
          className={dialogStyles.backdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget && !cancelPending)
              setCancelRes(null);
          }}
        >
          <section
            className={dialogStyles.panel}
            style={{ maxWidth: 640 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="reservation-cancel-title"
          >
            <header className={dialogStyles.header}>
              <div>
                <h2 id="reservation-cancel-title">Hủy cọc giữ chỗ</h2>
                <p>
                  {cancelRes.ten_phong?.toLowerCase().startsWith("phòng")
                    ? cancelRes.ten_phong
                    : `Phòng ${cancelRes.ten_phong || cancelRes.ma_phong}`}
                </p>
              </div>
              <button
                type="button"
                className={styles.linkButton}
                style={{ padding: "7px 14px", fontSize: 13 }}
                onClick={() => setCancelRes(null)}
                disabled={cancelPending}
              >
                Đóng
              </button>
            </header>
            <form
              action={cancelAction}
              className={dialogStyles.form}
              style={{ padding: 20 }}
            >
              <input
                type="hidden"
                name="maGiuCho"
                value={cancelRes.ma_giu_cho}
              />
              <input type="hidden" name="maPhong" value={cancelRes.ma_phong} />
              {cancelState.error && (
                <p className={dialogStyles.error} role="alert">
                  {cancelState.error}
                </p>
              )}
              <div
                className={dialogStyles.grid}
                style={{ fontSize: 13, gap: "10px 16px", lineHeight: 1.6 }}
              >
                <div>
                  Khách thuê: <strong>{cancelRes.ho_ten_khach || "—"}</strong>
                </div>
                <div>
                  Tiền đã cọc:{" "}
                  <strong>{money(cancelRes.so_tien_the_chan)}</strong>
                </div>
              </div>
              <fieldset
                className={dialogStyles.choiceGroup}
                disabled={cancelPending}
              >
                <legend>Xử lý tiền cọc</legend>
                <div className={dialogStyles.choiceOptions}>
                  <label className={dialogStyles.choice}>
                    <input
                      type="radio"
                      name="xuLyTienCoc"
                      value="TichThu"
                      checked={xuLyTienCoc === "TichThu"}
                      onChange={() => setXuLyTienCoc("TichThu")}
                    />
                    Tịch thu tiền cọc
                  </label>
                  <label className={dialogStyles.choice}>
                    <input
                      type="radio"
                      name="xuLyTienCoc"
                      value="HoanLai"
                      checked={xuLyTienCoc === "HoanLai"}
                      onChange={() => setXuLyTienCoc("HoanLai")}
                    />
                    Hoàn trả tiền cọc
                  </label>
                </div>
              </fieldset>
              {xuLyTienCoc === "HoanLai" && (
                <div className={styles.formField}>
                  <label htmlFor="reservation-cancel-refund">
                    Số tiền hoàn trả (đ)
                  </label>
                  <input
                    id="reservation-cancel-refund"
                    type="number"
                    name="soTienHoanLai"
                    min={0}
                    max={Number(cancelRes.so_tien_the_chan)}
                    value={soTienHoanLai}
                    placeholder="0"
                    onChange={(event) => setSoTienHoanLai(event.target.value)}
                    disabled={cancelPending}
                  />
                </div>
              )}
              <div className={styles.formField}>
                <label htmlFor="reservation-cancel-reason">Lý do hủy cọc</label>
                <textarea
                  id="reservation-cancel-reason"
                  name="lyDoHuy"
                  rows={2}
                  placeholder="Nhập lý do hủy cọc"
                  disabled={cancelPending}
                />
              </div>
              <footer className={dialogStyles.actions}>
                <button
                  type="submit"
                  className={styles.primaryButton}
                  disabled={cancelPending}
                >
                  {cancelPending ? "Đang xử lý..." : "Xác nhận hủy cọc"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
