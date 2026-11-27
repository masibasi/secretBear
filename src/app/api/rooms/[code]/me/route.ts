import { getRoom, requireParticipant, updateMe } from "@/lib/game";
import { handle, jsonBody, type Ctx } from "@/lib/route";

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const room = await getRoom((await params).code);
  const me = await requireParticipant(room);
  await updateMe(room, me, await jsonBody(req));
});
