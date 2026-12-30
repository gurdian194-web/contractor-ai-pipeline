import { DatabaseSync } from "node:sqlite";
import type { SqlDb, SqlStatement } from "./db";

class NodeStatement implements SqlStatement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly params: unknown[] = [],
  ) {}

  bind(...values: unknown[]): SqlStatement {
    return new NodeStatement(this.db, this.sql, values);
  }

  async first<T = Record<string, unknown>>(): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.params) as T | undefined;
    return row ?? null;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
    const results = this.db.prepare(this.sql).all(...this.params) as T[];
    return { results };
  }

  async run(): Promise<unknown> {
    return this.db.prepare(this.sql).run(...this.params);
  }
}

export function openSqlite(path: string): SqlDb {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON");
  return {
    prepare(sql: string) {
      return new NodeStatement(db, sql);
    },
    exec(sql: string) {
      db.exec(sql);
      return Promise.resolve();
    },
  };
}
