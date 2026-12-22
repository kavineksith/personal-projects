// src/ts/core/repo-history.ts
// History repository — the v2.0 port of v1.x history-service.ts, running on
// the client's sql.js database with parameterized queries only.
//
// Ported service rules:
//   - list(): same where/order/pagination semantics as the Prisma version
//     (LIKE-based case-insensitive ASCII search on expression + result);
//   - evaluateAndStore(): the expression is evaluated by the same pure math
//     engine and BOTH the formatted result and any error are stored;
//   - setStarred honors the REQUESTED value (API-09);
//   - importEntry trusts the caller-provided result (bulk import, API-08);
//   - expression/mode/angleUnit validated by createHistoryEntrySchema at
//     every write boundary (API-02, API-06).

import type { IxmiqoraDb } from "./db";
import { createHistoryEntrySchema, type CalculatorMode } from "./validation";
import { tryEvaluate, formatResult, type AngleUnit } from "../../../engine/index";

export interface HistoryRow {
  id: string;
  expression: string;
  result: string;
  mode: string;
  angleUnit: string | null;
  error: string | null;
  starred: boolean;
  createdAt: string;
}

export interface HistoryListResult {
  items: HistoryRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface HistoryListQuery {
  mode?: string;
  search?: string;
  starred?: boolean;
  sort?: "createdAt_asc" | "createdAt_desc";
  page: number;
  pageSize: number;
}

function rowToHistory(row: Record<string, unknown>): HistoryRow {
  return {
    id: String(row.id),
    expression: String(row.expression),
    result: String(row.result),
    mode: String(row.mode),
    angleUnit: row.angle_unit === null ? null : String(row.angle_unit),
    error: row.error === null ? null : String(row.error),
    starred: Number(row.starred) === 1,
    createdAt: String(row.created_at),
  };
}

export interface HistoryRepo {
  list(query: HistoryListQuery): HistoryListResult;
  get(id: string): HistoryRow | null;
  /** Evaluate the expression with the math engine and store the result. */
  evaluateAndStore(
    expression: string,
    mode: CalculatorMode,
    angleUnit: string,
  ): HistoryRow | null;
  /** Insert an entry trusting the caller-provided result (bulk import). */
  importEntry(input: {
    expression: string;
    result: string;
    mode: CalculatorMode;
    angleUnit?: string | null;
    error?: string | null;
  }): HistoryRow | null;
  setStarred(id: string, starred: boolean): HistoryRow | null;
  /** Returns null when the id does not exist. */
  delete(id: string): { deleted: string } | null;
  clearAll(): { cleared: true };
  exportHistory(): HistoryRow[];
}

export function createHistoryRepo(db: IxmiqoraDb): HistoryRepo {
  return {
    list(query) {
      const where: string[] = [];
      const params: unknown[] = [];
      if (query.mode) {
        where.push("mode = ?");
        params.push(query.mode);
      }
      if (query.starred !== undefined) {
        where.push("starred = ?");
        params.push(query.starred ? 1 : 0);
      }
      if (query.search) {
        // NOTE (API-19/DB-06): v1.x used Prisma's `contains`, which maps to
        // LIKE — case-insensitive for ASCII. Same semantics here ("sin"
        // matches "SIN(30)"). Wildcards in the term are escaped.
        const term = `%${db.likeEscape(query.search)}%`;
        where.push("(expression LIKE ? ESCAPE '\\' OR result LIKE ? ESCAPE '\\')");
        params.push(term, term);
      }
      const whereSql = where.length > 0 ? "WHERE " + where.join(" AND ") : "";
      const orderBy =
        query.sort === "createdAt_asc" ? "created_at ASC" : "created_at DESC";
      const page = Math.max(1, query.page ?? 1);
      const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
      const items = db
        .all(
          `SELECT * FROM calculation_history ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
          [...params, pageSize, (page - 1) * pageSize],
        )
        .map(rowToHistory);
      const countRow = db.get(
        `SELECT COUNT(*) AS n FROM calculation_history ${whereSql}`,
        params,
      );
      return { items, total: Number(countRow?.n ?? 0), page, pageSize };
    },

    get(id) {
      const row = db.get("SELECT * FROM calculation_history WHERE id = ?", [id]);
      return row ? rowToHistory(row) : null;
    },

    evaluateAndStore(expression, mode, angleUnit) {
      const unit: AngleUnit = angleUnit === "deg" ? "deg" : "rad";
      const outcome = tryEvaluate(expression, { angleUnit: unit });
      const result = outcome.ok ? outcome.text ?? formatResult(outcome.value!) : "Error";
      const error = outcome.ok ? null : (outcome.error?.message ?? "Error");
      // Validate at the write boundary (same schema as the v1.x API).
      const r = createHistoryEntrySchema.safeParse({
        expression,
        result,
        mode,
        angleUnit,
        error: error ?? undefined,
      });
      if (!r.success) return null;
      const id = db.newId();
      db.run(
        `INSERT INTO calculation_history (id, expression, result, mode, angle_unit, error, starred, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
        [id, expression, result, mode, angleUnit ?? null, error, db.nowIso()],
      );
      return db.get("SELECT * FROM calculation_history WHERE id = ?", [id])
        ? rowToHistory(db.get("SELECT * FROM calculation_history WHERE id = ?", [id])!)
        : null;
    },

    importEntry(input) {
      const r = createHistoryEntrySchema.safeParse(input);
      if (!r.success) return null;
      const id = db.newId();
      db.run(
        `INSERT INTO calculation_history (id, expression, result, mode, angle_unit, error, starred, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          id,
          r.data.expression,
          r.data.result,
          r.data.mode,
          r.data.angleUnit ?? null,
          r.data.error ?? null,
          db.nowIso(),
        ],
      );
      return rowToHistory(db.get("SELECT * FROM calculation_history WHERE id = ?", [id])!);
    },

    setStarred(id, starred) {
      const existing = db.get("SELECT id FROM calculation_history WHERE id = ?", [id]);
      if (!existing) return null; // API-05: caller answers 404-equivalent
      db.run("UPDATE calculation_history SET starred = ? WHERE id = ?", [
        starred ? 1 : 0,
        id,
      ]);
      return rowToHistory(db.get("SELECT * FROM calculation_history WHERE id = ?", [id])!);
    },

    delete(id) {
      const existing = db.get("SELECT id FROM calculation_history WHERE id = ?", [id]);
      if (!existing) return null;
      db.run("DELETE FROM calculation_history WHERE id = ?", [id]);
      return { deleted: id };
    },

    clearAll() {
      db.run("DELETE FROM calculation_history");
      return { cleared: true as const };
    },

    exportHistory() {
      return db
        .all("SELECT * FROM calculation_history ORDER BY created_at ASC")
        .map(rowToHistory);
    },
  };
}
