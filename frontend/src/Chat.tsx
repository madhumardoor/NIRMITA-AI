import { useEffect, useState } from "react";

interface Message { role: string; text: string; note?: string }

export default function Chat({ versionId }: { versionId: number }) {
  const url = `/api/versions/${versionId}/chat`;
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch(url).then((r) => (r.ok ? r.json() : [])).then(setMessages)
      .catch(() => setError("Could not load the chat. Check the backend."));
  }, [url]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setBusy(true); setError("");
    try {
      const res = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text }),
      });
      if (!res.ok) throw new Error();
      const r = await res.json();
      const note = `${r.mode === "gemini" ? "Gemini" : "Basic rules"}. Source: ${r.tools.join(", ") || "none"}`;
      setMessages((m) => [...m, { role: "user", text }, { role: "assistant", text: r.answer, note }]);
      setQuestion("");
    } catch { setError("No answer. Check that the backend is running."); }
    finally { setBusy(false); }
  }

  return (
    <div className="flex h-full min-h-96 flex-col bg-white p-4">
      <div className="flex-1 overflow-auto">
        {!messages.length && ["How many layers are there?", "What is the total room area?", "Show all room labels"].map((s) => (
          <button key={s} className="mr-2 mb-2 border border-neutral-400 px-2 py-1" onClick={() => send(s)}>{s}</button>
        ))}
        {messages.map((m, i) => (
          <div key={i} className={`mb-3 max-w-[40rem] whitespace-pre-wrap px-3 py-2 ${m.role === "user" ? "ml-auto bg-neutral-900 text-white" : "border border-neutral-300"}`}>
            {m.text}
            {m.note && <small className="mt-1 block text-neutral-500">{m.note}</small>}
          </div>
        ))}
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-2">
        <input className="flex-1 border border-neutral-400 px-2 py-1" value={question} maxLength={500}
          aria-label="Question" placeholder="Ask about this drawing"
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send(question)} />
        <button className="bg-neutral-900 px-4 text-white" disabled={busy} onClick={() => send(question)}>
          {busy ? "Asking…" : "Ask"}
        </button>
      </div>
    </div>
  );
}
