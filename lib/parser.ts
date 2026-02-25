import {
  loadTickets,
  Ticket,
  RateTicket,
  FixedTicket,
  DegreeTicket,
} from "./tickets";

/* ─── Result types ─── */

export interface AssessmentResult {
  type: "result";
  ticketName: string;
  quantity: number;
  unitBuyPrice: number;
  totalBuyPrice: number;
  basis: string;     // 根拠
  formula: string;   // 計算式（空ならスキップ）
  note: string;
  needsTeam: boolean;
}

export interface NotBuyableResult {
  type: "not_buyable";
  ticketName: string;
  note: string;
}

export interface NeedInfoResult {
  type: "need_info";
  ticketName: string;
  message: string;
}

export interface CandidatesResult {
  type: "candidates";
  candidates: string[];
  followUp: string;
}

export interface NotFoundResult {
  type: "not_found";
  message: string;
}

export type ParseResult =
  | AssessmentResult
  | NotBuyableResult
  | NeedInfoResult
  | CandidatesResult
  | NotFoundResult;

/* ─── Normalization ─── */

export function normalizeJa(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[ｘＸ]/g, "x")
    .replace(/×/g, "x")
    .replace(/\s+/g, " ")
    .trim();
}

/* ─── Number parsing ─── */

function parseJapaneseAmount(text: string): number | null {
  // Remove commas and yen sign
  let s = text.replace(/,/g, "").replace(/円/g, "").trim();

  if (/^\d+$/.test(s)) return parseInt(s, 10);

  // 1万, 10万, 1万5千
  const manMatch = s.match(/^(\d+)\s*万\s*(?:(\d+)\s*千)?$/);
  if (manMatch) {
    let val = parseInt(manMatch[1], 10) * 10000;
    if (manMatch[2]) val += parseInt(manMatch[2], 10) * 1000;
    return val;
  }

  // 5千
  const senMatch = s.match(/^(\d+)\s*千$/);
  if (senMatch) return parseInt(senMatch[1], 10) * 1000;

  return null;
}

/* ─── Extractors ─── */

function extractQuantity(text: string): number {
  const patterns = [
    /[×xX]\s*(\d+)/,
    /(\d+)\s*枚/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return parseInt(m[1], 10);
  }
  return 1;
}

function extractDegree(text: string): number | null {
  const m = text.match(/(\d+)\s*度/);
  return m ? parseInt(m[1], 10) : null;
}

function extractFaceValue(text: string): number | null {
  // 1万5千円, 1万円, 10万
  const manPattern = /(\d+)\s*万\s*(?:(\d+)\s*千)?\s*円?/;
  const manMatch = text.match(manPattern);
  if (manMatch) {
    let val = parseInt(manMatch[1], 10) * 10000;
    if (manMatch[2]) val += parseInt(manMatch[2], 10) * 1000;
    return val;
  }

  // 5千円
  const senPattern = /(\d+)\s*千\s*円/;
  const senMatch = text.match(senPattern);
  if (senMatch) return parseInt(senMatch[1], 10) * 1000;

  // 10,000円 or 10000円 or 10000
  const numPattern = /(\d[\d,]*)\s*円/;
  const numMatch = text.match(numPattern);
  if (numMatch) {
    const val = parseInt(numMatch[1].replace(/,/g, ""), 10);
    if (val > 0) return val;
  }

  // Bare number (only if > some threshold to avoid matching degree/quantity)
  // Avoid bare numbers to prevent confusion with degree/quantity
  return null;
}

/* ─── Ticket matching ─── */

interface MatchResult {
  ticket: Ticket;
  matchedName: string;
  matchLen: number;
}

function findTicket(text: string): MatchResult | null {
  const tickets = loadTickets();
  const normalized = text.toLowerCase();
  let best: MatchResult | null = null;

  for (const t of tickets) {
    const candidates = [t.name, ...t.aliases];
    for (const name of candidates) {
      const lower = name.toLowerCase();
      if (normalized.includes(lower)) {
        if (!best || lower.length > best.matchLen) {
          best = { ticket: t, matchedName: name, matchLen: lower.length };
        }
      }
    }
  }
  return best;
}

/* ─── QUOカード special handling ─── */

