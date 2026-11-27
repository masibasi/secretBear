"use client";
import { use, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import Chat from "@/components/Chat";
import Reveal from "@/components/Reveal";

type Status = "lobby" | "started" | "revealed";
type Mission = { text: string; done: boolean };
type MeState = {
  id: string;
  name: string;
  boxOpened: boolean;
  recipientName: string | null;
  missions: { kindness: Mission; funny: Mission; gift: Mission } | null;
  guessId: string | null;
};
type RoomData = { status: Status; participants: { id: string; name: string; claimed: boolean }[]; me: MeState | null };

export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [data, setData] = useState<RoomData | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api<RoomData>(`/api/rooms/${code}`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [code]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 15000);
    return () => clearInterval(t);
  }, [load]);

  if (!data)
    return (
      <div className="card mt-10 p-6 text-center">
        {error ? <p className="font-bold text-burgundy">{error}</p> : <p className="text-lg">🐻 불러오는 중...</p>}
      </div>
    );

  if (!data.me) return <Login code={code} data={data} onDone={load} />;
  if (data.status === "lobby") return <Waiting name={data.me.name} code={code} onReload={load} />;
  if (!data.me.boxOpened) return <GiftBox code={code} me={data.me} onDone={load} />;
  return <Main code={code} data={data} me={data.me} reload={load} />;
}

function Title({ sub }: { sub?: string }) {
  return (
    <header className="text-center text-cream">
      <div className="text-5xl">🐻🎄</div>
      <h1 className="mt-1 text-3xl font-black">
        Secret <span className="text-gold">Bear</span>
      </h1>
      {sub && <p className="mt-1 text-cream/80">{sub}</p>}
    </header>
  );
}

// ---------------- Login ----------------

function Login({ code, data, onDone }: { code: string; data: RoomData; onDone: () => void }) {
  const [picked, setPicked] = useState<{ id: string; name: string; claimed: boolean } | null>(null);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!picked) return;
    setError("");
    if (!/^\d{4,6}$/.test(pin)) return setError("PIN은 숫자 4~6자리로 해주세요");
    if (!picked.claimed && pin !== pin2) return setError("PIN이 서로 달라요");
    setBusy(true);
    try {
      await api(`/api/rooms/${code}/login`, { method: "POST", json: { participantId: picked.id, pin } });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      if ((e as { status?: number }).status === 409) onDone();
    } finally {
      setBusy(false);
    }
  }

  if (!picked)
    return (
      <div className="space-y-5 fade-up">
        <Title sub="빅베어 땡스기빙 마니또 🎁" />
        <section className="card p-5 space-y-4">
          <h2 className="text-xl font-black text-forest">나는 누구일까요? 🙋</h2>
          <p className="text-sm text-bark">내 이름을 골라주세요. 이미 들어온 친구는 🔒 표시예요.</p>
          <div className="grid grid-cols-2 gap-3">
            {data.participants.map((p) => (
              <button
                key={p.id}
                className={`btn ${p.claimed ? "btn-ghost" : "btn-green"} !min-h-16 text-lg`}
                onClick={() => {
                  setPicked(p);
                  setPin("");
                  setPin2("");
                  setError("");
                }}
              >
                {p.claimed ? "🔒" : "🐻"} {p.name}
              </button>
            ))}
          </div>
        </section>
      </div>
    );

  return (
    <div className="space-y-5 fade-up">
      <Title />
      <section className="card p-5 space-y-4">
        <h2 className="text-xl font-black text-forest">
          {picked.claimed ? `${picked.name}, 다시 오셨네요! 👋` : `안녕, ${picked.name}! 🐻`}
        </h2>
        <p className="text-sm text-bark">
          {picked.claimed
            ? "이 이름은 이미 등록됐어요. 본인이라면 내 PIN을 입력해주세요."
            : "나만 아는 PIN(숫자 4~6자리)을 만들어주세요. 다른 기기에서 다시 들어올 때 필요해요."}
        </p>
        <input
          className="input text-center text-2xl tracking-[0.5em]"
          inputMode="numeric"
          type="password"
          autoComplete="off"
          maxLength={6}
          placeholder="PIN"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        />
        {!picked.claimed && (
          <input
            className="input text-center text-2xl tracking-[0.5em]"
            inputMode="numeric"
            type="password"
            autoComplete="off"
            maxLength={6}
            placeholder="PIN 확인"
            value={pin2}
            onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))}
          />
        )}
        {error && <p className="font-bold text-burgundy">{error}</p>}
        <button className="btn btn-red w-full" disabled={busy} onClick={submit}>
          {busy ? "확인 중..." : picked.claimed ? "입장하기" : "이 이름으로 시작하기"}
        </button>
        <button className="btn btn-ghost w-full" onClick={() => setPicked(null)}>
          ← 다른 이름 고르기
        </button>
        {picked.claimed && <p className="text-center text-xs text-bark/70">PIN을 잊었다면 주최자에게 초기화를 부탁하세요</p>}
      </section>
    </div>
  );
}

