'use strict';
/* Phytops Server – Datenbank-Adapter. Produktiv: Microsoft SQL Server (Paket „mssql“). Test/Notfall: SQLite (node:sqlite).
   Gemeinsame Schnittstelle:  await db.exec(sql, params) -> { rows, changes };  await db.tx(async x => { await x.exec(...) }).
   SQL verwendet „?“ als Platzhalter und [Name] als Bezeichner-Klammern (beide Systeme verstehen das). */
const T = {
  mssql: { str: 'NVARCHAR(MAX)', key: 'NVARCHAR(450)', num: 'FLOAT', bool: 'BIT', int: 'INT', doc: 'NVARCHAR(MAX)', bin: 'VARBINARY(MAX)' },
  sqlite: { str: 'TEXT', key: 'TEXT', num: 'REAL', bool: 'INTEGER', int: 'INTEGER', doc: 'TEXT', bin: 'BLOB' }
};
function sqliteDb(file) {
  const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(file || ':memory:'); d.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
  const run = (sql, p) => { const st = d.prepare(sql); if (/^\s*(select|pragma)/i.test(sql)) return { rows: st.all(...(p || [])), changes: 0 }; const r = st.run(...(p || [])); return { rows: [], changes: Number(r.changes) }; };
  const x = { exec: async (sql, p) => run(sql, p) };
  return { dialect: 'sqlite', types: T.sqlite, exec: x.exec, close: async () => d.close(),
    async tx(fn) { d.exec('BEGIN'); try { const r = await fn(x); d.exec('COMMIT'); return r; } catch (e) { try { d.exec('ROLLBACK'); } catch (_) { } throw e; } } };
}
function mssqlDb(cfg) {
  const sql = require('mssql'); let pool; const conn = async () => pool || (pool = await new sql.ConnectionPool(cfg).connect());
  const mk = (req) => async (text, params) => { let i = 0; const q = text.replace(/\?/g, () => '@p' + (++i)); (params || []).forEach((v, k) => { if (Buffer.isBuffer(v)) req.input('p' + (k + 1), sql.VarBinary(sql.MAX), v); else req.input('p' + (k + 1), v); }); const r = await req.query(q); return { rows: r.recordset || [], changes: (r.rowsAffected && r.rowsAffected[0]) || 0 }; };
  return { dialect: 'mssql', types: T.mssql,
    async exec(text, params) { const p = await conn(); return mk(p.request())(text, params); },
    async tx(fn) { const p = await conn(), t = new sql.Transaction(p); await t.begin(); try { const r = await fn({ exec: (text, params) => mk(new sql.Request(t))(text, params) }); await t.commit(); return r; } catch (e) { try { await t.rollback(); } catch (_) { } throw e; } },
    async close() { if (pool) await pool.close(); } };
}
module.exports = { sqliteDb, mssqlDb };
