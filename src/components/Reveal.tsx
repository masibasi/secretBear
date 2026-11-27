"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Confetti from "./Confetti";

type Result = {
  name: string;
  recipientName: string | null;
  missions: { text: string; done: boolean }[];
  guessName: string | null;
  guessedRight: boolean;
  manittoName: string | null;
};

export default function Reveal({ code }: { code: string }) {
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ results: Result[] }>(`/api/rooms/${code}/reveal`)
      .then((r) => setResults(r.results))
      .catch((e) => setError(e.message));
  }, [code]);

  if (error) return <p className="card p-4 text-center text-burgundy">{error}</p>;
  if (!results) return <p className="card p-4 text-center">🎉 결과 불러오는 중...</p>;

  return (
    <section className="space-y-4">
      <Confetti />
      <div className="card p-5 text-center space-y-2 pop">
        <div className="text-5xl">🎉🐻🎁</div>
        <h2 className="text-2xl font-black text-burgundy">마니또 대공개!</h2>
        <p className="font-bold text-bark">이제 직접 만나서 선물을 주고받아요 🎁</p>
        <p className="text-sm text-bark">함께해서 즐거웠던 빅베어 여행, 고마워요 💛</p>
      </div>
      {results.map((r, i) => (
        <article key={r.name} className="card overflow-hidden fade-up" style={{ animationDelay: `${i * 0.12}s` }}>
          <div className="flex items-center justify-center gap-3 bg-burgundy px-4 py-4 text-cream">
            <span className="text-xl font-black">{r.name}</span>
            <span className="text-gold">🎁 →</span>
            <span className="text-xl font-black text-gold">{r.recipientName}</span>
          </div>
          <div className="space-y-2 p-4">
            {r.missions.map((m) => (
              <p key={m.text} className="flex gap-2 text-sm">
                <span>{m.done ? "✅" : "⬜"}</span>
                <span className={m.done ? "font-bold text-forest" : "text-bark/80"}>{m.text}</span>
              </p>
            ))}
            <p className="mt-2 rounded-xl bg-cream-dark p-2 text-center text-sm">
              🔍 추리:{" "}
              {r.guessName ? (
                <>
                  <b>{r.guessName}</b> {r.guessedRight ? "— 정답! 🎯" : `— 아쉽! (정답: ${r.manittoName})`}
                </>
              ) : (
                <>안 함 (정답: {r.manittoName})</>
              )}
            </p>
          </div>
        </article>
      ))}
    </section>
  );
}