function isQuoCard(text: string): boolean {
  const quoAliases = [
    "クオカード", "クオ", "QUOカード", "QUO", "quoカード", "quo"
  ];
  const lower = text.toLowerCase();
  return quoAliases.some(a => lower.includes(a.toLowerCase()));
}

function isQuoStoreIssued(text: string): boolean {
  const lower = text.toLowerCase();
  // 「裏面00」「裏00」「00番号」「OGL」など店頭発行カードの表記を検出
  if (/ogl/i.test(text) || /ＯＧＬ/.test(text)) return true;
  // 「00」単体は誤検知を防ぐため、裏面/裏/番号/店頭 等の文脈付きで判定
  if (/(?:裏面|裏|番号|店頭)\s*00/.test(text)) return true;
  if (/00\s*(?:番|番号|始まり|から)/.test(text)) return true;
  // 「店頭発行」というキーワード単体でもNG
  if (lower.includes("店頭発行")) return true;
  return false;
}

function isToShoKen(text: string): boolean {
  const aliases = ["図書券"];
  const lower = text.toLowerCase();
  return aliases.some(a => lower.includes(a));
}

/* ─── ハガキ special handling ─── */

function isHagaki(text: string): boolean {
  const lower = text.toLowerCase();
  return lower.includes("ハガキ") || lower.includes("はがき") ||
    lower.includes("ハガキ") || lower.includes("葉書");
}

function isOfukuHagaki(text: string): boolean {
  const lower = text;
  return lower.includes("往復ハガキ") || lower.includes("往復はがき") || lower.includes("往復");
}

interface HagakiPrice {
  name: string;
  faceValues: number[];
  buyPrice: number;
}

const OFUKU_HAGAKI_PRICES: HagakiPrice[] = [
  { name: "往復ハガキ40円/60円", faceValues: [40, 60], buyPrice: 10 },
  { name: "往復ハガキ80円/82円", faceValues: [80, 82], buyPrice: 30 },
  { name: "往復ハガキ104円", faceValues: [104], buyPrice: 40 },
  { name: "往復ハガキ100円", faceValues: [100], buyPrice: 35 },
  { name: "往復ハガキ124円/126円", faceValues: [124, 126], buyPrice: 60 },
  { name: "往復ハガキ170円", faceValues: [170], buyPrice: 80 },
];

const HAGAKI_PRICES: HagakiPrice[] = [
  { name: "ハガキ85円", faceValues: [85], buyPrice: 40 },
  { name: "ハガキ62円/63円", faceValues: [62, 63], buyPrice: 30 },
  { name: "ハガキ50円/52円", faceValues: [50, 52], buyPrice: 20 },
  { name: "ハガキ40円/41円", faceValues: [40, 41], buyPrice: 10 },
  { name: "ハガキ30円", faceValues: [30], buyPrice: 5 },
];

function findHagakiPrice(
  faceValue: number,
  isOfuku: boolean
): HagakiPrice | null {
  const list = isOfuku ? OFUKU_HAGAKI_PRICES : HAGAKI_PRICES;
  for (const h of list) {
    if (h.faceValues.includes(faceValue)) return h;
  }
  return null;
}

/* ─── Fuzzy candidates ─── */

