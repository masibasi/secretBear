import { currentParticipant, getRoom, myState, publicRoster } from "@/lib/game";
import { handle, type Ctx } from "@/lib/route";

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const room = await getRoom((await params).code);
  const me = await currentParticipant(room);
  return {
    status: room.status,
    participants: await publicRoster(room),
    me: me ? await myState(room, me) : null,
  };
});
