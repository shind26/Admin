import { mobileMessagingRequest } from "@/lib/mobile-messaging-http";
export async function GET(request: Request) { return mobileMessagingRequest(request, "contacts"); }
