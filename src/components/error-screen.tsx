"use client";

import styles from "./error-screen.module.css";

export function ErrorScreen({ notFound = false, onRetry }: { notFound?: boolean; onRetry?: () => void }) {
  return (
    <main className={styles.screen}>
      <section className={styles.card} aria-labelledby="error-title">
        <h1 id="error-title">{notFound ? "Không tìm thấy trang" : "Chưa thể hiển thị trang này"}</h1>
        <p role={notFound ? undefined : "alert"}>
          {notFound
            ? "Trang bạn tìm có thể đã được chuyển hoặc không còn tồn tại. Bạn có thể về trang chủ để tiếp tục."
            : "Hệ thống đang tạm gián đoạn. Vui lòng thử lại. Nếu vẫn không được, hãy liên hệ người quản trị để được hỗ trợ."}
        </p>
        <div className={styles.actions}>
          {!notFound && <button type="button" onClick={onRetry ?? (() => window.location.reload())}>Thử lại</button>}
          {/* Cần tải lại toàn bộ ứng dụng để phục hồi cả lỗi ở layout gốc. */}
          {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
          <button type="button" className={styles.secondary} onClick={() => window.location.assign("/")}>Về trang chủ</button>
        </div>
      </section>
    </main>
  );
}
