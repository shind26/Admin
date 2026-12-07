import { contractStatus } from "./business-status";

type ContractValues = {
  ma_hop_dong: string; ma_phong: string | null; ma_khach_dai_dien?: string | null;
  ngay_bd: string | null; ngay_kt: string | null; ngay_ky?: string | null;
  tien_dat_coc: string | number | null; gia_thue_thoa_thuan: string | number | null;
  chu_ky_thu_tien: number | null; trang_thai: string | null;
};

export class ContractWriteConflict extends Error {}

/** Captured when opening the form, never rebuilt from edited input values. */
export function contractEditSnapshot(row: ContractValues): string {
  const day = (v: string | null | undefined) => v?.slice(0, 10) ?? "";
  const amount = (v: string | number | null) => v === null ? "" : String(Number(v));
  return JSON.stringify([
    row.ma_hop_dong, row.ma_phong ?? "", row.ma_khach_dai_dien ?? "",
    day(row.ngay_bd), day(row.ngay_kt), day(row.ngay_ky),
    amount(row.tien_dat_coc), amount(row.gia_thue_thoa_thuan), row.chu_ky_thu_tien,
    contractStatus(row.trang_thai ?? ""),
  ]);
}

export function assertContractUnchanged(snapshot: string, current: ContractValues) {
  if (!snapshot || snapshot !== contractEditSnapshot(current)) {
    throw new ContractWriteConflict("Hợp đồng đã thay đổi từ khi bạn mở form. Vui lòng đóng phần sửa và tải lại trang trước khi lưu.");
  }
}

export function assertTransferStillPending(currentRoom: string | null, oldRoom: string, newRoom: string,
  request?: { ma_hop_dong_ht: string; ma_phong_cu: string; ma_phong_moi: string; trang_thai_tien_do: string }, contractId?: string) {
  if (!currentRoom || currentRoom !== oldRoom || oldRoom === newRoom) {
    throw new ContractWriteConflict("Phòng hiện tại đã thay đổi. Vui lòng tải lại hợp đồng trước khi duyệt chuyển phòng.");
  }
  if (request && (request.ma_hop_dong_ht !== contractId || request.ma_phong_cu !== oldRoom || request.ma_phong_moi !== newRoom)) {
    throw new ContractWriteConflict("Thông tin chuyển phòng đã thay đổi. Vui lòng tải lại yêu cầu.");
  }
  if (request && ["Đã duyệt", "DA_DUYET", "Hoàn tất", "Từ chối", "Đã hủy"].includes(request.trang_thai_tien_do)) {
    throw new ContractWriteConflict("Yêu cầu này đã được xử lý. Vui lòng tải lại danh sách.");
  }
}
