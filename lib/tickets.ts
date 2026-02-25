import fs from "fs";
import path from "path";

export interface TicketBase {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  note: string;
}

export interface RateTicket extends TicketBase {
  type: "rate";
  rate: number;
}

export interface FixedTicket extends TicketBase {
  type: "fixed";
  buyPrice: number;
}

export interface DegreeTicket extends TicketBase {
  type: "degree";
  degrees: Record<string, number>;
}

export interface NgTicket extends TicketBase {
  type: "ng";
}

export type Ticket =
  | RateTicket
  | FixedTicket
  | DegreeTicket
  | NgTicket;

interface TicketData {
  tickets: Ticket[];
}

let cached: Ticket[] | null = null;

export function loadTickets(): Ticket[] {
  if (cached) return cached;
  const filePath = path.join(process.cwd(), "data", "tickets.json");
  const raw = fs.readFileSync(filePath, "utf-8");
  const data: TicketData = JSON.parse(raw);
  cached = data.tickets;
  return cached;
}
