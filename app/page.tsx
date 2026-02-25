"use client";

import { useState, useRef, useEffect, FormEvent, useCallback } from "react";
import { useRouter } from "next/navigation";

interface Message {
  id: number;
  role: "user" | "bot";
  text: string;
}

const WELCOME_MESSAGE =
  "金券クイック査定へようこそ！\n金券の名前と額面（または度数）を入力してください。\n\n例：\n・「テレカ 50度」\n・「QUOカード 1000円 3枚」\n・「ANA旅行券 1万円 ×2」";

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    { id: 0, role: "bot", text: WELCOME_MESSAGE },
  ]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [nextId, setNextId] = useState(1);
  const [lastTicketHint, setLastTicketHint] = useState<string | null>(null);
  const [lastQtyHint, setLastQtyHint] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const handleLogout = useCallback(async () => {
    await fetch("/api/logout", { method: "POST" });
    router.push("/login");
  }, [router]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isTyping) return;

    const userMsg: Message = { id: nextId, role: "user", text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setNextId((n) => n + 1);
    setIsTyping(true);

    try {
      // ── 文脈補完: 数字だけ or 度数だけの入力を直前の金券名で補完 ──
      const norm = text
        .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
        .replace(/[×ｘＸ]/g, "x");

      const isDegreeOnly = /^\s*\d+\s*度\s*$/.test(norm);
      const isBareAmount =
        !isDegreeOnly &&
        /^\s*[\d,]+[万千]?[\d,]*[千]?\s*円?\s*$/.test(norm);

      let finalText = text;
      if (isDegreeOnly && lastTicketHint) {
        finalText = `${lastTicketHint} ${text}`;
      } else if (isBareAmount && lastTicketHint) {
        const hasYen = /円/.test(text);
        const amountPart = hasYen ? text : `${text}円`;
        const qtyPart =
          lastQtyHint && lastQtyHint > 1 ? ` ×${lastQtyHint}` : "";
        finalText = `${lastTicketHint} ${amountPart}${qtyPart}`;
      }

      const res = await fetch("/api/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: finalText, lastTicket: lastTicketHint || "" }),
      });
      const data = await res.json();

      // ── ヒント更新: 新しい金券名入力時のみ更新、数字だけ入力時は維持 ──
      if (!isDegreeOnly && !isBareAmount) {
        const qtyMatch =
          norm.match(/(\d+)\s*枚/) || norm.match(/[xX]\s*(\d+)/);
        if (/(テレカ|テレフォンカード|テレホンカード|電話カード)/.test(text)) {
          setLastTicketHint("テレホンカード");
        } else if (data.matchedTicket) {
          setLastTicketHint(data.matchedTicket);
        }
        setLastQtyHint(qtyMatch ? parseInt(qtyMatch[1], 10) : null);
      }

      await new Promise((resolve) => setTimeout(resolve, 300));

      const botMsg: Message = {
        id: nextId + 1,
        role: "bot",
        text: data.reply || "エラーが発生しました。",
      };
      setMessages((prev) => [...prev, botMsg]);
      setNextId((n) => n + 1);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
      setMessages((prev) => [
        ...prev,
        { id: nextId + 1, role: "bot", text: "通信エラーが発生しました。" },
      ]);
      setNextId((n) => n + 1);
    } finally {
      setIsTyping(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <div style={styles.headerIcon}>💴</div>
        <div style={{ flex: 1 }}>
          <div style={styles.headerTitle}>金券クイック査定</div>
          <div style={styles.headerSub}>自動査定Bot</div>
        </div>
        <button onClick={handleLogout} style={styles.logoutBtn}>
          ログアウト
        </button>
      </header>

      <main style={styles.messages}>
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              ...styles.row,
              justifyContent: msg.role === "user" ? "flex-end" : "flex-start",
            }}
          >
            {msg.role === "bot" && <div style={styles.avatar}>🤖</div>}
            <div
              style={msg.role === "user" ? styles.userBubble : styles.botBubble}
            >
              {msg.text.split("\n").map((line, i) => (
                <span key={i}>
                  {line}
                  {i < msg.text.split("\n").length - 1 && <br />}
                </span>
              ))}
            </div>
          </div>
        ))}

        {isTyping && (
          <div style={{ ...styles.row, justifyContent: "flex-start" }}>
            <div style={styles.avatar}>🤖</div>
            <div style={styles.botBubble}>
              <span style={styles.typing}>
                <span style={styles.dot1}>●</span>
                <span style={styles.dot2}>●</span>
                <span style={styles.dot3}>●</span>
              </span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </main>

      <form onSubmit={handleSubmit} style={styles.inputBar}>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="金券名と額面を入力…"
          style={styles.input}
          disabled={isTyping}
          autoFocus
        />
        <button
          type="submit"
          style={{
            ...styles.sendBtn,
            opacity: input.trim() && !isTyping ? 1 : 0.4,
          }}
          disabled={!input.trim() || isTyping}
        >
          ▶
        </button>
      </form>

      <style>{`
        @keyframes blink1 { 0%,80%,100%{opacity:.2} 40%{opacity:1} }
        @keyframes blink2 { 0%,80%,100%{opacity:.2} 50%{opacity:1} }
        @keyframes blink3 { 0%,80%,100%{opacity:.2} 60%{opacity:1} }
      `}</style>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    flexDirection: "column",
    height: "100dvh",
    maxWidth: 480,
    margin: "0 auto",
    background: "#e8ecef",
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "12px 16px",
    background: "#2c3e50",
    color: "#fff",
    flexShrink: 0,
  },
  headerIcon: {
    fontSize: 28,
    width: 40,
    height: 40,
    borderRadius: "50%",
    background: "rgba(255,255,255,0.15)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontWeight: 700,
    fontSize: 16,
  },
  headerSub: {
    fontSize: 11,
    opacity: 0.7,
  },
  messages: {
    flex: 1,
    overflowY: "auto",
    padding: "12px 12px 8px",
    WebkitOverflowScrolling: "touch",
  },
  row: {
    display: "flex",
    alignItems: "flex-end",
    marginBottom: 10,
    gap: 6,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: "50%",
    background: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 18,
    flexShrink: 0,
    boxShadow: "0 1px 2px rgba(0,0,0,0.1)",
  },
  userBubble: {
    maxWidth: "75%",
    padding: "10px 14px",
    borderRadius: "18px 18px 4px 18px",
    background: "#3b82f6",
    color: "#fff",
    fontSize: 14,
    lineHeight: 1.5,
    wordBreak: "break-word" as const,
    boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
  },
  botBubble: {
    maxWidth: "78%",
    padding: "10px 14px",
    borderRadius: "18px 18px 18px 4px",
    background: "#fff",
    color: "#1a1a1a",
    fontSize: 14,
    lineHeight: 1.6,
    wordBreak: "break-word" as const,
    boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
  },
  inputBar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 12px",
    paddingBottom: "calc(8px + env(safe-area-inset-bottom, 0px))",
    background: "#fff",
    borderTop: "1px solid #d1d5db",
    flexShrink: 0,
  },
  input: {
    flex: 1,
    padding: "10px 14px",
    border: "1px solid #d1d5db",
    borderRadius: 24,
    fontSize: 15,
    outline: "none",
    background: "#f9fafb",
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: "50%",
    border: "none",
    background: "#3b82f6",
    color: "#fff",
    fontSize: 18,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  typing: {
    display: "inline-flex",
    gap: 4,
    fontSize: 16,
    color: "#9ca3af",
  },
  dot1: { animation: "blink1 1.4s infinite both" },
  dot2: { animation: "blink2 1.4s infinite both", animationDelay: "0.2s" },
  dot3: { animation: "blink3 1.4s infinite both", animationDelay: "0.4s" },
  logoutBtn: {
    padding: "6px 12px",
    background: "rgba(255,255,255,0.15)",
    color: "#fff",
    border: "1px solid rgba(255,255,255,0.3)",
    borderRadius: 8,
    fontSize: 12,
    cursor: "pointer",
    flexShrink: 0,
  },
};
