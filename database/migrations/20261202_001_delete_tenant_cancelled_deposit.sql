-- Đã áp dụng lên Supabase ngày 02/12/2026 sau khi chủ dự án phê duyệt.
-- Cho phép giữ phiếu cọc ĐÃ HỦY sau khi xóa hồ sơ khách.
-- Không tự sửa/xóa khách, phiếu cọc hay dữ liệu thanh toán.
BEGIN;
ALTER TABLE public.giu_cho ALTER COLUMN ma_khach DROP NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
    WHERE conrelid='public.giu_cho'::regclass AND conname='giu_cho_customer_required_unless_cancelled') THEN
    ALTER TABLE public.giu_cho ADD CONSTRAINT giu_cho_customer_required_unless_cancelled
      CHECK (ma_khach IS NOT NULL OR trang_thai::text IN ('DaHuy','Đã hủy'));
  END IF;
END $$;
COMMIT;
