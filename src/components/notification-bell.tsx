"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Bell } from "lucide-react";
import type { NotificationItem } from "@/app/api/notifications/route";
import styles from "./notification-bell.module.css";

function formatRelativeTime(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (minutes < 0) return date.toLocaleDateString("vi-VN");
  if (minutes < 1) return "Vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} giờ trước`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)} ngày trước`;
  return date.toLocaleDateString("vi-VN");
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const requestVersion = useRef(0);

  const visible = useCallback(() => Boolean(buttonRef.current?.getClientRects().length), []);
  const updatePosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(360, window.innerWidth - 24);
    setPos({
      top: rect.bottom + 8,
      left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)),
    });
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!visible() || document.visibilityState === "hidden") return;
    const version = ++requestVersion.current;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch("/api/notifications", { cache: "no-store", signal: controller.signal });
      if (controller.signal.aborted || version !== requestVersion.current) return;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) setItems([]);
        setError(response.status === 401 ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
          : response.status === 403 ? "Bạn chưa được phân công tòa nhà. Vui lòng liên hệ quản trị viên."
          : "Chưa thể tải thông báo. Vui lòng thử lại.");
        return;
      }
      const data = await response.json();
      if (controller.signal.aborted || version !== requestVersion.current) return;
      setItems(Array.isArray(data.items) ? data.items : []);
      setError(null);
    } catch {
      if (!controller.signal.aborted && version === requestVersion.current) {
        setError("Chưa thể tải thông báo. Vui lòng kiểm tra kết nối mạng và thử lại.");
      }
    } finally {
      if (!controller.signal.aborted && version === requestVersion.current) setLoading(false);
    }
  }, [visible]);

  useEffect(() => {
    const initialFetch = setTimeout(() => { void fetchNotifications(); }, 0);
    const interval = setInterval(() => { void fetchNotifications(); }, 30000);
    const refresh = () => { void fetchNotifications(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("resize", refresh);
    window.addEventListener("admin-notifications-refresh", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      request.current?.abort();
      clearTimeout(initialFetch);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("resize", refresh);
      window.removeEventListener("admin-notifications-refresh", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      if (!visible()) setOpen(false);
      else updatePosition();
    };
    const outside = (event: MouseEvent) => {
      const node = event.target as Node;
      if (!buttonRef.current?.contains(node) && !popoverRef.current?.contains(node)) setOpen(false);
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); buttonRef.current?.focus(); }
    };
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", keydown);
    };
  }, [open, updatePosition, visible]);

  const popover = open ? (
    <div ref={popoverRef} className={styles.popover} style={{ top: pos.top, left: pos.left }} role="dialog" aria-label="Danh sách thông báo">
      <div className={styles.popoverHeader}>
        <div>
          <h4 className={styles.headerTitle}>Thông báo</h4>
          <p className={styles.headerDescription}>{items.length} yêu cầu cần xử lý</p>
        </div>
        <button type="button" className={styles.textButton} onClick={() => { setOpen(false); buttonRef.current?.focus(); }}>Đóng</button>
      </div>
      <div className={styles.itemList}>
        {error && <div className={styles.emptyBox} role="alert">
          <p>{error}</p>
          <button type="button" className={styles.textButton} onClick={() => void fetchNotifications()}>Thử lại</button>
          {error.includes("đăng nhập") && <p><Link href="/login">Đăng nhập lại</Link></p>}
        </div>}
        {loading ? <div className={styles.emptyBox} role="status">Đang tải thông báo...</div>
          : !items.length && !error ? <div className={styles.emptyBox}>Không có yêu cầu cần xử lý.</div>
          : items.map(item => (
            <Link key={item.id} href={item.link} className={styles.itemRow} onClick={() => setOpen(false)}>
              <div className={styles.itemTop}>
                <span className={styles.itemTitle}>{item.title}</span>
                <span className={styles.itemTime}>{formatRelativeTime(item.time)}</span>
              </div>
              <div className={styles.itemDesc}>{item.description}</div>
            </Link>
          ))}
      </div>
    </div>
  ) : null;

  return (
    <div className={styles.bellContainer}>
      <button ref={buttonRef} type="button" className={`${styles.bellButton} ${open ? styles.bellActive : ""}`}
        title="Thông báo" aria-label={`Thông báo, ${items.length} yêu cầu cần xử lý`} aria-expanded={open} aria-haspopup="dialog"
        onClick={() => { if (!open) { updatePosition(); void fetchNotifications(); } setOpen(!open); }}>
        <Bell size={17} />
        {items.length > 0 && <span className={styles.badge}>{items.length > 99 ? "99+" : items.length}</span>}
      </button>
      {popover && typeof document !== "undefined" ? createPortal(popover, document.body) : null}
    </div>
  );
}
