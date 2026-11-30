"use client";

import { ErrorScreen } from "@/components/error-screen";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return <html lang="vi"><body style={{ margin: 0 }}><ErrorScreen onRetry={retry} /></body></html>;
}
