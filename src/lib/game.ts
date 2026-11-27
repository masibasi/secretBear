import "server-only";
import { cookies } from "next/headers";
import { sql } from "./db";
import { COMMON_MISSION, FUNNY_MISSIONS, KINDNESS_MISSIONS, MAX_PLAYERS, MIN_PLAYERS } from "./missions";
import { hashPin, randomCode, randomToken, safeEqualHex, sha256, shuffle, verifyPin } from "./security";

export class GameError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export type Room = { id: string; code: string; admin_key_hash: string; status: "lobby" | "started" | "revealed" };

const MAX_FAILS = 5;
const LOCK_MINUTES = 5;
const cookieName = (code: string) => `sb_${code}`;

export async function getRoom(code: string): Promise<Room> {
  if (!/^[a-z0-9]{6,20}$/.test(code)) throw new GameError("방을 찾을 수 없어요", 404);
  const [room] = await sql()<Room[]>`select id, code, admin_key_hash, status from secret_bear.rooms where code = ${code}`;
  if (!room) throw new GameError("방을 찾을 수 없어요", 404);
  return room;
}

// ---------- Room creation ----------

export async function createRoom(rawNames: unknown) {
  if (!Array.isArray(rawNames)) throw new GameError("이름 목록이 필요해요");
  const names = rawNames.map((n) => String(n ?? "").trim()).filter(Boolean);
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS)
    throw new GameError(`참가자는 ${MIN_PLAYERS}~${MAX_PLAYERS}명이어야 해요`);
  if (names.some((n) => n.length > 20)) throw new GameError("이름은 20자 이하로 적어주세요");
  if (new Set(names).size !== names.length) throw new GameError("같은 이름이 있어요");

  const code = randomCode();
  const adminKey = randomToken(24);
  await sql().begin(async (tx) => {
    const [room] = await tx<{ id: string }[]>`
      insert into secret_bear.rooms (code, admin_key_hash) values (${code}, ${sha256(adminKey)}) returning id`;
    for (let i = 0; i < names.length; i++) {
      await tx`insert into secret_bear.participants (room_id, name, sort) values (${room.id}, ${names[i]}, ${i})`;
    }
  });
  return { code, adminKey };
}

// ---------- Participant auth ----------

