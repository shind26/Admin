import { messagingRequest } from "@/lib/messaging-http";

export async function GET(request: Request) { return messagingRequest(request, "inbox"); }
export async function POST(request: Request) { return messagingRequest(request, "open"); }
