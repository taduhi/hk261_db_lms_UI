'use strict';
const path=require('node:path');
const {readConfig}=require('./config');
const db=require('./db');
const {createApp}=require('./app');
const {DEMO_SCHEMA_NAME}=require('./schema-contract');
async function main(){
 const config=readConfig();
 const copiedCo2014=config.schemaKind==='co2014'&&/^tv6_co2014_test_\d+_\d+$/.test(config.db.database);
 const isolatedDemo=config.schemaKind==='demo'&&config.db.database===DEMO_SCHEMA_NAME;
 if(!copiedCo2014&&!isolatedDemo)throw new Error('This server build only supports marked, isolated TV6 test databases.');
 config.demoSchemaAck=process.env.DEMO_SCHEMA_ACK||'';
 if(config.demoSchemaAck!=='I_UNDERSTAND')throw new Error('Set DEMO_SCHEMA_ACK=I_UNDERSTAND to confirm this isolated TV6 demo database.');
 const pool=db.createPool(config.db);db.setPool(pool);
 try {
  await pool.query('SELECT 1');
  const [markers]=await pool.execute('SELECT SchemaVersion FROM TV6_DEMO_METADATA WHERE DemoKey=? LIMIT 1',
   [copiedCo2014?'TV6_CO2014_TEST_COPY':'TV6_DEMO_SCHEMA']);
  if(markers.length!==1||String(markers[0].SchemaVersion)!=='1')throw new Error('Missing or unsupported TV6 demo schema marker.');
 } catch(error) {
  await db.closePool(pool);
  if(error.message==='Missing or unsupported TV6 demo schema marker.')throw error;
  throw new Error(`Cannot connect to the configured TV6 demo database or verify its marker (${error.code||'schema unavailable'}).`);
 }
 const app=createApp({pool,config,rootDir:path.resolve(__dirname,'..')});
 const server=app.listen(config.port,'127.0.0.1',()=>console.log(`BK-LMS TV6 DEMO server listening on http://127.0.0.1:${config.port} (database=${config.db.database})`));
 const shutdown=()=>server.close(async()=>{await db.closePool(pool);process.exit(0);});process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={main};
