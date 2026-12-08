'use strict';

const path = require('node:path');
const { readConfig } = require('./config');
const db = require('./db');
const { createApp } = require('./app');
const { DEMO_SCHEMA_NAME, CO2014_COMPAT_VIEWS } = require('./schema-contract');

async function main() {
  const config = readConfig();
  const isOfficial = config.schemaKind === 'official' && /^[A-Za-z0-9_]+$/.test(config.db.database);
  const copiedCo2014 = config.schemaKind === 'co2014' && /^tv6_co2014_test_\d+_\d+$/.test(config.db.database);
  const isolatedDemo = config.schemaKind === 'demo' && config.db.database === DEMO_SCHEMA_NAME;

  if (!isOfficial && !copiedCo2014 && !isolatedDemo) {
    throw new Error('Unsupported database configuration. Set TV6_SCHEMA_KIND=official (e.g. DB_NAME=group_project), or use an isolated TV6 test database.');
  }

  config.demoSchemaAck = process.env.DEMO_SCHEMA_ACK || '';
  if (!isOfficial && config.demoSchemaAck !== 'I_UNDERSTAND') {
    throw new Error('Set DEMO_SCHEMA_ACK=I_UNDERSTAND to confirm this isolated TV6 demo database.');
  }

  const pool = db.createPool(config.db);
  db.setPool(pool);
  try {
    await pool.query('SELECT 1');
    if (isOfficial) {
      const [[guard]] = await pool.query('SELECT COUNT(*) AS n FROM NGUOI_DUNG');
      if (Number(guard.n) < 1) {
        throw new Error('Database chính thức chưa có dữ liệu NGUOI_DUNG. Hãy chạy script import CO2014 trước.');
      }
      // Đảm bảo 9 view tương thích luôn sẵn sàng trên group_project mà không đổi bất kỳ bảng/cột gốc nào
      for (const [viewName, selectSql] of Object.entries(CO2014_COMPAT_VIEWS)) {
        await pool.query(`CREATE OR REPLACE VIEW \`${viewName}\` AS ${selectSql}`);
      }
    } else {
      const [markers] = await pool.execute(
        'SELECT SchemaVersion FROM TV6_DEMO_METADATA WHERE DemoKey=? LIMIT 1',
        [copiedCo2014 ? 'TV6_CO2014_TEST_COPY' : 'TV6_DEMO_SCHEMA']
      );
      if (markers.length !== 1 || String(markers[0].SchemaVersion) !== '1') {
        throw new Error('Missing or unsupported TV6 demo schema marker.');
      }
    }
  } catch (error) {
    await db.closePool(pool);
    if (error.message === 'Missing or unsupported TV6 demo schema marker.' || error.message.startsWith('Database chính thức')) {
      throw error;
    }
    throw new Error(`Cannot connect to database "${config.db.database}" (${error.code || error.message || 'schema unavailable'}).`);
  }

  const app = createApp({ pool, config, rootDir: path.resolve(__dirname, '..') });
  const server = app.listen(config.port, '127.0.0.1', () => {
    console.log(`BK-LMS server listening on http://127.0.0.1:${config.port} (database=${config.db.database}, mode=${config.schemaKind})`);
  });
  const shutdown = () => server.close(async () => { await db.closePool(pool); process.exit(0); });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { main };
