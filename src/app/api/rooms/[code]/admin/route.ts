import { adminView, GameError, getRoom, requireAdmin, resetPin, revealGame, startGame } from "@/lib/game";
import { handle, jsonBody, type Ctx } from "@/lib/route";

export const GET = handle(async (req: Request, { params }: Ctx) => {
  const room = await getRoom((await params).code);
  requireAdmin(room, req.headers.get("x-admin-key"));
  return adminView(room);
});

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const room = await getRoom((await params).code);
  requireAdmin(room, req.headers.get("x-admin-key"));
  const b = await jsonBody(req);
  if (b.action === "start") return startGame(room);
  if (b.action === "reveal") {
    if (b.confirm !== "공개") throw new GameError("공개 확인이 필요해요");
    return revealGame(room);
  }
  if (b.action === "resetPin") return resetPin(room, b.participantId);
  throw new GameError("알 수 없는 요청이에요");
});
