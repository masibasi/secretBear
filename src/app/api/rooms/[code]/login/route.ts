import { claimOrLogin, getRoom, logout } from "@/lib/game";
import { handle, jsonBody, type Ctx } from "@/lib/route";

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const room = await getRoom((await params).code);
  const b = await jsonBody(req);
  return claimOrLogin(room, b.participantId, b.pin);
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  await logout(await getRoom((await params).code));
});
