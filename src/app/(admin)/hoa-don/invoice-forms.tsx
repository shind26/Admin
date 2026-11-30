"use client";

import { useState } from "react";
import { useSafeActionState } from "@/components/use-safe-action-state";
import { LoaderCircle } from "lucide-react";
import {
  createInvoice,
  deleteInvoice,
  type InvoiceFormState,
} from "./actions";
import type { ContractOption } from "@/lib/queries";
import styles from "@/components/business.module.css";

const initialState: InvoiceFormState = { error: null, success: null };

function today() {
  return new Date().toISOString().slice(0, 10);
}

function inDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function InvoiceForm({
  contracts,
  issue,
}: {
  contracts: ContractOption[];
  issue?: { maSuCo: string; description: string };
}) {
  const [state, formAction, pending] = useSafeActionState(createInvoice, initialState);
  const [loaiPhatSinh, setLoaiPhatSinh] = useState("BoiThuong");

  return (
    <form action={formAction} className={styles.formGrid}>
      {issue && <input type="hidden" name="maSuCo" value={issue.maSuCo} />}
      <div className={`${styles.formField} ${styles.formFieldWide}`}>
        <label htmlFor="maHopDong">Hợp đồng / Phòng thuê</label>
        <select
          id="maHopDong"
          name="maHopDong"
          defaultValue={issue && contracts.length === 1 ? contracts[0].ma_hop_dong : ""}
          required
        >
          <option value="">-- Chọn phòng / hợp đồng --</option>
          {contracts.map((contract) => (
            <option key={contract.ma_hop_dong} value={contract.ma_hop_dong}>
              Phòng {contract.ma_phong} — {contract.ten_khach} ({contract.ma_hop_dong})
            </option>
          ))}
        </select>
      </div>

      {issue ? <input type="hidden" name="loaiPhatSinh" value="BoiThuong" /> : <div className={styles.formField}>
        <label htmlFor="loaiPhatSinh">Phân loại phát sinh</label>
        <select
          id="loaiPhatSinh"
          name="loaiPhatSinh"
          value={loaiPhatSinh}
          onChange={(e) => setLoaiPhatSinh(e.target.value)}
        >
          <option value="BoiThuong">Bồi thường / Sửa chữa tài sản</option>
          <option value="DichVuThem">Dịch vụ phát sinh ngoài gói</option>
          <option value="TienPhongLe">Tiền phòng lẻ ngày</option>
          <option value="PhatViPham">Phạt vi phạm nội quy</option>
          <option value="Khac">Khoản thu phát sinh khác</option>
        </select>
      </div>}

      <div className={styles.formField}>
        <label htmlFor="tenKhoanThu">Tên khoản thu / Diễn giải</label>
        <input
          id="tenKhoanThu"
          name="tenKhoanThu"
          type="text"
          placeholder="Ví dụ: Bồi thường vỡ gương, Thuê thêm nệm..."
          defaultValue={issue ? `Chi phí sửa chữa: ${issue.description}` : undefined}
          required
        />
      </div>

      <div className={styles.formField}>
        <label htmlFor="soTien">{issue ? "Khách cần thanh toán (đ)" : "Số tiền phát sinh (đ)"}</label>
        <input
          id="soTien"
          name="soTien"
          type="number"
          step={issue ? "1" : "1000"}
          min={issue ? "1" : "1000"}
          max={issue ? "9999999999" : undefined}
          placeholder="200.000"
          required
        />
      </div>

      <div className={styles.formField}>
        <label htmlFor="ngayLap">Ngày lập</label>
        <input
          id="ngayLap"
          name="ngayLap"
          type="date"
          defaultValue={today()}
        />
      </div>

      <div className={styles.formField}>
        <label htmlFor="hanDongTien">Hạn đóng tiền</label>
        <input
          id="hanDongTien"
          name="hanDongTien"
          type="date"
          defaultValue={inDays(5)}
          required
        />
      </div>

      {state.error && (
        <p className={`${styles.formMessage} ${styles.formError}`} role="alert">
          {state.error}
        </p>
      )}
      {state.success && (
        <p
          className={`${styles.formMessage} ${styles.formSuccess}`}
          role="status"
        >
          {state.success}
        </p>
      )}

      <div className={styles.formActions}>
        <button
          className={styles.primaryButton}
          type="submit"
          disabled={pending || Boolean(issue && state.success)}
        >
          {pending ? (
            <>
              <LoaderCircle size={15} className={styles.spinner} /> Đang lưu...
            </>
          ) : (
            "Tạo hóa đơn phát sinh"
          )}
        </button>
      </div>
    </form>
  );
}

export function DeleteInvoiceButton({ maHoaDon }: { maHoaDon: string }) {
  const [state, formAction, pending] = useSafeActionState(
    deleteInvoice,
    initialState,
  );

  return (
    <span className={styles.rowAction}>
      <form
        action={formAction}
        onSubmit={(event) => {
          if (!window.confirm(`Bạn có chắc muốn xóa hóa đơn ${maHoaDon}?`))
            event.preventDefault();
        }}
      >
        <input type="hidden" name="maHoaDon" value={maHoaDon} />
        <button className={styles.dangerSmall} type="submit" disabled={pending}>
          Xóa
        </button>
      </form>
      {state.error && <span className={styles.rowError}>{state.error}</span>}
    </span>
  );
}
