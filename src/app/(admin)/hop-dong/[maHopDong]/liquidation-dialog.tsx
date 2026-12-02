"use client";

import { useState } from "react";
import { useSafeActionState } from "@/components/use-safe-action-state";
import styles from "@/components/business.module.css";
import dialogStyles from "../room-transfer-dialog.module.css";
import { liquidateContract, rejectLiquidationRequest, type LiquidationFormState, type RejectLiquidationState } from "../actions";

const initialLiquidationState: LiquidationFormState = { error: null, success: null };
const initialRejectState: RejectLiquidationState = { error: null, success: null };

function money(num: number) {
  return `${Math.round(num).toLocaleString("vi-VN")} đ`;
}

export type LiquidationDialogProps = {
  maHopDong: string;
  maPhong: string;
  tenKhach: string;
  tienDatCoc: number;
  chiSoDienCu: number;
  chiSoNuocCu: number;
  unpaidTotal: number;
  donGiaDien: number | null;
  donGiaNuoc: number | null;
  ngayKtHopDong?: string | null;
  maThanhLy?: string;
  ngayTraPhongDuKien?: string;
  ghiChuYeuCau?: string | null;
  isPendingRequest?: boolean;
  triggerButtonText?: string;
  triggerButtonVariant?: "danger" | "warning" | "primary" | "compact" | "table";
  openInitially?: boolean;
};

