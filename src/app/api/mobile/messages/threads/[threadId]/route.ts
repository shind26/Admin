import { mobileMessagingRequest } from "@/lib/mobile-messaging-http";
type Context = { params: Promise<{ threadId: string }> };
export async function GET(request: Request, context: Context) { return mobileMessagingRequest(request, "history", (await context.params).threadId); }
export async function POST(request: Request, context: Context) { return mobileMessagingRequest(request, "send", (await context.params).threadId); }
