// Written by `reylo generate:typescript` from queries: edit the queries and run it again, never this file.
import * as reylo from "reylo/module";
import type { Query, QueryColumns } from "reylo";

/**
 * ```sql
 * SELECT id,title,attachment,notes FROM chats ORDER BY updated DESC LIMIT 100;
 * ```
 */
export const history = /* @__PURE__ */ reylo.defineSqliteQuery({
  sql: "SELECT id,title,attachment,notes FROM chats ORDER BY updated DESC LIMIT 100;\n",
  params: [],
  cardinality: "many",
  readOnly: true,
  text: "SELECT id,title,attachment,notes FROM chats ORDER BY updated DESC LIMIT 100;",
  order: [],
  marks: [],
  inputs: {},
  columns: [["id","text"],["title","text"],["attachment","text"],["notes","text"]],
  row: (v) => ({ "id": v[0], "title": v[1], "attachment": v[2], "notes": v[3] }),
  outer: {"order":true,"limit":true,"end":75},
  source: "queries/history.sql",
  sqlcommenter: true,
  drivers: [reylo.knexDriver, reylo.effectSqliteDriver, reylo.durableObjectDriver, reylo.sqliteWasmDriver, reylo.sqlJsDriver, reylo.syncSqliteDriver, reylo.bunSqliteDriver, reylo.libsqlDriver, reylo.tursoDriver, reylo.sqlitePackageDriver, reylo.sqlite3Driver, reylo.d1Driver],
}) as Query<history.Params, history.Row, "many", "sqlite", history.QueryError> & QueryColumns<history.Row> & {
  readonly source: string;
  readonly "~standard": history.StandardQuery;
};
export declare namespace history {
  type Params = Record<string, never>;
  type Row = { id: string; title: string; attachment: string; notes: string };
  type QueryError = import("reylo").SqliteQueryError<{}>;
  interface StandardQuery { readonly query: { readonly columns: readonly [{ readonly name: "id"; decode(value: string | number | bigint | Uint8Array): string }, { readonly name: "title"; decode(value: string | number | bigint | Uint8Array): string }, { readonly name: "attachment"; decode(value: string | number | bigint | Uint8Array): string }, { readonly name: "notes"; decode(value: string | number | bigint | Uint8Array): string }] } }
}

/**
 * ```sql
 * INSERT INTO chats(id,title,attachment,notes,updated) VALUES (?,?,?,?,?);
 * ```
 */
export const insert = /* @__PURE__ */ reylo.defineSqliteQuery({
  sql: "INSERT INTO chats(id,title,attachment,notes,updated) VALUES (?,?,?,?,?);\n",
  params: ["1","2","3","4","5"],
  cardinality: "none",
  text: "INSERT INTO chats(id,title,attachment,notes,updated) VALUES (?,?,?,?,?);",
  order: ["1","2","3","4","5"],
  marks: [[61,62],[63,64],[65,66],[67,68],[69,70]],
  inputs: {"1":{"type":{"kind":"string","encoding":"UTF-8","ill_formed":true},"kind":"text","nullable":false},"2":{"type":{"kind":"string","encoding":"UTF-8","ill_formed":true},"kind":"text","nullable":false},"3":{"type":{"kind":"string","encoding":"UTF-8","ill_formed":true},"kind":"text","nullable":false},"4":{"type":{"kind":"string","encoding":"UTF-8","ill_formed":true},"kind":"text","nullable":false},"5":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false}},
  columns: [],
  valueChecks: { nonFinite: reylo.nonFiniteCheck },
  source: "queries/insert.sql",
  sqlcommenter: true,
  drivers: [reylo.knexDriver, reylo.effectSqliteDriver, reylo.durableObjectDriver, reylo.sqliteWasmDriver, reylo.sqlJsDriver, reylo.syncSqliteDriver, reylo.bunSqliteDriver, reylo.libsqlDriver, reylo.tursoDriver, reylo.sqlitePackageDriver, reylo.sqlite3Driver, reylo.d1Driver],
}) as Query<insert.Params, insert.Row, "none", "sqlite", insert.QueryError> & QueryColumns<insert.Row> & {
  readonly source: string;
  readonly "~standard": insert.StandardQuery;
};
export declare namespace insert {
  type Params = { "1": string; "2": string; "3": string; "4": string; "5": number };
  type Row = never;
  type QueryError = import("reylo").SqliteQueryError<{
    "SQLITE_CONSTRAINT": { columns: readonly ["attachment"] | readonly ["id"] | readonly ["notes"] | readonly ["rowid"] | readonly ["title"] | readonly ["updated"]; table: "chats" };
    "SQLITE_CONSTRAINT_NOTNULL": { columns: readonly ["attachment"] | readonly ["id"] | readonly ["notes"] | readonly ["title"] | readonly ["updated"]; table: "chats" };
    "SQLITE_CONSTRAINT_PRIMARYKEY": { columns: readonly ["id"]; table: "chats" };
    "SQLITE_CONSTRAINT_ROWID": { columns: readonly ["rowid"]; table: "chats" };
  }>;
  interface StandardQuery { readonly query: { readonly columns: readonly [] } }
}
