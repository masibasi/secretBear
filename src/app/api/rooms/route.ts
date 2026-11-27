import { createRoom } from "@/lib/game";
import { handle, jsonBody } from "@/lib/route";

export const POST = handle(async (req: Request) => createRoom((await jsonBody(req)).names));
