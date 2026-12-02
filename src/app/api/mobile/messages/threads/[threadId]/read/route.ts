import { mobileMessagingRequest } from "@/lib/mobile-messaging-http";
export async function POST(request: Request, context: { params: Promise<{ threadId: string }> }) { return mobileMessagingRequest(request, "read", (await context.params).threadId); }
