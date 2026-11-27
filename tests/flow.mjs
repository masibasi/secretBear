// End-to-end flow test with 7 participants against a real `next start` server + Postgres.
// Usage: DATABASE_URL=postgres://... npm run build && npm run test:flow
import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const PORT = 3456;
const BASE = `http://localhost:${PORT}`;
const NAMES = ["지민", "서연", "민준", "하은", "도윤", "수아", "예준"];
let server;
let passed = 0;

function ok(cond, msg) {
  assert.ok(cond, msg);
  passed++;
  console.log("  ✓", msg);
}

async function startServer() {
  server = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], { env: process.env, stdio: "ignore", detached: true });
  server.on("exit", () => { if (!stopping) throw new Error("server exited unexpectedly (port in use?)"); });
  stopping = false;
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(BASE);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error("server did not start");
}
let stopping = false;
async function stopServer() {
  if (!server || server.exitCode !== null) return;
  stopping = true;
  const exited = new Promise((r) => server.once("exit", r));
  process.kill(-server.pid, "SIGTERM"); // whole process group
  await exited;
}

class Client {
  cookie = "";
  rawSetCookie = "";
  async req(method, path, json, headers = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(json ? { "content-type": "application/json" } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: json ? JSON.stringify(json) : undefined,
    });
    const set = res.headers.getSetCookie?.() ?? [];
    if (set.length) this.rawSetCookie = set.join("\n");
    for (const c of set) this.cookie = c.split(";")[0].endsWith("=") ? "" : c.split(";")[0];
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null, raw: text };
  }
}