async function setSession(code: string, participantId: string) {
  const token = randomToken();
  await sql()`insert into secret_bear.sessions (token_hash, participant_id) values (${sha256(token)}, ${participantId})`;
  (await cookies()).set(cookieName(code), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export type Me = {
  id: string;
  name: string;
  recipient_id: string | null;
  kindness_mission: string | null;
  funny_mission: string | null;
  kindness_done: boolean;
  funny_done: boolean;
  gift_done: boolean;
  box_opened: boolean;
  guess_id: string | null;
};

export async function currentParticipant(room: Room): Promise<Me | null> {
  const token = (await cookies()).get(cookieName(room.code))?.value;
  if (!token) return null;
  const [p] = await sql()<Me[]>`
    select p.id, p.name, p.recipient_id, p.kindness_mission, p.funny_mission,
           p.kindness_done, p.funny_done, p.gift_done, p.box_opened, p.guess_id
    from secret_bear.sessions s join secret_bear.participants p on p.id = s.participant_id
    where s.token_hash = ${sha256(token)} and p.room_id = ${room.id}`;
  return p ?? null;
}

export async function requireParticipant(room: Room): Promise<Me> {
  const me = await currentParticipant(room);
  if (!me) throw new GameError("다시 로그인해주세요", 401);
  return me;
}

function validPin(pin: unknown): string {
  const s = String(pin ?? "");
  if (!/^\d{4,6}$/.test(s)) throw new GameError("PIN은 숫자 4~6자리예요");
  return s;
}

/** Claim an unclaimed name (sets PIN) or log back in to a claimed one. */
export async function claimOrLogin(room: Room, participantId: unknown, pinRaw: unknown) {
  const pin = validPin(pinRaw);
  const pid = String(participantId ?? "");
  const [p] = await sql()<{ id: string; pin_hash: string | null; failed_attempts: number; locked_until: Date | null }[]>`
    select id, pin_hash, failed_attempts, locked_until from secret_bear.participants
    where id::text = ${pid} and room_id = ${room.id}`;
  if (!p) throw new GameError("참가자를 찾을 수 없어요", 404);

  if (!p.pin_hash) {
    // Atomic claim: only succeeds if still unclaimed.
    const rows = await sql()`
      update secret_bear.participants set pin_hash = ${hashPin(pin)}, claimed_at = now()
      where id = ${p.id} and pin_hash is null returning id`;
    if (rows.length === 0) throw new GameError("이미 다른 사람이 선택한 이름이에요", 409);
    await setSession(room.code, p.id);
    return { claimed: true };
  }

  if (p.locked_until && p.locked_until > new Date()) {
    const mins = Math.ceil((p.locked_until.getTime() - Date.now()) / 60000);
    throw new GameError(`PIN을 너무 많이 틀렸어요. ${mins}분 후에 다시 시도해주세요`, 429);
  }
  if (!verifyPin(pin, p.pin_hash)) {
    const fails = p.failed_attempts + 1;
    if (fails >= MAX_FAILS) {
      await sql()`update secret_bear.participants set failed_attempts = 0,
        locked_until = now() + ${`${LOCK_MINUTES} minutes`}::interval where id = ${p.id}`;
      throw new GameError(`PIN을 ${MAX_FAILS}번 틀려서 ${LOCK_MINUTES}분간 잠겼어요`, 429);
    }
    await sql()`update secret_bear.participants set failed_attempts = ${fails} where id = ${p.id}`;
    throw new GameError(`PIN이 틀렸어요 (${MAX_FAILS - fails}번 남음)`, 401);
  }
  await sql()`update secret_bear.participants set failed_attempts = 0, locked_until = null where id = ${p.id}`;
  await setSession(room.code, p.id);
  return { claimed: false };
}

export async function logout(room: Room) {
  const jar = await cookies();
  const token = jar.get(cookieName(room.code))?.value;
  if (token) await sql()`delete from secret_bear.sessions where token_hash = ${sha256(token)}`;
  jar.delete(cookieName(room.code));
}

// ---------- Public / personal state ----------

export async function publicRoster(room: Room) {
  return sql()<{ id: string; name: string; claimed: boolean }[]>`
    select id, name, (pin_hash is not null) as claimed from secret_bear.participants
    where room_id = ${room.id} order by sort`;
}

export async function myState(room: Room, me: Me) {
  const started = room.status !== "lobby";
  let recipientName: string | null = null;
  if (started && me.recipient_id) {
    const [r] = await sql()<{ name: string }[]>`select name from secret_bear.participants where id = ${me.recipient_id}`;
    recipientName = r?.name ?? null;
  }
  return {
    id: me.id,
    name: me.name,
    boxOpened: me.box_opened,
    recipientName: started ? recipientName : null,
    missions: started
      ? {
          kindness: { text: me.kindness_mission, done: me.kindness_done },
          funny: { text: me.funny_mission, done: me.funny_done },
          gift: { text: COMMON_MISSION, done: me.gift_done },
        }
      : null,
    guessId: me.guess_id,
  };
}

export async function updateMe(room: Room, me: Me, body: Record<string, unknown>) {
  if (room.status === "lobby") throw new GameError("아직 게임이 시작되지 않았어요");
  const action = body.action;
  if (action === "open") {
    await sql()`update secret_bear.participants set box_opened = true where id = ${me.id}`;
    return;
  }
  if (room.status === "revealed") throw new GameError("이미 결과가 공개됐어요");
  if (action === "mission") {
    const done = body.done === true;
    if (body.key === "kindness") await sql()`update secret_bear.participants set kindness_done = ${done} where id = ${me.id}`;
    else if (body.key === "funny") await sql()`update secret_bear.participants set funny_done = ${done} where id = ${me.id}`;
    else if (body.key === "gift") await sql()`update secret_bear.participants set gift_done = ${done} where id = ${me.id}`;
    else throw new GameError("알 수 없는 미션이에요");
    return;
  }
  if (action === "guess") {
    const gid = body.guessId == null ? null : String(body.guessId);
    if (gid === me.id) throw new GameError("자기 자신은 고를 수 없어요");
    if (gid) {
      const [ok] = await sql()`select 1 from secret_bear.participants where id::text = ${gid} and room_id = ${room.id}`;
      if (!ok) throw new GameError("참가자를 찾을 수 없어요");
    }
    await sql()`update secret_bear.participants set guess_id = ${gid} where id = ${me.id}`;
    return;
  }
  throw new GameError("알 수 없는 요청이에요");
}

// ---------- Messages ----------

/** giving = thread where I am the giver (to my recipient); receiving = thread from my secret manitto. */
async function threadGiver(room: Room, me: Me, thread: unknown): Promise<{ giverId: string; iAmGiver: boolean }> {
  if (room.status === "lobby") throw new GameError("아직 게임이 시작되지 않았어요");
  if (thread === "giving") return { giverId: me.id, iAmGiver: true };
  if (thread === "receiving") {
    const [g] = await sql()<{ id: string }[]>`select id from secret_bear.participants where recipient_id = ${me.id}`;
    if (!g) throw new GameError("마니또를 찾을 수 없어요");
    return { giverId: g.id, iAmGiver: false };
  }
  throw new GameError("알 수 없는 대화방이에요");
}

export async function listMessages(room: Room, me: Me, thread: unknown, afterRaw: unknown) {
  const { giverId, iAmGiver } = await threadGiver(room, me, thread);
  const after = Number.isFinite(Number(afterRaw)) ? Number(afterRaw) : 0;
  const rows = await sql()<{ id: string; from_giver: boolean; body: string; created_at: Date }[]>`
    select id, from_giver, body, created_at from secret_bear.messages
    where giver_id = ${giverId} and id > ${after} order by id limit 200`;
  // Only id, text, time and "mine" — never any participant identifier.
  return rows.map((m) => ({
    id: Number(m.id),
    mine: m.from_giver === iAmGiver,
    body: m.body,
    at: m.created_at.toISOString(),
  }));
}

export async function sendMessage(room: Room, me: Me, thread: unknown, bodyRaw: unknown) {
  const body = String(bodyRaw ?? "").trim();
  if (!body) throw new GameError("메시지를 입력해주세요");
  if (body.length > 500) throw new GameError("메시지는 500자 이하로 적어주세요");
  const { giverId, iAmGiver } = await threadGiver(room, me, thread);
  await sql()`insert into secret_bear.messages (room_id, giver_id, from_giver, body)
    values (${room.id}, ${giverId}, ${iAmGiver}, ${body})`;
}

// ---------- Organizer ----------

export function requireAdmin(room: Room, key: string | null) {
  if (!key || !safeEqualHex(sha256(key), room.admin_key_hash)) throw new GameError("주최자 권한이 없어요", 403);
}

export async function adminView(room: Room) {
  const roster = await publicRoster(room);
  return { code: room.code, status: room.status, participants: roster };
}

export async function startGame(room: Room) {
  await sql().begin(async (tx) => {
    // Lock the room row; only a lobby room can be started → assignments are generated exactly once.
    const [r] = await tx<{ status: string }[]>`select status from secret_bear.rooms where id = ${room.id} for update`;
    if (r.status !== "lobby") throw new GameError("이미 시작된 게임이에요", 409);
    const people = await tx<{ id: string }[]>`select id from secret_bear.participants where room_id = ${room.id}`;
    const order = shuffle(people.map((p) => p.id));
    const kind = shuffle(KINDNESS_MISSIONS);
    const fun = shuffle(FUNNY_MISSIONS);
    for (let i = 0; i < order.length; i++) {
      await tx`update secret_bear.participants set recipient_id = ${order[(i + 1) % order.length]},
        kindness_mission = ${kind[i]}, funny_mission = ${fun[i]} where id = ${order[i]}`;
    }
    await tx`update secret_bear.rooms set status = 'started', started_at = now() where id = ${room.id}`;
  });
}

export async function revealGame(room: Room) {
  const rows = await sql()`update secret_bear.rooms set status = 'revealed', revealed_at = now()
    where id = ${room.id} and status = 'started' returning id`;
  if (rows.length === 0) throw new GameError("시작된 게임만 공개할 수 있어요", 409);
}

export async function resetPin(room: Room, participantId: unknown) {
  const pid = String(participantId ?? "");
  const rows = await sql()<{ id: string }[]>`
    update secret_bear.participants set pin_hash = null, claimed_at = null, failed_attempts = 0, locked_until = null
    where id::text = ${pid} and room_id = ${room.id} returning id`;
  if (rows.length === 0) throw new GameError("참가자를 찾을 수 없어요", 404);
  await sql()`delete from secret_bear.sessions where participant_id = ${rows[0].id}`;
}

// ---------- Reveal ----------

export async function revealResults(room: Room) {
  if (room.status !== "revealed") throw new GameError("아직 비밀이에요 🤫", 403);
  const people = await sql()<
    (Me & { sort: number })[]
  >`select id, name, sort, recipient_id, kindness_mission, funny_mission, kindness_done, funny_done,
       gift_done, box_opened, guess_id from secret_bear.participants where room_id = ${room.id} order by sort`;
  const byId = new Map(people.map((p) => [p.id, p]));
  return people.map((p) => {
    const giver = people.find((g) => g.recipient_id === p.id);
    return {
      name: p.name,
      recipientName: p.recipient_id ? byId.get(p.recipient_id)?.name ?? null : null,
      missions: [
        { text: p.kindness_mission, done: p.kindness_done },
        { text: p.funny_mission, done: p.funny_done },
        { text: COMMON_MISSION, done: p.gift_done },
      ],
      guessName: p.guess_id ? byId.get(p.guess_id)?.name ?? null : null,
      guessedRight: !!giver && p.guess_id === giver.id,
      manittoName: giver?.name ?? null,
    };
  });
}
