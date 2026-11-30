"use client";

import { useEffect, useState } from "react";

import { exportElementToPdf } from "@/lib/export-pdf";
import styles from "./contract-detail.module.css";

/**
 * Thanh công cụ xuất hợp đồng:
 * - "Xem bản in": Bật/tắt bản xem trước A4 trực quan ngay trên trang.
 * - "In hợp đồng": Gọi hộp thoại in của hệ thống (chỉ in nội dung hợp đồng, ẩn toàn bộ admin shell).
 * - "Tải PDF": Tự động kết xuất và tải về tệp PDF chuẩn nét cao.
 */
export function ContractPrintBar({
  children,
  maHopDong,
}: {
  children: React.ReactNode;
  maHopDong?: string;
}) {
  const [showPreview, setShowPreview] = useState(false);
  const [pendingPrint, setPendingPrint] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Chỉ in sau khi state đã commit và trình duyệt đã layout xong
  useEffect(() => {
    if (!pendingPrint) return;
    const timer = setTimeout(() => {
      window.print();
      setPendingPrint(false);
    }, 150);
    return () => clearTimeout(timer);
  }, [pendingPrint]);

  const handlePrint = () => {
    // Nếu chưa mở preview, mở preview để DOM layout chuẩn rồi in
    setShowPreview(true);
    setPendingPrint(true);
  };

  const handleDownloadPdf = async () => {
    try {
      setIsExporting(true);
      setExportError(null);
      setExportSuccess(false);
      // Mở preview nếu đang đóng để DOM được render vào layout cho html2canvas
      if (!showPreview) {
        setShowPreview(true);
        await new Promise((r) => setTimeout(r, 200));
      }

      const fileName = `HopDong_${maHopDong || "thue_phong"}`;
      await exportElementToPdf("contract-print-doc", fileName);
      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 3000);
    } catch (err) {
      console.error("Lỗi khi tạo PDF:", err);
      // Thông báo người dùng cách thay thế bằng In của trình duyệt nếu cần
      setExportError(
        "Không thể tự động xuất PDF trên trình duyệt này. Vui lòng bấm nút 'In hợp đồng' và chọn 'Lưu dưới dạng PDF'."
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <div className={`${styles.printBar} noPrint`}>
        <button
          type="button"
          className={styles.printButton}
          onClick={() => setShowPreview((value) => !value)}
        >
          {showPreview ? "Thu gọn bản in" : "Xem bản in trước"}
        </button>

        <button
          type="button"
          className={`${styles.printButton} ${styles.printButtonPrimary}`}
          onClick={handlePrint}
          title="In tài liệu hợp đồng hoặc chọn Lưu dưới dạng PDF của trình duyệt"
        >
          In hợp đồng
        </button>

        <button
          type="button"
          className={`${styles.printButton} ${styles.printButtonPdf}`}
          onClick={handleDownloadPdf}
          disabled={isExporting}
          title="Tải trực tiếp tệp PDF về máy"
        >
          {isExporting ? (
            <>
              Đang tạo PDF...
            </>
          ) : exportSuccess ? (
            <>
              Đã tải xong PDF
            </>
          ) : (
            <>
              Tải PDF
            </>
          )}
        </button>
      </div>

      {exportError && <p role="alert" className="noPrint" style={{ color: "var(--status-danger-text)", margin: "12px 0", lineHeight: 1.6 }}>{exportError}</p>}
      <div
        id="contract-print-container"
        className={`${styles.previewContainer} ${
          showPreview ? styles.previewOpen : styles.previewClosed
        }`}
      >
        <div className="noPrint" style={{ marginBottom: 10, display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className={styles.printButton}
            onClick={() => setShowPreview(false)}
          >
            Đóng bản in
          </button>
        </div>
        <div className={styles.previewCard}>{children}</div>
      </div>
    </>
  );
}
