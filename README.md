# Secret Bear 🐻

빅베어 땡스기빙 여행(2026.11.27–28)을 위한 비밀 마니또 웹앱. Next.js + TypeScript + Tailwind, Postgres (Neon 또는 Supabase), Vercel.

## 배포 (약 5분)

DB는 Postgres면 아무거나 됩니다. 테이블은 전부 `secret_bear` 스키마 안에 만들어져서 기존 DB에 같이 써도 다른 테이블과 섞이지 않아요.

**방법 A — Vercel 안에서 무료 Postgres(Neon) 만들기 (추천)**
1. Vercel → Add New Project → 이 GitHub 레포 import → Deploy (첫 배포는 DB가 없어 동작 안 해도 OK)
2. 프로젝트 → **Storage** → Create Database → **Neon (Serverless Postgres)** → 무료 플랜 → 이 프로젝트에 Connect
   → `DATABASE_URL`이 자동으로 들어갑니다.
3. Storage의 DB → **Open in Neon** → **SQL Editor**에 `supabase/migration.sql` 전체 붙여넣고 Run
4. Deployments → 최신 배포 **Redeploy**

**방법 B — 이미 있는 Supabase 프로젝트 재사용**
1. 기존 프로젝트 SQL Editor에서 `supabase/migration.sql` Run (`secret_bear` 스키마만 새로 생김)
2. Connect → **Transaction pooler** 연결 문자열(포트 6543) 복사, 비밀번호 채우기
3. Vercel 프로젝트 Environment Variables에 `DATABASE_URL`로 넣고 Deploy

환경변수는 `DATABASE_URL` 하나뿐입니다 (`.env.example` 참고). 서버에서만 사용됩니다.

## 사용법

1. 배포된 주소 접속 → 친구 7명 이름 입력 → **게임 방 만들기**
2. **참가자 링크**를 카카오톡에 공유, **주최자 링크**는 본인만 보관
3. 친구들이 이름 선택 + PIN 설정 → 주최자 화면에서 **게임 시작** (배정은 한 번만, 되돌릴 수 없음)
4. 각자 선물 상자를 열어 마니또와 미션 확인, 익명 메시지, 추리
5. 토요일 점심에 주최자 화면에서 **결과 공개하기** → 확인

PIN을 잊은 친구는 주최자 화면에서 **PIN 초기화** 후 다시 이름을 고르면 됩니다 (배정·미션·메시지는 유지).

## 개발

```bash
npm install
cp .env.example .env.local   # DATABASE_URL 설정 (로컬 Postgres 가능)
npm run dev
```

검사: `npm run typecheck`, `npm run lint`, `npm run build`,
`DATABASE_URL=... npm run test:flow` (7명 전체 흐름 E2E, 57개 검사).

## 보안 메모

- PIN은 scrypt 해시, 5회 실패 시 5분 잠금
- 세션: 랜덤 토큰을 HttpOnly 쿠키(1년)로, DB에는 SHA-256 해시만 저장
- 주최자 키도 해시로만 저장, 모든 주최자 동작은 서버에서 검증
- 메시지 API는 `id/body/at/mine`만 반환 — 보낸 사람 정보 없음
- 배정은 `lobby` 상태에서 행 잠금 트랜잭션으로 한 번만 생성
- 모든 테이블 RLS 활성화(정책 없음) → Supabase 공개 API로는 접근 불가
