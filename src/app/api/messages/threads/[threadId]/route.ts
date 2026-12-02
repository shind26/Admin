import { messagingRequest } from "@/lib/messaging-http";

type Context = { params: Promise<{ threadId: string }> };
export async function GET(request: Request, { params }: Context) { return messagingRequest(request, "history", (await params).threadId); }
export async function POST(request: Request, { params }: Context) { return messagingRequest(request, "send", (await params).threadId); }
