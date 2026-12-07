type ReviewReading = {
  ma_ky: string;
  ma_hop_dong: string | null;
  thang_nam: string | null;
  chi_so_dien_cu: string | number | null;
  chi_so_dien_moi: string | number | null;
  chi_so_nuoc_cu: string | number | null;
  chi_so_nuoc_moi: string | number | null;
  ngay_ghi_nhan: string | Date | null;
  trang_thai_duyet: string | null;
  anh_dien?: string | null;
  anh_nuoc?: string | null;
};

// Optimistic revision only: detects a changed submission without copying photo data into the form.
export function meterReviewVersion(reading: ReviewReading) {
  const number = (value: string | number | null) => value === null ? "" : String(Number(value));
  const photo = (value: string | null | undefined) => {
    let hash = 2166136261;
    for (const char of value ?? "") hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return `${value?.length ?? 0}:${hash >>> 0}`;
  };
  // PostgreSQL timestamps without an offset must produce the same revision in every browser timezone.
  const recorded = reading.ngay_ghi_nhan;
  let date = recorded;
  if (typeof recorded === "string") {
    date = recorded.replace(" ", "T");
    if (date.length === 10) date += "T00:00:00Z";
    else if (!/(Z|[+-]\d{2}(?::?\d{2})?)$/i.test(date)) date += "Z";
    else date = date.replace(/([+-]\d{2})$/, "$1:00");
  }
  const timestamp = date ? new Date(date).toISOString() : "";
  return JSON.stringify([
    reading.ma_ky, reading.ma_hop_dong,
    reading.thang_nam?.replace(/^(\d{2})\/(\d{4})$/, "$2-$1"),
    number(reading.chi_so_dien_cu), number(reading.chi_so_dien_moi),
    number(reading.chi_so_nuoc_cu), number(reading.chi_so_nuoc_moi), timestamp,
    reading.trang_thai_duyet, photo(reading.anh_dien), photo(reading.anh_nuoc),
  ]);
}
