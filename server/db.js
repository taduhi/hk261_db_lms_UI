'use strict';
const mysql = require('mysql2/promise');

function createPool(config) {
  return mysql.createPool({ ...config, charset: 'utf8mb4', waitForConnections: true, connectionLimit: 10, queueLimit: 0, enableKeepAlive: true, dateStrings: true, decimalNumbers: true });
}
let defaultPool;
function setPool(pool) { defaultPool = pool; }
function getPool() { if (!defaultPool) throw new Error('Database pool has not been initialized.'); return defaultPool; }
function query(sql, params = []) { return getPool().execute(sql, params); }
async function withTransaction(callback, pool = getPool()) {
  const connection = await pool.getConnection();
  let began = false;
  try {
    await connection.beginTransaction(); began = true;
    const result = await callback(connection);
    await connection.commit(); began = false;
    return result;
  } catch (error) {
    if (began) { try { await connection.rollback(); } catch (rollbackError) { error.rollbackError = rollbackError; } }
    throw error;
  } finally { connection.release(); }
}
async function closePool(pool = defaultPool) { if (pool) await pool.end(); if (pool === defaultPool) defaultPool = undefined; }
module.exports = { createPool, setPool, getPool, query, withTransaction, closePool };
