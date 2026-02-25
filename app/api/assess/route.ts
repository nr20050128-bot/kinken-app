import { NextRequest, NextResponse } from "next/server";
import { parseQuery } from "@/lib/parser";
import { formatResponse } from "@/lib/formatResponse";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const message: string = body.message;
  const lastTicket: string = body.lastTicket || "";

  if (!message || typeof message !== "string") {
    return NextResponse.json(
      { error: "message is required" },
      { status: 400 }
    );
  }

  const result = parseQuery(message.trim(), lastTicket);
  const reply = formatResponse(result);

  // Return the matched ticket name for context tracking
  let matchedTicket = "";
  if (result.type === "result") {
    matchedTicket = result.ticketName;
  } else if (result.type === "need_info") {
    matchedTicket = result.ticketName;
  } else if (result.type === "not_buyable") {
    matchedTicket = result.ticketName;
  }

  return NextResponse.json({ reply, matchedTicket });
}
