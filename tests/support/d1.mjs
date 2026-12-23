// The part of Cloudflare's D1 the desks use, over Node's own SQLite.

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const schema = readFileSync(new URL("../../desk-kit/schema.sql", import.meta.url), "utf8");

class Statement {
  constructor(db, sql, values = []) {
    this.db = db;
    this.sql = sql;
    this.values = values;
  }

  bind(...values) {
    return new Statement(this.db, this.sql, values);
  }

  async first() {
    return this.db.prepare(this.sql).get(...this.values) ?? null;
  }

  async all() {
    return { results: this.db.prepare(this.sql).all(...this.values) };
  }

  async run() {
    return this.runNow();
  }

  runNow() {
    const { changes } = this.db.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(changes) } };
  }
}

export function openD1(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec(schema);
  return {
    prepare: (sql) => new Statement(db, sql),
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const results = statements.map((statement) => statement.runNow());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
