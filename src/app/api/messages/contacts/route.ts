import { messagingRequest } from "@/lib/messaging-http";

export async function GET(request: Request) { return messagingRequest(request, "contacts"); }