async function main() {
  await startServer();
  const anon = new Client();

  console.log("\n[방 만들기]");
  ok((await anon.req("POST", "/api/rooms", { names: ["a", "a", "b"] })).status === 400, "중복 이름 거부");
  ok((await anon.req("POST", "/api/rooms", { names: ["a", "b"] })).status === 400, "2명 이하 거부");
  const created = await anon.req("POST", "/api/rooms", { names: NAMES });
  ok(created.status === 200 && created.data.code && created.data.adminKey, "7명 방 생성");
  const { code, adminKey } = created.data;
  const admin = (method, json, key = adminKey) => anon.req(method, `/api/rooms/${code}/admin`, json, { "x-admin-key": key });
  ok((await admin("GET", null, "wrong")).status === 403, "잘못된 주최자 키 거부");
  ok((await admin("GET")).status === 200, "주최자 화면 조회");

  console.log("\n[이름 선택 + PIN]");
  const roster = (await anon.req("GET", `/api/rooms/${code}`)).data.participants;
  ok(roster.length === 7 && roster.every((p) => Object.keys(p).sort().join() === "claimed,id,name"), "공개 명단은 id/name/claimed만 포함");
  const clients = {};
  const ids = {};
  for (const p of roster) {
    const c = new Client();
    const r = await c.req("POST", `/api/rooms/${code}/login`, { participantId: p.id, pin: "1234" + roster.indexOf(p) });
    assert.equal(r.status, 200, r.raw);
    clients[p.name] = c;
    ids[p.name] = p.id;
  }
  ok(true, "7명 모두 이름 선택 + PIN 설정");
  const sc = clients["지민"].rawSetCookie;
  ok(/HttpOnly/i.test(sc) && /Max-Age=31536000/.test(sc) && /SameSite=lax/i.test(sc), "HttpOnly 영구 세션 쿠키 발급");
  const thief = new Client();
  const steal = await thief.req("POST", `/api/rooms/${code}/login`, { participantId: ids["서연"], pin: "9999" });
  ok(steal.status === 401 && !thief.cookie, "이미 선택된 이름은 다른 PIN으로 가져갈 수 없음");
  ok((await anon.req("GET", `/api/rooms/${code}`)).data.participants.every((p) => p.claimed), "모두 claimed 표시");

  console.log("\n[시작 전 비공개]");
  const pre = (await clients["지민"].req("GET", `/api/rooms/${code}`)).data;
  ok(pre.status === "lobby" && pre.me.recipientName === null && pre.me.missions === null, "시작 전 마니또/미션 없음");
  ok((await clients["지민"].req("GET", `/api/rooms/${code}/messages?thread=giving`)).status === 400, "시작 전 메시지 불가");
  ok((await clients["지민"].req("GET", `/api/rooms/${code}/reveal`)).status === 403, "시작 전 결과 비공개");

  console.log("\n[마니또 배정]");
  ok((await anon.req("POST", `/api/rooms/${code}/admin`, { action: "start" })).status === 403, "주최자 키 없이 시작 불가");
  ok((await admin("POST", { action: "start" })).status === 200, "주최자 게임 시작");
  ok((await admin("POST", { action: "start" })).status === 409, "재시작(재배정) 차단");

  const assign = {};
  const states = {};
  for (const n of NAMES) {
    const r = await clients[n].req("GET", `/api/rooms/${code}`);
    states[n] = r.data.me;
    assign[n] = r.data.me.recipientName;
    const leaked = ["recipient_id", "recipientId", "giver", "giverId", "pin_hash"].filter((k) => r.raw.includes(k));
    assert.deepEqual(leaked, [], `leak in ${n}'s state: ${leaked}`);
  }
  ok(NAMES.every((n) => assign[n] && assign[n] !== n), "아무도 자기 자신을 뽑지 않음");
  ok(new Set(Object.values(assign)).size === 7, "받는 사람 중복 없음 (모두 정확히 1번씩 받음)");
  let cur = NAMES[0], len = 0;
  do { cur = assign[cur]; len++; } while (cur !== NAMES[0] && len < 10);
  ok(len === 7, "하나의 원형(7명 순환) 배정");
  ok(new Set(NAMES.map((n) => states[n].missions.kindness.text)).size === 7, "친절 미션 중복 없음");
  ok(new Set(NAMES.map((n) => states[n].missions.funny.text)).size === 7, "웃음 미션 중복 없음");
  ok(NAMES.every((n) => states[n].missions.gift.text.includes("$10")), "공통 선물 미션 배정");
  ok(NAMES.every((n) => !states[n].boxOpened), "선물 상자 아직 안 열림");
  await clients["지민"].req("POST", `/api/rooms/${code}/me`, { action: "open" });
  ok((await clients["지민"].req("GET", `/api/rooms/${code}`)).data.me.boxOpened, "선물 상자 열림 상태 저장");

  console.log("\n[익명 메시지]");
  const giverOf = Object.fromEntries(NAMES.map((n) => [assign[n], n]));
  const A = "지민", B = assign[A];
  const s1 = await clients[A].req("POST", `/api/rooms/${code}/messages`, { thread: "giving", body: "좋아하는 간식 뭐야? 🍫" });
  ok(s1.status === 200, `${A} → ${B} 익명 메시지 전송`);
  const bRecv = await clients[B].req("GET", `/api/rooms/${code}/messages?thread=receiving`);
  ok(bRecv.data.messages.length === 1 && bRecv.data.messages[0].mine === false, `${B}가 마니또 대화방에서 수신`);
  ok(Object.keys(bRecv.data.messages[0]).sort().join() === "at,body,id,mine", "메시지 응답은 id/body/at/mine만 포함");
  ok(!bRecv.raw.includes(A) && !bRecv.raw.includes(ids[A]), "수신자 응답에 보낸 사람 이름/ID 없음");
  await clients[B].req("POST", `/api/rooms/${code}/messages`, { thread: "receiving", body: "초콜릿 좋아해! 넌 누구야?" });
  const aGive = await clients[A].req("GET", `/api/rooms/${code}/messages?thread=giving`);
  ok(aGive.data.messages.length === 2 && aGive.data.messages[1].mine === false, `${A}가 ${B}의 답장 수신`);
  const after = await clients[A].req("GET", `/api/rooms/${code}/messages?thread=giving&after=${aGive.data.messages[0].id}`);
  ok(after.data.messages.length === 1, "after 커서로 새 메시지만 폴링");
  let leak = false;
  for (const n of NAMES) {
    if (n === A || n === B) continue;
    for (const t of ["giving", "receiving"]) {
      const r = await clients[n].req("GET", `/api/rooms/${code}/messages?thread=${t}`);
      if (r.raw.includes("간식") || r.raw.includes("초콜릿")) leak = true;
    }
  }
  ok(!leak, "다른 5명은 이 대화를 볼 수 없음");
  ok((await anon.req("GET", `/api/rooms/${code}/messages?thread=giving`)).status === 401, "비로그인 메시지 조회 차단");
  ok((await clients[A].req("POST", `/api/rooms/${code}/messages`, { thread: "giving", body: "x".repeat(501) })).status === 400, "500자 초과 거부");

  console.log("\n[미션 / 추리]");
  await clients[A].req("POST", `/api/rooms/${code}/me`, { action: "mission", key: "kindness", done: true });
  await clients[A].req("POST", `/api/rooms/${code}/me`, { action: "mission", key: "gift", done: true });
  ok((await clients[A].req("POST", `/api/rooms/${code}/me`, { action: "guess", guessId: ids[A] })).status === 400, "자기 자신 추리 거부");
  for (const n of NAMES) {
    const wrong = NAMES.find((x) => x !== n && x !== giverOf[n]);
    await clients[n].req("POST", `/api/rooms/${code}/me`, { action: "guess", guessId: ids[wrong] });
  }
  // Change guesses: first 4 people switch to the correct answer.
  for (const n of NAMES.slice(0, 4)) await clients[n].req("POST", `/api/rooms/${code}/me`, { action: "guess", guessId: ids[giverOf[n]] });
  const aState = (await clients[A].req("GET", `/api/rooms/${code}`)).data.me;
  ok(aState.missions.kindness.done && aState.missions.gift.done && !aState.missions.funny.done, "미션 완료 체크 저장");
  ok(aState.guessId === ids[giverOf[A]], "추리 변경 저장");

  console.log("\n[PIN 시도 제한]");
  const last = NAMES[6];
  const attacker = new Client();
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await attacker.req("POST", `/api/rooms/${code}/login`, { participantId: ids[last], pin: "0000" })).status);
  ok(codes.slice(0, 4).every((s) => s === 401) && codes[4] === 429, "5번 틀리면 잠금");
  const locked = await attacker.req("POST", `/api/rooms/${code}/login`, { participantId: ids[last], pin: "12346" });
  ok(locked.status === 429 && !attacker.cookie, "잠금 중에는 올바른 PIN도 거부");
  ok((await clients[last].req("GET", `/api/rooms/${code}`)).data.me?.name === last, "기존 세션은 계속 유지");

  console.log("\n[서버 재시작 후 유지]");
  await stopServer();
  await startServer();
  let same = true;
  for (const n of NAMES) {
    const r = await clients[n].req("GET", `/api/rooms/${code}`);
    if (r.data.me?.recipientName !== assign[n]) same = false;
  }
  ok(same, "재시작 후 자동 로그인 + 배정 동일");
  const msgs = await clients[B].req("GET", `/api/rooms/${code}/messages?thread=receiving`);
  ok(msgs.data.messages.length === 2, "재시작 후 메시지 유지");
  const relog = new Client();
  ok((await relog.req("POST", `/api/rooms/${code}/login`, { participantId: ids["서연"], pin: "12341" })).status === 200, "세션 분실 시 이름+PIN으로 재로그인");
  ok((await relog.req("GET", `/api/rooms/${code}`)).data.me.recipientName === assign["서연"], "재로그인 후 같은 마니또");
  await admin("POST", { action: "resetPin", participantId: ids[last] });
  ok((await clients[last].req("GET", `/api/rooms/${code}`)).data.me === null, "주최자 PIN 초기화 시 세션 해제");
  ok((await clients[last].req("POST", `/api/rooms/${code}/login`, { participantId: ids[last], pin: "5555" })).status === 200, "초기화 후 새 PIN으로 다시 선택");
  ok((await clients[last].req("GET", `/api/rooms/${code}`)).data.me.recipientName === assign[last], "PIN 초기화해도 배정 유지");

  console.log("\n[최종 공개]");
  ok((await clients[A].req("GET", `/api/rooms/${code}/reveal`)).status === 403, "공개 전 결과 조회 차단");
  ok((await admin("POST", { action: "reveal" })).status === 400, "확인 없이 공개 불가");
  ok((await anon.req("POST", `/api/rooms/${code}/admin`, { action: "reveal", confirm: "공개" })).status === 403, "주최자 아니면 공개 불가");
  ok((await admin("POST", { action: "reveal", confirm: "공개" })).status === 200, "주최자 확인 후 공개");
  ok((await anon.req("GET", `/api/rooms/${code}/reveal`)).status === 401, "비로그인은 결과 조회 불가");
  const res = (await clients[B].req("GET", `/api/rooms/${code}/reveal`)).data.results;
  ok(res.length === 7 && res.every((r) => r.recipientName === assign[r.name]), "공개 결과 = 저장된 배정");
  ok(res.every((r) => r.manittoName === giverOf[r.name]), "각자의 마니또 공개");
  ok(res.filter((r) => r.guessedRight).map((r) => r.name).sort().join() === NAMES.slice(0, 4).sort().join(), "추리 정답 여부 정확");
  const ra = res.find((r) => r.name === A);
  ok(ra.missions[0].done && !ra.missions[1].done && ra.missions[2].done, "미션 완료 상태 공개");
  ok((await clients[A].req("POST", `/api/rooms/${code}/me`, { action: "guess", guessId: ids[B] })).status === 400, "공개 후 추리 변경 불가");
  ok((await admin("POST", { action: "start" })).status === 409, "공개 후에도 재배정 불가");

  console.log(`\n✅ ${passed} checks passed`);
}

main()
  .catch((e) => {
    console.error("\n❌ FAILED:", e.message);
    process.exitCode = 1;
  })
  .finally(() => server && stopServer());
