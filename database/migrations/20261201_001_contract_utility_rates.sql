-- Đã được chủ dự án phê duyệt và áp dụng lên Supabase ngày 01/12/2026.
-- Chạy ở môi trường khác vẫn cần được chủ dự án duyệt trước.
-- Chỉ lưu đơn giá đã thỏa thuận, không cập nhật hóa đơn/kỳ chỉ số/bảng dịch vụ.
-- Giữ CONTRACT_RATES_ENABLED=false cho đến khi migration được duyệt và chạy xong.
BEGIN;

ALTER TABLE public.hop_dong
  ADD COLUMN IF NOT EXISTS don_gia_dien numeric(12,2),
  ADD COLUMN IF NOT EXISTS don_gia_nuoc numeric(12,2);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.hop_dong'::regclass AND conname='hop_dong_utility_rates_valid') THEN
    ALTER TABLE public.hop_dong ADD CONSTRAINT hop_dong_utility_rates_valid CHECK (
      (don_gia_dien IS NULL AND don_gia_nuoc IS NULL) OR
      (don_gia_dien IS NOT NULL AND don_gia_nuoc IS NOT NULL
        AND don_gia_dien >= 0 AND don_gia_dien < 'Infinity'::numeric
        AND don_gia_nuoc >= 0 AND don_gia_nuoc < 'Infinity'::numeric)
    );
  END IF;

  -- Hai hợp đồng đầu có đơn giá trong lịch sử; hai hợp đồng sau được chủ dự án
  -- xác nhận cùng mức 3.500 đ/kWh và 20.000 đ/m³ ngày 01/12/2026.
  IF (SELECT count(*) FROM public.hop_dong WHERE ma_hop_dong IN ('HD001','HD_GH01','HD83D2F279','HDEFED743F')) <> 4 THEN
    RAISE EXCEPTION 'Danh sách hợp đồng đã thay đổi. Cần kiểm tra lại trước khi chốt giá.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.hop_dong WHERE ma_hop_dong IN ('HD001','HD_GH01','HD83D2F279','HDEFED743F')
      AND ((don_gia_dien IS NOT NULL AND don_gia_dien <> 3500)
        OR (don_gia_nuoc IS NOT NULL AND don_gia_nuoc <> 20000))
  ) THEN
    RAISE EXCEPTION 'Hợp đồng đã có giá khác. Không tự động ghi đè giá đã lưu.';
  END IF;
END $$;

UPDATE public.hop_dong SET don_gia_dien=3500, don_gia_nuoc=20000
WHERE ma_hop_dong IN ('HD001','HD_GH01','HD83D2F279','HDEFED743F')
  AND don_gia_dien IS NULL AND don_gia_nuoc IS NULL;

COMMIT;
