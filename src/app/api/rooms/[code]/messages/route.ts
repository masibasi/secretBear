import { getRoom, listMessages, requireParticipant, sendMessage } from "@/lib/game";
import { handle, jsonBody, type Ctx } from "@/lib/route";

export const GET = handle(async (req: Request, { params }: Ctx) => {
  const room = await getRoom((await params).code);
  const me = await requireParticipant(room);
  const url = new URL(req.url);
  return { messages: await listMessages(room, me, url.searchParams.get("thread"), url.searchParams.get("after")) };
});

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const room = await getRoom((await params).code);
  const me = await requireParticipant(room);
  const b = await jsonBody(req);
  await sendMessage(room, me, b.thread, b.body);
});
