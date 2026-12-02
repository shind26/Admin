import { Suspense } from "react";
import { AdminShell } from "@/components/admin-shell";
import { AdminPageSkeleton } from "@/components/admin-skeleton";
import { requireAccount } from "@/lib/session";
import { messagingEnabled } from "@/lib/messaging";
import { MessagingWorkspace } from "./workspace";

async function MessagesContent() {
  const account = await requireAccount();
  return <AdminShell active="messages">
    <MessagingWorkspace actorId={account.ma_tai_khoan} available={messagingEnabled()} />
  </AdminShell>;
}
export default function MessagesPage() {
  return <Suspense fallback={<AdminPageSkeleton />}><MessagesContent /></Suspense>;
}
