// One short-lived worker per explicit Test Connection. Only fixed catalog queries.
const {statSync} = require('node:fs');
const {Database} = require('bun:sqlite');
const {SQL} = require('bun');
const {redis,clickhouse} = require('./network');

function sqlite({file}) {
  const stat = statSync(file);
  if (!stat.isFile() || !stat.size) throw Error('file');
  const db = new Database(file,{readonly:true,create:false});
  try {
    const version = db.query('SELECT sqlite_version() AS v').get().v;
    const tables = db.query("SELECT 'main' AS namespace, name, type AS kind FROM sqlite_schema WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name LIMIT 501").all();
    return {version:'SQLite '+version,tables};
  } finally {db.close();}
}

async function remote(c) {
  const db = new SQL({adapter:c.driver,hostname:c.host,port:c.port,username:c.user,
    password:c.password,database:c.database,max:1,connectionTimeout:c.timeout,
    tls:c.tls ? {rejectUnauthorized:true,servername:c.host} : false});
  try {
    const [{v}] = await db`SELECT version() AS v`;
    const tables = c.driver === 'postgres'
      ? await db`SELECT table_schema AS namespace,table_name AS name,table_type AS kind
          FROM information_schema.tables
          WHERE table_schema NOT IN ('pg_catalog','information_schema') AND table_schema NOT LIKE 'pg_toast%'
          ORDER BY table_schema,table_name LIMIT 501`
      : await db`SELECT TABLE_SCHEMA AS namespace,TABLE_NAME AS name,TABLE_TYPE AS kind
          FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME LIMIT 501`;
    const number = String(v).match(/\d+(?:\.\d+){0,3}/)?.[0] || '';
    return {version:(c.driver === 'postgres'?'PostgreSQL ':'MySQL ')+number,tables};
  } finally {await db.close({timeout:0});}
}

function diagnostic(e,driver) {
  if (driver === 'sqlite') return 'Cannot open this file as a read-only SQLite database.';
  // A driver or server error can include the supplied credentials. Never forward raw text.
  const reason = [e.code,e.errno,e.message].join(' ');
  if (/DB index is out of range|invalid DB index/i.test(reason)) return 'Redis database index is out of range.';
  if (/28P01|28000|1045|wrongpass|noauth|password|authentication|access denied/i.test(reason)) return 'Authentication failed. Check the user and password.';
  if (/3D000|1049|unknown database|database .* does not exist/i.test(reason)) return 'Database not found. Check its name.';
  if (/tls|ssl|certificate/i.test(reason)) return 'TLS connection failed. Check the certificate and server settings.';
  if (/timed? ?out|timeout/i.test(reason)) return 'Connection timed out.';
  if(driver==='redis') return 'Check the Redis endpoint, credentials and database index.';
  if(driver==='clickhouse') return 'Check the ClickHouse HTTP(S) endpoint, port and table permissions.';
  return 'Connection failed. Check the host, port and server settings.';
}

async function main() {
  const config = await Bun.stdin.json();
  const start = performance.now();
  try {
    const drivers = {sqlite,postgres:remote,mysql:remote,redis,clickhouse};
    const result = await drivers[config.driver](config);
    if (config.driver === 'redis') return {...result,ms:Math.max(1,Math.round(performance.now()-start))};
    const truncated = result.tables.length > 500;
    const tables = result.tables.slice(0,500).map(row => ({
      namespace:String(row.namespace).slice(0,128), name:String(row.name).slice(0,256),
      kind:/view/i.test(row.kind) ? 'View' : 'Table'
    }));
    return {version:result.version,tables,truncated,ms:Math.max(1,Math.round(performance.now()-start))};
  } catch (e) {return {error:diagnostic(e,config.driver)};}
}
main().then(result => console.log(JSON.stringify(result)),()=>{process.exitCode=1;});
