import { handle } from "./app.ts";
import type { Seed } from "./demo.ts";
import type { DeskConfig, Env } from "./types.ts";

export function serveDesk(config: DeskConfig, seed: Seed | null): ExportedHandler<Env> {
  return { fetch: (request, env) => handle(request, env, config, seed) };
}
