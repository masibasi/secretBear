"use client";
import { use, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import CopyButton from "@/components/CopyButton";

type AdminData = { code: string; status: "lobby" | "started" | "revealed"; participants: { id: string; name: string; claimed: boolean }[] };

const STATUS: Record<AdminData["status"], string> = {
  lobby: "⏳ 시작 전 — 친구들이 이름을 고르는 중",
  started: "🎁 진행 중 — 마니또 활동 중!",
  revealed: "🎉 결과 공개 완료",
};

export default function AdminPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [key, setKey] = useState<string | null>(null);
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "start" | "reveal">(null);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("key");
    let k = fromUrl;
    try {
      if (fromUrl) localStorage.setItem(`sb_admin_${code}`, fromUrl);
      else k = localStorage.getItem(`sb_admin_${code}`);
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKey(k ?? "");
  }, [code]);

  const load = useCallback(async () => {
    if (key === null) return;
    try {
      setData(await api<AdminData>(`/api/rooms/${code}/admin`, { adminKey: key }));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [code, key]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  async function act(json: Record<string, unknown>) {
    setBusy(true);
    try {
      await api(`/api/rooms/${code}/admin`, { method: "POST", json, adminKey: key ?? "" });
      setConfirm(null);
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!data)
    return (
      <div className="card p-6 text-center">
        {error ? <p className="font-bold text-burgundy">{error}</p> : <p>불러오는 중... 🐻</p>}
      </div>
    );

  const claimed = data.participants.filter((p) => p.claimed).length;
  const share = typeof window !== "undefined" ? `${window.location.origin}/r/${code}` : "";

  return (
    <div className="space-y-4 fade-up">
      <header className="text-center text-cream">
        <div className="text-5xl">🐻‍❄️🔑</div>
        <h1 className="mt-1 text-2xl font-black">주최자 화면</h1>
        <p className="text-cream/80">{STATUS[data.status]}</p>
      </header>

      <section className="card p-5 space-y-3">
        <h2 className="font-black text-forest">📣 참가자 링크</h2>
        <div className="rounded-xl bg-white p-3 text-sm break-all font-mono">{share}</div>
        <CopyButton text={share} label="📋 카카오톡용 링크 복사" className="btn btn-red w-full" />
        <a href={`/r/${code}`} className="btn btn-ghost w-full">
          나도 참가자로 입장하기
        </a>
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="font-black text-forest">
          👥 참가자 ({claimed}/{data.participants.length} 입장)
        </h2>
        <ul className="divide-y divide-cream-dark">
          {data.participants.map((p) => (
            <li key={p.id} className="flex items-center justify-between py-2">
              <span className="font-bold">
                {p.claimed ? "✅" : "⬜"} {p.name}
              </span>
              {p.claimed && (
                <button
                  className="rounded-lg bg-cream-dark px-3 py-2 text-sm font-bold text-burgundy"
                  onClick={() => {
                    if (window.confirm(`${p.name}의 PIN을 초기화할까요?\n(이름을 다시 선택하고 새 PIN을 만들 수 있게 돼요. 게임 내용은 그대로예요)`))
                      act({ action: "resetPin", participantId: p.id });
                  }}
                >
                  PIN 초기화
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {data.status === "lobby" && (
        <section className="card p-5 space-y-3">
          <h2 className="font-black text-forest">🎲 마니또 배정하기</h2>
          <p className="text-sm text-bark">
            시작하면 마니또가 무작위로 배정되고 <b>다시 바꿀 수 없어요.</b> 아직 입장 안 한 친구도 나중에 들어오면 자기 마니또를 볼 수 있어요.
          </p>
          <button className="btn btn-green w-full" onClick={() => setConfirm("start")}>
            🎁 게임 시작!
          </button>
        </section>
      )}

      {data.status === "started" && (
        <section className="card p-5 space-y-3">
          <h2 className="font-black text-burgundy">🎉 최종 공개</h2>
          <p className="text-sm text-bark">토요일 마지막 점심에 눌러주세요. 모두의 마니또와 미션이 공개돼요.</p>
          <button className="btn btn-red w-full" onClick={() => setConfirm("reveal")}>
            🎉 결과 공개하기
          </button>
        </section>
      )}

      {data.status === "revealed" && (
        <a href={`/r/${code}`} className="btn btn-gold w-full">
          🎉 공개 결과 보러 가기
        </a>
      )}

      {confirm && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <div className="card w-full max-w-md p-6 space-y-4 pop">
            <div className="text-center text-5xl">{confirm === "start" ? "🎲" : "🎉"}</div>
            <p className="text-center text-lg font-black">
              {confirm === "start" ? "지금 마니또를 배정할까요?" : "정말 지금 결과를 공개할까요?"}
            </p>
            <p className="text-center text-sm text-bark">
              {confirm === "start"
                ? "배정은 한 번만 할 수 있고 되돌릴 수 없어요."
                : "모든 참가자에게 마니또, 미션, 추리 결과가 공개돼요. 되돌릴 수 없어요."}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button className="btn btn-ghost" onClick={() => setConfirm(null)} disabled={busy}>
                취소
              </button>
              <button
                className={confirm === "start" ? "btn btn-green" : "btn btn-red"}
                disabled={busy}
                onClick={() => act(confirm === "start" ? { action: "start" } : { action: "reveal", confirm: "공개" })}
              >
                {busy ? "..." : confirm === "start" ? "시작하기" : "공개하기"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
