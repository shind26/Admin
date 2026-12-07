import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import {
  LayoutDashboard,
  Building2,
  Users,
  FileText,
  Zap,
  Wrench,
  LogOut,
  DoorOpen,
  KeyRound,
  ShieldCheck,
  Receipt,
  MessageSquare,
} from "lucide-react";
import { requireAccount } from "@/lib/session";
import { logout } from "@/app/login/actions";
import { NotificationBell } from "./notification-bell";
import { AdminShellLayout } from "./admin-shell-layout";
import styles from "./admin-shell.module.css";

const menuGroups = [
  {
    label: "VẬN HÀNH CHÍNH",
    items: [
      { href: "/", label: "Tổng quan", icon: LayoutDashboard, match: "home" as const },
      {
        href: "/phong",
        label: "Phòng",
        icon: DoorOpen,
        match: "room" as const,
      },
      {
        href: "/hop-dong",
        label: "Hợp đồng",
        icon: Building2,
        match: "contract" as const,
      },
      {
        href: "/hoa-don",
        label: "Hóa đơn",
        icon: FileText,
        match: "invoice" as const,
      },
      {
        href: "/phieu-thu",
        label: "Phiếu thu",
        icon: FileText,
        match: "receipt" as const,
      },
      {
        href: "/khach-thue",
        label: "Khách thuê & Tạm trú",
        icon: Users,
        match: "tenant" as const,
      },
    ],
  },
  {
    label: "TIỆN ÍCH & KỸ THUẬT",
    items: [
      {
        href: "/tin-nhan",
        label: "Tin nhắn",
        icon: MessageSquare,
        match: "messages" as const,
      },
      {
        href: "/dien-nuoc",
        label: "Điện nước & Công tơ",
        icon: Zap,
        match: "meter" as const,
      },
      {
        href: "/su-co",
        label: "Sự cố & Sửa chữa",
        icon: Wrench,
        match: "maintenance" as const,
      },
      {
        href: "/dich-vu",
        label: "Cài đặt dịch vụ",
        icon: Receipt,
        match: "service" as const,
      },
      {
        href: "/doi-mat-khau",
        label: "Đổi mật khẩu",
        icon: KeyRound,
        match: "password" as const,
      },
    ],
  },
];

/** Nhóm chỉ dành cho chủ trọ (Admin): quản lý tài khoản nhân viên. */
const adminOnlyGroup = {
  label: "QUẢN TRỊ HỆ THỐNG",
  items: [
    {
      href: "/tai-khoan",
      label: "Quản lý tài khoản",
      icon: ShieldCheck,
      match: "account" as const,
    },
  ],
};

/** Menu điều hướng; nhóm quản trị hệ thống chỉ hiện với chủ trọ (Admin). */
async function SidebarNav({ active }: { active: ActiveKey }) {
  const account = await requireAccount();
  const groups =
    account.vai_tro === "Admin" ? [...menuGroups, adminOnlyGroup] : menuGroups;

  return (
    <nav className={styles.nav}>
      {groups.map((group) => (
        <div key={group.label} className={styles.groupBlock}>
          <span className={styles.menuLabel}>{group.label}</span>
          <div className={styles.groupItems}>
            {group.items.map((item) => {
              const isActive = item.match === active;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={isActive ? styles.navActive : styles.navLink}
                >
                  <item.icon size={15} className={styles.navIcon} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

async function SidebarUser() {
  const account = await requireAccount();
  const displayName =
    account.ho_ten || account.ten_dang_nhap || account.ma_tai_khoan;
  const roleLabel = account.vai_tro === "Admin" ? "Chủ cơ sở" : "Quản lý";

  return (
    <div className={styles.userBox}>
      <span className={styles.userAvatar}>
        {displayName.slice(0, 1).toUpperCase()}
        <i className={styles.userDot} aria-hidden="true" />
      </span>
      <div className={styles.userMeta}>
        <div className={styles.userName} title={displayName}>
          {displayName}
        </div>
        <div className={styles.userRole}>
          {roleLabel} {account.co_so_van_hanh ? `  ${account.co_so_van_hanh}` : ""}
        </div>
      </div>
      <form action={logout} className={styles.logoutForm}>
        <button
          type="submit"
          className={styles.sidebarLogoutBtn}
          title="Đăng xuất"
          aria-label="Đăng xuất"
        >
          <LogOut size={14} />
        </button>
      </form>
    </div>
  );
}

async function AccountNotifications() {
  const account = await requireAccount();
  return <NotificationBell key={`${account.ma_tai_khoan}:${account.vai_tro}:${account.co_so_van_hanh ?? ""}`} />;
}

export function AdminShell({
  active,
  children,
}: {
  active: ActiveKey;
  children: ReactNode;
}) {
  return (
    <AdminShellLayout
      bellContent={<Suspense fallback={null}><AccountNotifications /></Suspense>}
      sidebarContent={
        <Suspense
          fallback={
            <div className={`${styles.navSkeleton} noPrint`} aria-busy="true" />
          }
        >
          <SidebarNav active={active} />
        </Suspense>
      }
      userContent={
        <Suspense fallback={null}>
          <SidebarUser />
        </Suspense>
      }
    >
      {children}
    </AdminShellLayout>
  );
}

export type ActiveKey =
  | "home"
  | "room"
  | "contract"
  | "invoice"
  | "receipt"
  | "tenant"
  | "meter"
  | "maintenance"
  | "service"
  | "password"
  | "account"
  | "messages";
