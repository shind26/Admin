import { messagingRequest } from "@/lib/messaging-http";

export async function POST(request: Request, { params }: { params: Promise<{ threadId: string }> }) {
  return messagingRequest(request, "read", (await params).threadId);
}