function findCandidates(text: string): string[] {
  const tickets = loadTickets();
  const normalized = text.toLowerCase();
  const scored: { name: string; score: number }[] = [];

  for (const t of tickets) {
    if (t.type === "ng") continue;
    const names = [t.name, ...t.aliases];
    let bestScore = 0;
    for (const name of names) {
      const lower = name.toLowerCase();
      let overlap = 0;
      for (const ch of normalized) {
        if (lower.includes(ch) && ch.trim()) overlap++;
      }
      const score = overlap / Math.max(normalized.length, 1);
      if (score > bestScore) bestScore = score;
    }
    if (bestScore > 0.3) {
      scored.push({ name: t.name, score: bestScore });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((s) => s.name);
}

/* ─── Main parse ─── */

export function parseQuery(raw: string, lastTicket: string = ""): ParseResult {
  let text = normalizeJa(raw);
  const quantity = extractQuantity(text);

  // ── Context: bare degree input like "50度" → supplement with lastTicket ──
  const bareDegreeMatch = text.match(/^\s*(\d+)\s*度\s*$/);
  if (bareDegreeMatch && lastTicket) {
    text = `${lastTicket} ${text}`;
  }

  // ── Special: ハガキ handling ──
  if (isHagaki(text)) {
    const ofuku = isOfukuHagaki(text);
    // Try to extract a face value from the text
    // For ハガキ, face values are small numbers like 62, 85 etc.
    const fvMatch = text.match(/(\d+)\s*円/);
    if (fvMatch) {
      const fv = parseInt(fvMatch[1], 10);
      const hp = findHagakiPrice(fv, ofuku);
      if (hp) {
        const total = hp.buyPrice * quantity;
        return {
          type: "result",
          ticketName: hp.name,
          quantity,
          unitBuyPrice: hp.buyPrice,
          totalBuyPrice: total,
          basis: `${hp.name} ¥${hp.buyPrice}`,
          formula: "",
          note: "普通はがきは書き損じOK（切手部分・発送済みNG）。年賀はがき・かもめーるの宛名の書き損じは買取NG。よれ・汚れ・使用済みNG。",
          needsTeam: total > 10000,
        };
      }
    }
    // No face value found or not matched → ask
    const label = ofuku ? "往復ハガキ" : "ハガキ";
    const available = (ofuku ? OFUKU_HAGAKI_PRICES : HAGAKI_PRICES)
      .map((h) => h.faceValues.map((v) => `${v}円`).join("/"))
      .join("、");
    return {
      type: "need_info",
      ticketName: label,
      message: `${label}ですね！\n額面を教えてください。\n取扱い額面：${available}`,
    };
  }

  // ── Special: QUOカード handling ──
  if (isQuoCard(text)) {
    // ★ 最優先：裏面番号00/OGLの店頭発行カードは買取不可
    if (isQuoStoreIssued(text)) {
      return {
        type: "not_buyable",
        ticketName: "クオカード（店頭発行）",
        note: "裏面番号が「00」または「OGL」で始まる店頭発行カードは買取不可です。",
      };
    }

    const faceValue = extractFaceValue(text);
    if (!faceValue) {
      return {
        type: "need_info",
        ticketName: "クオカード",
        message:
          "クオカードですね！\n額面を教えてください。\n・1000〜10000円 → 80%\n・100〜777円 → 35%\n\n⚠ 裏面番号が「00」または「OGL」で始まる店頭発行カードは買取不可。",
      };
    }
    let rate: number;
    let tierLabel: string;
    if (faceValue >= 1000 && faceValue <= 10000) {
      rate = 0.80;
      tierLabel = "クオカード1000〜10000円 80%";
    } else if (faceValue >= 100 && faceValue <= 777) {
      rate = 0.35;
      tierLabel = "クオカード100〜777円 35%";
    } else {
      return {
        type: "need_info",
        ticketName: "クオカード",
        message: `クオカード ${faceValue.toLocaleString()}円は資料に記載がありません。\n取扱い額面：\n・1000〜10000円 → 80%\n・100〜777円 → 35%`,
      };
    }
    const unitPrice = Math.floor(faceValue * rate);
    const total = unitPrice * quantity;
    const totalFace = faceValue * quantity;
    const ratePercent = Math.round(rate * 100);
    return {
      type: "result",
      ticketName: "クオカード",
      quantity,
      unitBuyPrice: unitPrice,
      totalBuyPrice: total,
      basis: tierLabel,
      formula: `${totalFace.toLocaleString()}円 × ${ratePercent}%`,
      note: "OGLまたは00〜表記の物は買取NG（店頭発行カード）。PINコード付きはNG。",
      needsTeam: total > 10000,
    };
  }

  // ── Special: 図書券 handling ──
  if (isToShoKen(text) && !text.includes("図書カード")) {
    const faceValue = extractFaceValue(text);
    if (!faceValue) {
      return {
        type: "need_info",
        ticketName: "図書券",
        message:
          "図書券ですね！\n額面を教えてください。\n・500円 → 80%\n・100円 → 40%\n\n※紙タイプの金券です。PINコード付きはNG。",
      };
    }
    let rate: number;
    let tierLabel: string;
    if (faceValue === 500) {
      rate = 0.80;
      tierLabel = "図書券 500円 80%";
    } else if (faceValue === 100) {
      rate = 0.40;
      tierLabel = "図書券 100円 40%";
    } else {
      return {
        type: "need_info",
        ticketName: "図書券",
        message: `図書券 ${faceValue.toLocaleString()}円は資料に記載がありません。\n取扱い額面：500円（80%）、100円（40%）`,
      };
    }
    const unitPrice = Math.floor(faceValue * rate);
    const total = unitPrice * quantity;
    const totalFace = faceValue * quantity;
    const ratePercent = Math.round(rate * 100);
    return {
      type: "result",
      ticketName: "図書券",
      quantity,
      unitBuyPrice: unitPrice,
      totalBuyPrice: total,
      basis: tierLabel,
      formula: `${totalFace.toLocaleString()}円 × ${ratePercent}%`,
      note: "紙タイプの金券です。PINコード付きはNG。",
      needsTeam: total > 10000,
    };
  }

  // ── General ticket matching ──
  const match = findTicket(text);

  if (!match) {
    const candidates = findCandidates(text);
    if (candidates.length > 0) {
      return {
        type: "candidates",
        candidates,
        followUp: "どの金券でしょうか？",
      };
    }
    return {
      type: "not_found",
      message:
        "資料に記載がありません。\n金券の名前を正確に入力してください（例：テレカ、JCBギフトカード、ANA旅行券 など）。",
    };
  }

  const ticket = match.ticket;

  // ── NG (買取不可) ──
  if (ticket.type === "ng") {
    return {
      type: "not_buyable",
      ticketName: ticket.name,
      note: ticket.note,
    };
  }

  // ── Degree type (テレホンカード) ──
  if (ticket.type === "degree") {
    const dt = ticket as DegreeTicket;
    const degree = extractDegree(text);
    if (!degree) {
      const availDegrees = Object.keys(dt.degrees)
        .map((d) => `${d}度`)
        .join("、");
      return {
        type: "need_info",
        ticketName: dt.name,
        message: `${dt.name}ですね！\n度数を教えてください。\n取扱い度数：${availDegrees}`,
      };
    }
    const degreeStr = String(degree);
    if (!(degreeStr in dt.degrees)) {
      const availDegrees = Object.keys(dt.degrees)
        .map((d) => `${d}度`)
        .join("、");
      return {
        type: "need_info",
        ticketName: dt.name,
        message: `${dt.name} ${degree}度は資料に記載がありません。\n取扱い度数：${availDegrees}`,
      };
    }
    const unitPrice = dt.degrees[degreeStr];
    const total = unitPrice * quantity;
    return {
      type: "result",
      ticketName: dt.name,
      quantity,
      unitBuyPrice: unitPrice,
      totalBuyPrice: total,
      basis: `${dt.name}${degree}度 ¥${unitPrice.toLocaleString()}`,
      formula: "",
      note: dt.note,
      needsTeam: total > 10000,
    };
  }

  // ── Fixed type (ハガキ fixed prices) ──
  if (ticket.type === "fixed") {
    const ft = ticket as FixedTicket;
    const unitPrice = ft.buyPrice;
    const total = unitPrice * quantity;
    return {
      type: "result",
      ticketName: ft.name,
      quantity,
      unitBuyPrice: unitPrice,
      totalBuyPrice: total,
      basis: `${ft.name} ¥${unitPrice.toLocaleString()}`,
      formula: "",
      note: ft.note,
      needsTeam: total > 10000,
    };
  }

  // ── Rate type ──
  if (ticket.type === "rate") {
    const pt = ticket as RateTicket;
    const faceValue = extractFaceValue(text);
    if (!faceValue) {
      const ratePercent = Math.round(pt.rate * 100);
      return {
        type: "need_info",
        ticketName: pt.name,
        message: `${pt.name}ですね！（買取率 ${ratePercent}%）\n額面を教えてください。`,
      };
    }
    const ratePercent = Math.round(pt.rate * 100);
    const unitPrice = Math.floor(faceValue * pt.rate);
    const totalFace = faceValue * quantity;
    const total = Math.floor(faceValue * pt.rate) * quantity;
    return {
      type: "result",
      ticketName: pt.name,
      quantity,
      unitBuyPrice: unitPrice,
      totalBuyPrice: total,
      basis: `${pt.name} ${ratePercent}%`,
      formula: `${totalFace.toLocaleString()}円 × ${ratePercent}%`,
      note: pt.note,
      needsTeam: total > 10000,
    };
  }

  return {
    type: "not_found",
    message: "資料に記載がありません。",
  };
}