// ---------------- Waiting ----------------

function Waiting({ name, code, onReload }: { name: string; code: string; onReload: () => void }) {
  return (
    <div className="space-y-5 fade-up">
      <Title />
      <section className="card p-6 text-center space-y-4">
        <div className="text-6xl">🎁</div>
        <h2 className="text-xl font-black text-forest">{name}, 등록 완료!</h2>
        <p className="text-bark">
          모두 모이면 주최자가 게임을 시작할 거예요.
          <br />
          시작되면 선물 상자를 열 수 있어요 🎄
        </p>
        <button className="btn btn-green w-full" onClick={onReload}>
          🔄 새로고침
        </button>
      </section>
      <LogoutLink code={code} onDone={onReload} />
    </div>
  );
}

function LogoutLink({ code, onDone }: { code: string; onDone: () => void }) {
  return (
    <button
      className="mx-auto block text-sm text-cream/60 underline"
      onClick={async () => {
        if (!confirm("로그아웃할까요? 다시 들어오려면 PIN이 필요해요.")) return;
        await api(`/api/rooms/${code}/login`, { method: "DELETE" }).catch(() => {});
        onDone();
      }}
    >
      로그아웃
    </button>
  );
}

// ---------------- Gift box ----------------

function GiftBox({ code, me, onDone }: { code: string; me: MeState; onDone: () => void }) {
  const [open, setOpen] = useState(false);

  async function tap() {
    if (open) return;
    setOpen(true);
    await api(`/api/rooms/${code}/me`, { method: "POST", json: { action: "open" } }).catch(() => {});
  }

  return (
    <div className="space-y-6 fade-up">
      <Title />
      <section className="card p-6 text-center space-y-5">
        <h2 className="text-xl font-black text-forest">{me.name}의 선물 상자가 도착했어요!</h2>
        <div className={`gift ${open ? "open" : "idle"}`} onClick={tap} role="button" aria-label="선물 상자 열기">
          <div className="gift-lid">
            <span className="gift-bow">🎀</span>
          </div>
          <div className="gift-base" />
          {open && (
            <div className="absolute inset-x-0 top-10 z-10 pop">
              <div className="text-5xl">🐻</div>
            </div>
          )}
        </div>
        {!open ? (
          <>
            <p className="text-bark">상자를 눌러서 열어보세요 👆</p>
            <button className="btn btn-red w-full" onClick={tap}>
              🎁 선물 상자 열기
            </button>
          </>
        ) : (
          <div className="space-y-4 pop" style={{ animationDelay: ".5s" }}>
            <p className="text-bark">내가 몰래 챙겨줄 친구는...</p>
            <p className="text-4xl font-black text-burgundy">{me.recipientName} 🎉</p>
            <p className="text-sm text-bark">절대 들키지 마세요! 🤫</p>
            <button className="btn btn-red w-full" onClick={onDone}>
              비밀 미션 받기 🕵️
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------- Main ----------------

function Main({ code, data, me, reload }: { code: string; data: RoomData; me: MeState; reload: () => void }) {
  const [chat, setChat] = useState<null | "giving" | "receiving">(null);
  const revealed = data.status === "revealed";

  async function post(json: Record<string, unknown>) {
    try {
      await api(`/api/rooms/${code}/me`, { method: "POST", json });
    } catch (e) {
      alert((e as Error).message);
    }
    reload();
  }

  if (chat) return <Chat code={code} thread={chat} recipientName={me.recipientName ?? ""} onClose={() => setChat(null)} />;

  const m = me.missions!;
  return (
    <div className="space-y-4 fade-up">
      <Title sub={`${me.name}의 마니또 수첩`} />

      {revealed && <Reveal code={code} />}

      <section className="card p-5 space-y-3">
        <h2 className="text-lg font-black text-forest">나의 마니또 🎁</h2>
        <div className="rounded-2xl bg-forest p-4 text-center text-cream">
          <p className="text-sm text-cream/80">내가 몰래 챙겨주는 친구</p>
          <p className="text-3xl font-black text-gold">{me.recipientName}</p>
        </div>
        <p className="rounded-xl bg-gold-light/40 p-3 text-center font-bold text-bark">
          빅베어 빌리지에서 마니또를 생각하며 $10 이하의 선물을 골라주세요!
        </p>
        <Check label="선물 구매 완료 🛍️" done={m.gift.done} disabled={revealed} onChange={(v) => post({ action: "mission", key: "gift", done: v })} />
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="text-lg font-black text-forest">나의 비밀 미션 🕵️</h2>
        <p className="text-xs text-bark/80">자연스럽게, 부담 없이! 못 해도 괜찮아요 😊</p>
        <Check tag="💝 친절 미션" label={m.kindness.text} done={m.kindness.done} disabled={revealed} onChange={(v) => post({ action: "mission", key: "kindness", done: v })} />
        <Check tag="🤪 웃음 미션" label={m.funny.text} done={m.funny.done} disabled={revealed} onChange={(v) => post({ action: "mission", key: "funny", done: v })} />
        <Check tag="🎁 공통 미션" label={m.gift.text} done={m.gift.done} disabled={revealed} onChange={(v) => post({ action: "mission", key: "gift", done: v })} />
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="text-lg font-black text-forest">익명 메시지 💌</h2>
        <button className="btn btn-green w-full justify-between" onClick={() => setChat("giving")}>
          <span>🎁 내가 챙겨주는 친구</span>
          <span className="text-gold">{me.recipientName} →</span>
        </button>
        <button className="btn btn-red w-full justify-between" onClick={() => setChat("receiving")}>
          <span>🐻 나를 챙겨주는 마니또</span>
          <span className="text-gold">??? →</span>
        </button>
        <p className="text-xs text-bark/80">보내는 사람 이름은 공개 전까지 절대 보이지 않아요</p>
      </section>

      <Guess data={data} me={me} disabled={revealed} onSave={(id) => post({ action: "guess", guessId: id })} />

      {!revealed && (
        <section className="card p-5 text-center space-y-2">
          <h2 className="text-lg font-black text-burgundy">🎉 최종 공개</h2>
          <p className="font-bold text-bark">아직 비밀이에요 🤫 토요일 마지막 점심에 공개됩니다!</p>
        </section>
      )}

      <LogoutLink code={code} onDone={reload} />
    </div>
  );
}

function Check({ tag, label, done, disabled, onChange }: { tag?: string; label: string; done: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      disabled={disabled}
      onClick={() => onChange(!done)}
      className={`flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left transition ${
        done ? "border-forest bg-forest/10" : "border-cream-dark bg-white"
      }`}
    >
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 text-lg ${done ? "border-forest bg-forest text-cream" : "border-bark/30"}`}>
        {done ? "✓" : ""}
      </span>
      <span className="flex-1">
        {tag && <span className="block text-xs font-bold text-burgundy">{tag}</span>}
        <span className={`font-bold ${done ? "text-forest line-through decoration-2" : ""}`}>{label}</span>
      </span>
    </button>
  );
}

function Guess({ data, me, disabled, onSave }: { data: RoomData; me: MeState; disabled: boolean; onSave: (id: string | null) => void }) {
  const others = data.participants.filter((p) => p.id !== me.id);
  const current = others.find((p) => p.id === me.guessId);
  return (
    <section className="card p-5 space-y-3">
      <h2 className="text-lg font-black text-forest">마니또 추리하기 🔍</h2>
      <p className="text-sm text-bark">
        나를 몰래 챙겨주는 마니또는 누구일까요? {disabled ? "" : "공개 전까지 언제든 바꿀 수 있어요."}
      </p>
      <p className="text-center font-black text-burgundy">{current ? `내 추리: ${current.name} 🕵️` : "아직 고르지 않았어요"}</p>
      <div className="grid grid-cols-3 gap-2">
        {others.map((p) => (
          <button
            key={p.id}
            disabled={disabled}
            onClick={() => onSave(p.id === me.guessId ? null : p.id)}
            className={`btn !min-h-12 !px-2 text-base ${p.id === me.guessId ? "btn-gold" : "btn-ghost"}`}
          >
            {p.name}
          </button>
        ))}
      </div>
    </section>
  );
}
