"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim() || loading) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        router.push("/");
      } else {
        setError("合言葉が違います");
      }
    } catch {
      setError("通信エラー");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.wrapper}>
      <form onSubmit={handleSubmit} style={styles.card}>
        <div style={styles.icon}>🔐</div>
        <h1 style={styles.title}>金券クイック査定</h1>
        <p style={styles.sub}>合言葉を入力してください</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="合言葉"
          style={styles.input}
          autoFocus
        />
        {error && <p style={styles.error}>{error}</p>}
        <button
          type="submit"
          disabled={!password.trim() || loading}
          style={{
            ...styles.btn,
            opacity: password.trim() && !loading ? 1 : 0.5,
          }}
        >
          {loading ? "確認中…" : "入室"}
        </button>
      </form>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "100dvh",
    background: "#e8ecef",
    padding: 16,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    background: "#fff",
    borderRadius: 16,
    padding: "32px 24px",
    boxShadow: "0 4px 24px rgba(0,0,0,0.1)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 16,
  },
  icon: { fontSize: 48 },
  title: { fontSize: 20, fontWeight: 700, color: "#2c3e50", margin: 0 },
  sub: { fontSize: 14, color: "#6b7280", margin: 0 },
  input: {
    width: "100%",
    padding: "12px 16px",
    border: "1px solid #d1d5db",
    borderRadius: 12,
    fontSize: 16,
    outline: "none",
    textAlign: "center",
    boxSizing: "border-box",
  },
  error: { color: "#ef4444", fontSize: 14, margin: 0 },
  btn: {
    width: "100%",
    padding: "12px 0",
    background: "#2c3e50",
    color: "#fff",
    border: "none",
    borderRadius: 12,
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
  },
};
