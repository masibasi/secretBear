import "server-only";
import postgres from "postgres";

declare global {
  var __sql: postgres.Sql | undefined;
}

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const local = /localhost|127\.0\.0\.1/.test(url);
  return postgres(url, {
    prepare: false, // required for Supabase transaction pooler
    max: 5,
    idle_timeout: 20,
    ssl: local ? false : "require",
  });
}

export function sql(): postgres.Sql {
  if (!globalThis.__sql) globalThis.__sql = create();
  return globalThis.__sql;
}
