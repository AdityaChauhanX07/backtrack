import type { Vault } from "./crypto.ts";
import type { DeskConfig, Env } from "./types.ts";

export interface Context {
  request: Request;
  url: URL;
  env: Env;
  db: D1Database;
  config: DeskConfig;
  vault: Vault;
  // A keyed hash of the caller's address, so limits work without storing addresses.
  visitor: string;
}

export const networkUrl = (config: DeskConfig) => `${config.origin}/${config.network}`;

export function audit(db: D1Database, actor: string, action: string, ref: string): D1PreparedStatement {
  return db
    .prepare("INSERT INTO audit (at, actor, action, ref) VALUES (?, ?, ?, ?)")
    .bind(new Date().toISOString(), actor, action, ref);
}