export function LiquidationDialog({
  maHopDong,
  maPhong,
  tenKhach,
  tienDatCoc,
  chiSoDienCu,
  chiSoNuocCu,
  unpaidTotal,
  donGiaDien,
  donGiaNuoc,
  ngayKtHopDong,
  maThanhLy,
  ngayTraPhongDuKien,
  ghiChuYeuCau,
  isPendingRequest = false,
  triggerButtonText,
  triggerButtonVariant = "danger",
  openInitially = false,
}: LiquidationDialogProps) {
  const [open, setOpen] = useState(openInitially);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const [state, formAction, pending] = useSafeActionState(liquidateContract, initialLiquidationState);
  const [rejectState, rejectAction, rejectPending] = useSafeActionState(
    rejectLiquidationRequest,
    initialRejectState,
  );

  const [ngayTraPhong, setNgayTraPhong] = useState<string>(
    ngayTraPhongDuKien || new Date().toISOString().slice(0, 10),
  );
  const chiSoDienDau = chiSoDienCu;
  const [chiSoDienInput, setChiSoDienInput] = useState(chiSoDienCu ? String(chiSoDienCu) : "");
  const chiSoDienCuoi = Number(chiSoDienInput);
  const chiSoNuocDau = chiSoNuocCu;
  const [chiSoNuocInput, setChiSoNuocInput] = useState(chiSoNuocCu ? String(chiSoNuocCu) : "");
  const chiSoNuocCuoi = Number(chiSoNuocInput);
  const [tienKhauTruInput, setTienKhauTruInput] = useState("");
  const tienKhauTru = Number(tienKhauTruInput);
  const [lyDoKhauTru, setLyDoKhauTru] = useState<string>("");
  const [ghiChu, setGhiChu] = useState<string>("");

  // Logic nghiệp vụ di chuyển từ Mobile:
  // So sánh ngày trả phòng với ngày kết thúc hợp đồng
  // soNgayConLai = ngayKt - ngayTraPhong
  // Nếu soNgayConLai <= 30 => Đúng hạn => Hoàn cọc = tiền đặt cọc
  // Nếu soNgayConLai > 30 => Trước hạn => Mất cọc (hoàn cọc = 0)
  let diffDays = 0;
  let isDungHanAuto = true;
  if (ngayKtHopDong && ngayTraPhong) {
    const kt = new Date(ngayKtHopDong);
    const tra = new Date(ngayTraPhong);
    const dKt = new Date(kt.getFullYear(), kt.getMonth(), kt.getDate()).getTime();
    const dTra = new Date(tra.getFullYear(), tra.getMonth(), tra.getDate()).getTime();
    diffDays = Math.round((dKt - dTra) / (1000 * 60 * 60 * 24));
    isDungHanAuto = diffDays <= 30;
  }

  // Quản lý cọc hoàn trả (cho phép ghi đè nếu admin và cư dân có thỏa thuận)
  const [tienCocInput, setTienCocInput] = useState(
    isDungHanAuto && tienDatCoc ? String(tienDatCoc) : "",
  );
  const tienCocCoTheHoan = Number(tienCocInput);
  const [prevNgayTra, setPrevNgayTra] = useState(ngayTraPhong);

  if (ngayTraPhong !== prevNgayTra) {
    setPrevNgayTra(ngayTraPhong);
    setTienCocInput(isDungHanAuto && tienDatCoc ? String(tienDatCoc) : "");
  }

  // Tính toán số liệu tiêu thụ & tiền
  const dienTieuThu = Math.max(0, chiSoDienCuoi - chiSoDienDau);
  const tienDien = Math.round(dienTieuThu * (donGiaDien ?? 0) * 100) / 100;

  const nuocTieuThu = Math.max(0, chiSoNuocCuoi - chiSoNuocDau);
  const tienNuoc = Math.round(nuocTieuThu * (donGiaNuoc ?? 0) * 100) / 100;

  const tienDienNuoc = tienDien + tienNuoc;
  const tongKhauTru = tienDienNuoc + unpaidTotal + tienKhauTru;
  const net = Math.round((tienCocCoTheHoan - tongKhauTru) * 100) / 100;
  const tienCocHoanLai = net >= 0 ? net : 0;
  const tienKhTraThem = net < 0 ? Math.abs(net) : 0;

  const hinhThucThanhLy = isDungHanAuto ? "Đúng hạn" : "Trước hạn";

  const busy = pending || rejectPending;
  const finished = Boolean(state.success || rejectState.success);
  const invalidReadings = chiSoDienCuoi < chiSoDienDau || chiSoNuocCuoi < chiSoNuocDau;
  const missingRates = donGiaDien === null || donGiaNuoc === null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={triggerButtonVariant === "compact" ? styles.linkButton : styles.primaryButton} style={{ padding: triggerButtonVariant === "table" ? "6px 12px" : "8px 14px", fontSize: 12, whiteSpace: "nowrap" }}>
        {triggerButtonText || (isPendingRequest ? "Nghiệm thu & Thanh lý" : "Thanh lý hợp đồng & Trả phòng")}
      </button>
      {open && (
        <div className={dialogStyles.backdrop} onClick={(event) => {
          if (event.target === event.currentTarget && !busy) setOpen(false);
        }}>
          <section className={dialogStyles.panel} role="dialog" aria-modal="true" aria-labelledby={`liquidation-title-${maHopDong}`}>
            <header className={dialogStyles.header}>
              <div>
                <h2 id={`liquidation-title-${maHopDong}`}>Biên bản thanh lý hợp đồng &amp; Trả phòng</h2>
                <p>{tenKhach} · Phòng {maPhong} · Hợp đồng {maHopDong}</p>
              </div>
              <button type="button" className={styles.linkButton} style={{ padding: "7px 14px", fontSize: 13 }} onClick={() => setOpen(false)} disabled={busy}>Đóng</button>
            </header>
            <div className={dialogStyles.body}>
              {isPendingRequest && (
                <div className={dialogStyles.request}>
                  <div>
                    <div>Ngày trả phòng yêu cầu: <strong>{ngayTraPhongDuKien ? new Date(ngayTraPhongDuKien).toLocaleDateString("vi-VN") : "—"}</strong></div>
                    {ghiChuYeuCau && <div>Lý do: {ghiChuYeuCau}</div>}
                  </div>
                  {!showRejectForm && !finished && <button type="button" className={styles.dangerSmall} onClick={() => setShowRejectForm(true)} disabled={busy}>Từ chối yêu cầu</button>}
                </div>
              )}
              {rejectState.error && <p className={dialogStyles.error} role="alert">{rejectState.error}</p>}
              {rejectState.success && <p className={dialogStyles.success} role="status">{rejectState.success}</p>}
              {showRejectForm && !finished && (
                <form action={rejectAction} className={dialogStyles.form}>
                  <input type="hidden" name="maHopDong" value={maHopDong} />
                  <input type="hidden" name="maThanhLy" value={maThanhLy || ""} />
                  <div className={styles.formField}>
                    <label htmlFor={`reject-liquidation-${maHopDong}`}>Lý do từ chối</label>
                    <input id={`reject-liquidation-${maHopDong}`} name="lyDo" value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} required />
                  </div>
                  <div className={dialogStyles.actions}>
                    <button type="button" className={styles.resetButton} onClick={() => setShowRejectForm(false)} disabled={busy}>Hủy bỏ</button>
                    <button type="submit" className={styles.dangerSmall} disabled={busy}>{rejectPending ? "Đang xử lý..." : "Xác nhận từ chối"}</button>
                  </div>
                </form>
              )}
              <form action={formAction} className={dialogStyles.form}>
                <input type="hidden" name="maHopDong" value={maHopDong} />
                {maThanhLy && <input type="hidden" name="maThanhLy" value={maThanhLy} />}
                <input type="hidden" name="ngayTraPhong" value={ngayTraPhong} />
                <input type="hidden" name="chiSoDienCuoi" value={chiSoDienCuoi} />
                <input type="hidden" name="chiSoNuocCuoi" value={chiSoNuocCuoi} />
                <input type="hidden" name="tienCocHoanLai" value={tienCocHoanLai} />
                <input type="hidden" name="tienKhTraThem" value={tienKhTraThem} />
                <input type="hidden" name="tienCocCoTheHoan" value={tienCocCoTheHoan} />
                <input type="hidden" name="tienKhauTru" value={tienKhauTru} />
                <input type="hidden" name="lyDoKhauTru" value={lyDoKhauTru} />
                <input type="hidden" name="ghiChu" value={ghiChu} />
                {missingRates && <p className={dialogStyles.error} role="alert">Chưa có đơn giá điện, nước của hợp đồng. Vui lòng liên hệ quản trị viên để kiểm tra mức giá đã thỏa thuận.</p>}
                {state.error && <p className={dialogStyles.error} role="alert">{state.error}</p>}
                {state.success && <p className={dialogStyles.success} role="status">{state.success}</p>}
                <fieldset className={dialogStyles.fields} disabled={busy || finished || showRejectForm}>
                  <div className={dialogStyles.grid}>
                    <div className={styles.formField}>
                      <label htmlFor={`checkout-date-${maHopDong}`}>Ngày trả phòng</label>
                      <input id={`checkout-date-${maHopDong}`} type="date" value={ngayTraPhong} onChange={(event) => setNgayTraPhong(event.target.value)} required />
                    </div>
                    <div className={styles.formField}>
                      <label htmlFor={`checkout-type-${maHopDong}`}>Hình thức thanh lý</label>
                      <input id={`checkout-type-${maHopDong}`} value={hinhThucThanhLy} readOnly />
                    </div>
                  </div>
                  <div className={dialogStyles.grid}>
                    <div className={styles.formField}>
                      <label htmlFor={`deposit-original-${maHopDong}`}>Cọc ban đầu</label>
                      <input id={`deposit-original-${maHopDong}`} value={money(tienDatCoc)} readOnly />
                    </div>
                    <div className={styles.formField}>
                      <label htmlFor={`deposit-refund-${maHopDong}`}>Cọc áp dụng hoàn trả (đ)</label>
                      <input id={`deposit-refund-${maHopDong}`} type="number" min={0} max={tienDatCoc} step="any" placeholder="0" value={tienCocInput} onChange={(event) => setTienCocInput(event.target.value)} />
                    </div>
                  </div>
                  {[
                    { key: "electricity", title: "Điện (kWh)", oldValue: chiSoDienDau, newValue: chiSoDienInput, setNew: setChiSoDienInput },
                    { key: "water", title: "Nước (m³)", oldValue: chiSoNuocDau, newValue: chiSoNuocInput, setNew: setChiSoNuocInput },
                  ].map((meter) => (
                    <div key={meter.key} className={dialogStyles.summary}>
                      <strong>{meter.title}</strong>
                      <div className={dialogStyles.grid} style={{ display: "grid", marginTop: 12 }}>
                        {[
                          { key: "old", label: "Chỉ số đầu", value: meter.oldValue, editable: false, min: 0 },
                          { key: "new", label: "Chỉ số cuối", value: meter.newValue, editable: true, min: meter.oldValue },
                        ].map((field) => (
                          <div key={field.key} className={styles.formField}>
                            <label htmlFor={`${meter.key}-${field.key}-${maHopDong}`}>{field.label}</label>
                            <input id={`${meter.key}-${field.key}-${maHopDong}`} type={field.editable ? "number" : "text"} min={field.editable ? field.min : undefined} step={field.editable ? "any" : undefined} placeholder={field.editable ? "0" : undefined} value={field.value} readOnly={!field.editable} onChange={field.editable ? (event) => meter.setNew(event.target.value) : undefined} required={field.editable && meter.oldValue > 0} />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className={dialogStyles.grid}>
                    <div className={styles.formField}>
                      <label htmlFor={`deduction-${maHopDong}`}>Khấu trừ hư hại / Dọn phòng (đ)</label>
                      <input id={`deduction-${maHopDong}`} type="number" min={0} step="any" placeholder="0" value={tienKhauTruInput} onChange={(event) => setTienKhauTruInput(event.target.value)} />
                    </div>
                    <div className={styles.formField}>
                      <label htmlFor={`deduction-reason-${maHopDong}`}>Lý do khấu trừ</label>
                      <input id={`deduction-reason-${maHopDong}`} value={lyDoKhauTru} onChange={(event) => setLyDoKhauTru(event.target.value)} />
                    </div>
                  </div>
                  <dl className={dialogStyles.summary}>
                    <div><dt>Cọc áp dụng hoàn trả</dt><dd>{money(tienCocCoTheHoan)}</dd></div>
                    <div><dt>Tiền điện</dt><dd>{money(tienDien)}</dd></div>
                    <div><dt>Tiền nước</dt><dd>{money(tienNuoc)}</dd></div>
                    <div><dt>Hóa đơn còn nợ</dt><dd>{money(unpaidTotal)}</dd></div>
                    <div><dt>Khấu trừ khác</dt><dd>{money(tienKhauTru)}</dd></div>
                    <div className={dialogStyles.total}><dt>{net >= 0 ? "Hoàn lại khách" : "Khách trả thêm"}</dt><dd>{money(net >= 0 ? tienCocHoanLai : tienKhTraThem)}</dd></div>
                  </dl>
                  <div className={styles.formField}>
                    <label htmlFor={`handover-note-${maHopDong}`}>Nội dung bàn giao</label>
                    <textarea id={`handover-note-${maHopDong}`} rows={2} value={ghiChu} onChange={(event) => setGhiChu(event.target.value)} />
                  </div>
                </fieldset>
                <footer className={dialogStyles.actions}>
                  <button type="submit" className={styles.primaryButton} disabled={busy || finished || showRejectForm || invalidReadings || missingRates}>{pending ? "Đang xử lý..." : "Xác nhận thanh lý & Bàn giao phòng"}</button>
                </footer>
              </form>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
