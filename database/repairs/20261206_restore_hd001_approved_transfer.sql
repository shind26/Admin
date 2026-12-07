-- MANUAL ONLY. Do not run automatically or as part of deployment.
-- Applied with the owner's approval on 2026-12-06; verified deposit and ledgers unchanged.
-- Requires the project owner's explicit approval to apply the move NOW.
-- The approved request is scheduled for 2027-01-01, which is still in the future.
-- Restore only HD001 -> P303 at the saved approved rent. Do not add deposit again.
BEGIN;

DO $repair$
DECLARE
  current_room text;
  current_rent numeric;
  current_deposit numeric;
  approved_rent numeric;
BEGIN
  SELECT ma_phong, gia_thue_thoa_thuan, tien_dat_coc
  INTO current_room, current_rent, current_deposit
  FROM public.hop_dong WHERE ma_hop_dong = 'HD001' FOR UPDATE;

  IF NOT FOUND OR current_room IS NULL OR current_room NOT IN ('P105', 'P303')
      OR current_rent IS NULL OR current_rent NOT IN (3400000, 4200000)
      OR current_deposit IS DISTINCT FROM 4200000::numeric THEN
    RAISE EXCEPTION 'Contract changed; recheck before applying this repair';
  END IF;

  PERFORM 1 FROM public.yeu_cau_chuyen_phong
  WHERE ma_yeu_cau = 'YCCP_46787735' AND ma_hop_dong_ht = 'HD001'
    AND ma_phong_cu = 'P105' AND ma_phong_moi = 'P303'
    AND trang_thai_tien_do = 'Đã duyệt' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Approved request changed'; END IF;

  SELECT gia_thue_moi INTO approved_rent
  FROM public.phu_luc_hop_dong
  WHERE ma_phu_luc = 'PL9D37A014' AND ma_hop_dong = 'HD001'
    AND ma_phong_moi = 'P303' AND trang_thai = 'Đã duyệt'
    AND ngay_lap = DATE '2027-01-01' FOR UPDATE;
  IF NOT FOUND OR approved_rent IS DISTINCT FROM 4200000::numeric THEN
    RAISE EXCEPTION 'Approved annex changed';
  END IF;

  PERFORM 1 FROM public.phong WHERE ma_phong = 'P105' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Previous room missing'; END IF;
  PERFORM 1 FROM public.phong WHERE ma_phong = 'P303' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Destination room missing'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.hop_dong
    WHERE ma_phong IN ('P105', 'P303') AND ma_hop_dong <> 'HD001'
      AND trang_thai::text IN ('Còn hạn', 'Đang thuê', 'HieuLuc')
  ) THEN RAISE EXCEPTION 'Rooms have another active contract'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.giu_cho WHERE ma_phong = 'P303' AND (
      trang_thai::text IN ('Đã thanh toán', 'DaDatCoc', 'DangGiu')
      OR (trang_thai::text = 'ChoThanhToan' AND expires_at > NOW())
    )
  ) THEN RAISE EXCEPTION 'Destination room has an active reservation'; END IF;

  UPDATE public.hop_dong
  SET ma_phong = 'P303', gia_thue_thoa_thuan = approved_rent
  WHERE ma_hop_dong = 'HD001';
  UPDATE public.phong SET trang_thai = 'Trống' WHERE ma_phong = 'P105';
  UPDATE public.phong SET trang_thai = 'Đang thuê' WHERE ma_phong = 'P303';
END
$repair$;

COMMIT;
