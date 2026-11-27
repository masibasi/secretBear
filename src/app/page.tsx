"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import CopyButton from "@/components/CopyButton";

export default function Home() {
  const [names, setNames] = useState<string[]>(Array(7).fill(""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ code: string; adminKey: string } | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  async function create() {
    setError("");
    const list = names.map((n) => n.trim()).filter(Boolean);
    if (list.length < 3) return setError("이름을 3명 이상 적어주세요");
    if (new Set(list).size !== list.length) return setError("같은 이름이 있어요. 구분되게 적어주세요");
    setBusy(true);
    try {
      const r = await api<{ code: string; adminKey: string }>("/api/rooms", { method: "POST", json: { names: list } });
      try {
        localStorage.setItem(`sb_admin_${r.code}`, r.adminKey);
      } catch {}
      setCreated(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    const share = `${origin}/r/${created.code}`;
    const admin = `${origin}/r/${created.code}/admin?key=${created.adminKey}`;
    return (
      <div className="space-y-5 fade-up">
        <Header />
        <section className="card p-5 space-y-3">
          <h2 className="text-xl font-black text-forest">🎄 방이 만들어졌어요!</h2>
          <p className="text-sm text-bark">아래 링크를 카카오톡 단톡방에 공유해주세요.</p>
          <div className="rounded-xl bg-white p-3 text-sm break-all font-mono">{share}</div>
          <CopyButton text={share} label="📋 참가자 링크 복사" className="btn btn-red w-full" />
        </section>
        <section className="card p-5 space-y-3">
          <h2 className="text-lg font-black text-burgundy">🔑 주최자 전용 링크</h2>
          <p className="text-sm text-bark">
            게임 시작과 결과 공개에 필요해요. <b>단톡방에 올리지 말고</b> 나만 보관하세요!
          </p>
          <div className="rounded-xl bg-white p-3 text-xs break-all font-mono">{admin}</div>
          <CopyButton text={admin} label="주최자 링크 복사" className="btn btn-ghost w-full" />
          <a href={admin} className="btn btn-green w-full">
            주최자 화면으로 가기 →
          </a>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5 fade-up">
      <Header />
      <section className="card p-5 space-y-4">
        <div>
          <h2 className="text-xl font-black text-forest">🎁 마니또 방 만들기</h2>
          <p className="mt-1 text-sm text-bark">함께하는 친구들 이름을 모두 적어주세요 (본인 포함)</p>
        </div>
        <div className="space-y-2">
          {names.map((n, i) => (
            <div key={i} className="flex gap-2">
              <input
                className="input"
                placeholder={`친구 ${i + 1}`}
                value={n}
                maxLength={20}
                onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
              />
              {names.length > 3 && (
                <button
                  className="w-12 shrink-0 rounded-xl bg-cream-dark text-xl text-burgundy"
                  aria-label="삭제"
                  onClick={() => setNames(names.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
        {names.length < 10 && (
          <button className="btn btn-ghost w-full" onClick={() => setNames([...names, ""])}>
            + 친구 추가
          </button>
        )}
        {error && <p className="font-bold text-burgundy">{error}</p>}
        <button className="btn btn-red w-full" disabled={busy} onClick={create}>
          {busy ? "만드는 중..." : "🐻 게임 방 만들기"}
        </button>
      </section>
    </div>
  );
}

function Header() {
  return (
    <header className="text-center text-cream">
      <div className="text-6xl">🐻🎄</div>
      <h1 className="mt-2 text-4xl font-black tracking-tight">
        Secret <span className="text-gold">Bear</span>
      </h1>
      <p className="mt-1 text-cream/80">빅베어 땡스기빙 마니또 · 11.27–28</p>
    </header>
  );
}
