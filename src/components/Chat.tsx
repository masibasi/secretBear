"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

type Msg = { id: number; mine: boolean; body: string; at: string };

const SUGGESTIONS: Record<"giving" | "receiving", string[]> = {
  giving: ["좋아하는 색깔이 뭐야? 🎨", "단 거 좋아해? 🍫", "오늘 하루 어땠어? 😊", "여행 즐기고 있지? 🏔️"],
  receiving: ["고마워 마니또! 🐻", "혹시 나 아는 사람...? 🤔", "힌트 좀 줘! 🔍", "나는 따뜻한 게 좋아 ☕"],
};

export default function Chat({ code, thread, recipientName, onClose }: { code: string; thread: "giving" | "receiving"; recipientName: string; onClose: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lastId = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);

  const poll = useCallback(async () => {
    try {
      const r = await api<{ messages: Msg[] }>(`/api/rooms/${code}/messages?thread=${thread}&after=${lastId.current}`);
      if (r.messages.length) {
        lastId.current = r.messages[r.messages.length - 1].id;
        setMsgs((m) => {
          const seen = new Set(m.map((x) => x.id));
          return [...m, ...r.messages.filter((x) => !seen.has(x.id))];
        });
      }
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [code, thread]);

  useEffect(() => {
     
    poll();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") poll();
    }, 4000);
    return () => clearInterval(t);
  }, [poll]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs.length]);

  async function send(body: string) {
    const b = body.trim();
    if (!b || busy) return;
    setBusy(true);
    try {
      await api(`/api/rooms/${code}/messages`, { method: "POST", json: { thread, body: b } });
      setText("");
      await poll();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const title = thread === "giving" ? `🎁 ${recipientName}에게` : "🐻 나의 비밀 마니또";
  const otherLabel = thread === "giving" ? recipientName : "비밀 마니또 🐻";
  const hint =
    thread === "giving"
      ? `${recipientName}은(는) 내가 누군지 몰라요. 선물 취향을 물어보거나 응원을 보내보세요!`
      : "내 마니또가 누군지는 아직 비밀! 여기서 답장할 수 있어요.";

  return (
    <div className="fixed inset-0 z-30 mx-auto flex max-w-md flex-col bg-cream">
      <header className="flex items-center gap-3 bg-forest px-3 py-3 text-cream">
        <button onClick={onClose} className="h-11 w-11 rounded-xl bg-forest-dark text-2xl" aria-label="뒤로">
          ←
        </button>
        <div>
          <p className="text-lg font-black">{title}</p>
          <p className="text-xs text-cream/70">익명 메시지 💌</p>
        </div>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        <p className="rounded-xl bg-gold-light/40 p-3 text-center text-sm text-bark">{hint}</p>
        {msgs.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[80%] ${m.mine ? "text-right" : ""}`}>
              {!m.mine && <p className="mb-0.5 text-xs font-bold text-forest">{otherLabel}</p>}
              <p className={`inline-block whitespace-pre-wrap rounded-2xl px-4 py-2 text-left ${m.mine ? "bg-burgundy text-cream" : "bg-white shadow"}`}>{m.body}</p>
              <p className="mt-0.5 text-[10px] text-bark/60">
                {new Date(m.at).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" })}
              </p>
            </div>
          </div>
        ))}
        {error && <p className="text-center text-sm text-burgundy">{error}</p>}
        <div ref={bottom} />
      </div>
      <div className="flex gap-2 overflow-x-auto px-3 pb-2">
        {SUGGESTIONS[thread].map((s) => (
          <button key={s} className="shrink-0 rounded-full bg-cream-dark px-3 py-2 text-sm" onClick={() => send(s)}>
            {s}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2 border-t border-cream-dark bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input className="input" value={text} maxLength={500} placeholder="메시지 입력..." onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-red shrink-0" disabled={busy || !text.trim()}>
          전송
        </button>
      </form>
    </div>
  );
}
