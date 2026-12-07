"use client";

import { useSafeActionState } from "@/components/use-safe-action-state";
import { LoaderCircle } from "lucide-react";
import {
  createStay,
  deleteStay,
  approveStay,
  type StayFormState,
} from "./actions";
import type { ContractOption } from "@/lib/queries";
import styles from "@/components/business.module.css";

const STAY_STATUSES = ["Chờ duyệt", "Đã duyệt", "Hết hạn", "Từ chối"];
const initialState: StayFormState = { error: null, success: null };

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function StayForm({ contracts }: { contracts: ContractOption[] }) {
  const [state, formAction, pending] = useSafeActionState(createStay, initialState);
  const mode = "create";

  return (
    <form action={formAction} className={styles.formGrid}>
      <div className={styles.formField}>
        <label htmlFor={`maHopDong-${mode}`}>Hợp đồng</label>
        <select
          id={`maHopDong-${mode}`}
          name="maHopDong"
          defaultValue=""
          required
        >
          <option value="">-- Chọn hợp đồng --</option>
          {contracts.map((contract) => (
            <option key={contract.ma_hop_dong} value={contract.ma_hop_dong}>
              {contract.ma_phong} - {contract.ten_khach}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.formField}>
        <label htmlFor={`hoTenKhachNgoai-${mode}`}>Tên khách ngoài</label>
        <input
          id={`hoTenKhachNgoai-${mode}`}
          name="hoTenKhachNgoai"
          defaultValue=""
          required
          maxLength={150}
        />
      </div>

      <div className={styles.formField}>
        <label htmlFor={`cccdKhachNgoai-${mode}`}>CCCD khách ngoài</label>
        <input
          id={`cccdKhachNgoai-${mode}`}
          name="cccdKhachNgoai"
          defaultValue=""
          required
          maxLength={20}
        />
      </div>

      <div className={styles.formField}>
        <label htmlFor={`tuNgay-${mode}`}>Từ ngày</label>
        <input
          id={`tuNgay-${mode}`}
          name="tuNgay"
          type="date"
          defaultValue={today()}
          required
        />
      </div>

      <div className={styles.formField}>
        <label htmlFor={`denNgay-${mode}`}>Đến ngày</label>
        <input
          id={`denNgay-${mode}`}
          name="denNgay"
          type="date"
          defaultValue={today()}
          required
        />
      </div>

      <div className={styles.formField}>
        <label htmlFor={`trangThai-${mode}`}>Trạng thái</label>
        <select
          id={`trangThai-${mode}`}
          name="trangThai"
          defaultValue="Chờ duyệt"
        >
          {STAY_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </div>

      <label className={styles.checkboxField} htmlFor={`camKetAnNinh-${mode}`}>
        <input
          id={`camKetAnNinh-${mode}`}
          name="camKetAnNinh"
          type="checkbox"
          defaultChecked={false}
        />
        Khách đã cam kết an ninh
      </label>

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
          disabled={pending}
        >
          {pending ? (
            <>
              <LoaderCircle size={15} className={styles.spinner} /> Đang lưu...
            </>
          ) : (
            "Đăng ký khách qua đêm"
          )}
        </button>
      </div>
    </form>
  );
}

export function DeleteStayButton({
  maDangKy,
  hoTen,
}: {
  maDangKy: string;
  hoTen: string;
}) {
  const [state, formAction, pending] = useSafeActionState(deleteStay, initialState);

  return (
    <span className={styles.rowAction}>
      <form
        action={formAction}
        onSubmit={(event) => {
          if (!window.confirm(`Bạn có chắc muốn xóa đăng ký của ${hoTen}?`))
            event.preventDefault();
        }}
      >
        <input type="hidden" name="maDangKy" value={maDangKy} />
        <button className={styles.dangerSmall} type="submit" disabled={pending}>
          Xóa
        </button>
      </form>
      {state.error && <span className={styles.rowError}>{state.error}</span>}
    </span>
  );
}

export function ApproveStayButton({ maDangKy }: { maDangKy: string }) {
  const [state, formAction, pending] = useSafeActionState(approveStay, initialState);

  return (
    <span className={styles.rowAction}>
      <form action={formAction}>
        <input type="hidden" name="maDangKy" value={maDangKy} />
        <button className={styles.linkButton} type="submit" disabled={pending || !!state.success}>
          {pending ? "Đang duyệt..." : state.success ? "Đã duyệt" : "Duyệt"}
        </button>
      </form>
      {state.error && <span role="alert" className={styles.rowError}>{state.error}</span>}
    </span>
  );
}
