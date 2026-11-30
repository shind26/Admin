"use client";

import { useState } from "react";
import { useSafeActionState } from "@/components/use-safe-action-state";
import styles from "@/components/business.module.css";
import dialogStyles from "./room-transfer-dialog.module.css";
import {
  approveRoomTransfer,
  rejectRoomTransfer,
  type RoomTransferState,
} from "./actions";

const initialTransferState: RoomTransferState = { error: null, success: null };

function formatDate(d: string | null | undefined): string {
  if (!d) return "—";
  try {
    const dateObj = new Date(d);
    if (isNaN(dateObj.getTime())) return String(d);
    return dateObj.toLocaleDateString("vi-VN");
  } catch {
    return String(d);
  }
}

function money(num: number | string | null | undefined) {
  if (!num) return "0 đ";
  return `${Math.round(Number(num)).toLocaleString("vi-VN")} đ`;
}

export type RoomOptionSimple = {
  ma_phong: string;
  ten_hien_thi: string | null;
  gia_thue: string | null;
  tien_dat_coc: string | null;
  toa_nha: string | null;
};

export type RoomTransferDialogProps = {
  maHopDong: string;
  maPhongCu: string;
  tenPhongCu?: string;
  tenKhach: string;
  giaThueCu: number;
  tienDatCocCu: number;
  emptyRooms: RoomOptionSimple[];
  maYeuCau?: string;
  maPhongMoiDuKien?: string;
  ngayHenDuKien?: string;
  lyDoChuyen?: string | null;
  isFromMobileRequest?: boolean;
  triggerButtonText?: string;
  triggerButtonVariant?: "primary" | "warning" | "compact" | "table";
  openInitially?: boolean;
};

