import { getRoom, requireParticipant, revealResults } from "@/lib/game";
import { handle, type Ctx } from "@/lib/route";

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const room = await getRoom((await params).code);
  await requireParticipant(room);
  return { results: await revealResults(room) };
});
