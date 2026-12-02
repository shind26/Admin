import { mobileMessagingSession } from "@/lib/mobile-messaging-http";
export async function POST(request: Request) { return mobileMessagingSession(request); }