export function RoomTransferDialog({
  maHopDong,
  maPhongCu,
  tenPhongCu,
  tenKhach,
  giaThueCu,
  tienDatCocCu,
  emptyRooms,
  maYeuCau,
  maPhongMoiDuKien,
  ngayHenDuKien,
  lyDoChuyen,
  isFromMobileRequest = false,
  triggerButtonText,
  triggerButtonVariant = "primary",
  openInitially = false,
}: RoomTransferDialogProps) {
  const [open, setOpen] = useState(openInitially);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const [state, formAction, pending] = useSafeActionState(approveRoomTransfer, initialTransferState);
  const [rejectState, rejectAction, rejectPending] = useSafeActionState(
    rejectRoomTransfer,
    initialTransferState,
  );

  // Mặc định ngày chuyển: Ngày hẹn từ Mobile hoặc ngày 01 tháng sau
  const [ngayChuyen, setNgayChuyen] = useState<string>(() => {
    if (ngayHenDuKien) return ngayHenDuKien.slice(0, 10);
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return nextMonth.toISOString().slice(0, 10);
  });

  // Chọn phòng mới
  const [selectedRoomCode, setSelectedRoomCode] = useState<string>(
    maPhongMoiDuKien || (emptyRooms.length > 0 ? emptyRooms[0].ma_phong : ""),
  );

  const targetRoom = emptyRooms.find((r) => r.ma_phong === selectedRoomCode);
  const giaThueMoi = targetRoom ? Number(targetRoom.gia_thue) || 0 : 0;
  const tienCocPhongMoi = targetRoom ? (Number(targetRoom.tien_dat_coc) || giaThueMoi) : 0;

  // Chênh lệch cọc = Cọc phòng mới - Cọc phòng cũ đang giữ
  const chenhLechTienCoc = tienCocPhongMoi - tienDatCocCu;

  // Nghiệm thu số cũ (nếu có)
  const [tienDienNuocCu, setTienDienNuocCu] = useState("");
  const [tienHuHaiCu, setTienHuHaiCu] = useState("");
  const [ghiChu, setGhiChu] = useState<string>("");

  const busy = pending || rejectPending;
  const finished = Boolean(state.success || rejectState.success);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={triggerButtonVariant === "compact" ? styles.linkButton : styles.primaryButton}
        style={{ padding: triggerButtonVariant === "table" ? "6px 12px" : "8px 14px", fontSize: 12, whiteSpace: "nowrap" }}
      >
        {triggerButtonText || (isFromMobileRequest ? "Nghiệm thu & Duyệt" : "Đổi phòng")}
      </button>
      {open && (
        <div className={dialogStyles.backdrop} onClick={(event) => {
          if (event.target === event.currentTarget && !busy) setOpen(false);
        }}>
          <section className={dialogStyles.panel} role="dialog" aria-modal="true" aria-labelledby={`transfer-title-${maHopDong}`}>
            <header className={dialogStyles.header}>
              <div>
                <h2 id={`transfer-title-${maHopDong}`}>Chuyển phòng &amp; Lập phụ lục hợp đồng</h2>
                <p>{tenKhach} · Hợp đồng {maHopDong}</p>
              </div>
              <button type="button" className={styles.linkButton} style={{ padding: "7px 14px", fontSize: 13 }} onClick={() => setOpen(false)} disabled={busy}>Đóng</button>
            </header>
            <div className={dialogStyles.body}>
              {isFromMobileRequest && (
                <div className={dialogStyles.request}>
                  <div>
                    <div>Phòng yêu cầu: <strong>{maPhongMoiDuKien || "—"}</strong> · Ngày hẹn: <strong>{formatDate(ngayHenDuKien || ngayChuyen)}</strong></div>
                    {lyDoChuyen && <div>Lý do: {lyDoChuyen}</div>}
                  </div>
                  {!showRejectForm && !finished && <button type="button" className={styles.dangerSmall} onClick={() => setShowRejectForm(true)} disabled={busy}>Từ chối yêu cầu</button>}
                </div>
              )}
              {rejectState.error && <p className={dialogStyles.error} role="alert">{rejectState.error}</p>}
              {rejectState.success && <p className={dialogStyles.success} role="status">{rejectState.success}</p>}
              {showRejectForm && !finished && (
                <form action={rejectAction} className={dialogStyles.form}>
                  <input type="hidden" name="maHopDong" value={maHopDong} />
                  <input type="hidden" name="maYeuCau" value={maYeuCau || ""} />
                  <div className={styles.formField}>
                    <label htmlFor={`reject-${maHopDong}`}>Lý do từ chối</label>
                    <input id={`reject-${maHopDong}`} name="lyDo" value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} required />
                  </div>
                  <div className={dialogStyles.actions}>
                    <button type="button" className={styles.resetButton} onClick={() => setShowRejectForm(false)} disabled={busy}>Hủy bỏ</button>
                    <button type="submit" className={styles.dangerSmall} disabled={busy}>{rejectPending ? "Đang xử lý..." : "Xác nhận từ chối"}</button>
                  </div>
                </form>
              )}
              <form action={formAction} className={dialogStyles.form}>
                <input type="hidden" name="maHopDong" value={maHopDong} />
                <input type="hidden" name="maPhongCu" value={maPhongCu} />
                <input type="hidden" name="giaThueMoi" value={giaThueMoi} />
                <input type="hidden" name="chenhLechTienCoc" value={chenhLechTienCoc} />
                {maYeuCau && <input type="hidden" name="maYeuCau" value={maYeuCau} />}
                {state.error && <p className={dialogStyles.error} role="alert">{state.error}</p>}
                {state.success && <p className={dialogStyles.success} role="status">{state.success}</p>}
                <fieldset className={dialogStyles.fields} disabled={busy || finished || showRejectForm}>
                  <div className={dialogStyles.grid}>
                    <div className={styles.formField}>
                      <label htmlFor={`old-room-${maHopDong}`}>Phòng hiện tại</label>
                      <input id={`old-room-${maHopDong}`} value={tenPhongCu || maPhongCu} readOnly />
                      <div className={dialogStyles.roomPrice}>Giá thuê: <strong>{money(giaThueCu)}/tháng</strong></div>
                    </div>
                    <div className={styles.formField}>
                      <label htmlFor={`new-room-${maHopDong}`}>Phòng mới</label>
                      <select id={`new-room-${maHopDong}`} name="maPhongMoi" value={selectedRoomCode} onChange={(event) => setSelectedRoomCode(event.target.value)} required>
                        <option value="" disabled>Chọn phòng trống</option>
                        {emptyRooms.map((room) => <option key={room.ma_phong} value={room.ma_phong}>{room.ten_hien_thi || room.ma_phong} ({room.toa_nha || "Nhà trọ"})</option>)}
                      </select>
                      <div className={dialogStyles.roomPrice}>Giá thuê: <strong>{money(giaThueMoi)}/tháng</strong></div>
                    </div>
                  </div>
                  <div className={styles.formField}>
                    <label htmlFor={`move-date-${maHopDong}`}>Ngày chuyển phòng</label>
                    <input id={`move-date-${maHopDong}`} type="date" name="ngayChuyen" value={ngayChuyen} onChange={(event) => setNgayChuyen(event.target.value)} required />
                  </div>
                  <div className={dialogStyles.grid}>
                    <div className={styles.formField}>
                      <label htmlFor={`utilities-${maHopDong}`}>Điện nước phát sinh phòng cũ (đ)</label>
                      <input id={`utilities-${maHopDong}`} type="number" name="tienDienNuocCu" min={0} step={5000} placeholder="0" value={tienDienNuocCu} onChange={(event) => setTienDienNuocCu(event.target.value)} />
                    </div>
                    <div className={styles.formField}>
                      <label htmlFor={`damage-${maHopDong}`}>Khấu trừ hư hại tài sản (đ)</label>
                      <input id={`damage-${maHopDong}`} type="number" name="tienHuHaiCu" min={0} step={10000} placeholder="0" value={tienHuHaiCu} onChange={(event) => setTienHuHaiCu(event.target.value)} />
                    </div>
                  </div>
                  <dl className={dialogStyles.summary}>
                    <div><dt>Cọc đang giữ</dt><dd>{money(tienDatCocCu)}</dd></div>
                    <div><dt>Cọc phòng mới</dt><dd>{money(tienCocPhongMoi)}</dd></div>
                    <div className={dialogStyles.total}><dt>{chenhLechTienCoc > 0 ? "Cọc cần bổ sung" : chenhLechTienCoc < 0 ? "Cọc hoàn lại" : "Chênh lệch cọc"}</dt><dd>{money(Math.abs(chenhLechTienCoc))}</dd></div>
                  </dl>
                  <div className={styles.formField}>
                    <label htmlFor={`appendix-note-${maHopDong}`}>Nội dung điều chỉnh phụ lục</label>
                    <input id={`appendix-note-${maHopDong}`} name="ghiChu" value={ghiChu} onChange={(event) => setGhiChu(event.target.value)} />
                  </div>
                </fieldset>
                <footer className={dialogStyles.actions}>
                  <button type="submit" className={styles.primaryButton} disabled={busy || finished || showRejectForm || !targetRoom}>{pending ? "Đang xử lý..." : "Xác nhận chuyển phòng & Lập phụ lục"}</button>
                </footer>
              </form>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
