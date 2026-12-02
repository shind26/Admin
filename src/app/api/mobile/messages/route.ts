import { mobileMessagingRequest } from "@/lib/mobile-messaging-http";
export async function GET(request: Request) { return mobileMessagingRequest(request, "inbox"); }
export async function POST(request: Request) { return mobileMessagingRequest(request, "open"); }
