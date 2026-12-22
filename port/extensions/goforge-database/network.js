const {RedisClient} = require('bun');
const {isIP} = require('node:net');
const endpoint = c => (isIP(c.host) === 6 ? '[' + c.host + ']' : c.host) + ':' + c.port;

async function redis(c) {
  // Bun authenticates during the initial handshake. This URI is local to the
  // worker and is never returned, printed or stored in the workspace.
  const auth=(c.user||c.password)?encodeURIComponent(c.user)+':'+encodeURIComponent(c.password)+'@':'';
  const client = new RedisClient((c.tls?'rediss':'redis')+'://'+auth+endpoint(c),{
    autoReconnect:false,maxRetries:0,connectionTimeout:c.timeout*1000,
    tls:c.tls ? {rejectUnauthorized:true,servername:c.host} : false
  });
  try {
    await client.connect();
    if (c.database!=='0') await client.send('SELECT',[c.database]);
    if (await client.ping() !== 'PONG') throw Error('Redis ping failed');
    const result={version:'Redis · DB '+c.database,keys:[],truncated:false};
    if (!c.previewKeys) return result;
    // SCAN may repeat keys or return an empty batch before reaching cursor zero.
    const keys=new Set();
    let cursor='0';
    try {
      for(let page=0;page<4;page++){
        const [next,batch]=await client.send('SCAN',[cursor,'COUNT','50']);
        cursor=String(next);
        for(const key of batch){
          keys.add(String(key).slice(0,256));
          if(keys.size>100) break;
        }
        if(cursor==='0'||keys.size>100) break;
      }
    } catch (e) {
      if(!/NOPERM|permission|unknown command/i.test(e.message)) throw e;
      result.notice='Подключено. Для этой учётной записи недоступен SCAN.';
      return result;
    }
    result.keys=[...keys].slice(0,100).sort();
    result.truncated=cursor!=='0'||keys.size>100;
    return result;
  } finally {client.close();}
}

async function clickhouse(c) {
  const url = new URL((c.tls?'https':'http')+'://'+endpoint(c)+'/');
  url.searchParams.set('database',c.database);
  url.searchParams.set('readonly','1');
  url.searchParams.set('wait_end_of_query','1');
  const signal=AbortSignal.timeout(c.timeout*1000);
  const headers={Authorization:'Basic '+Buffer.from(c.user+':'+c.password).toString('base64')};
  async function rows(body){
    // Do not follow redirects with credentials, even when the endpoint is on localhost.
    const response=await fetch(url,{method:'POST',headers,body,redirect:'manual',signal});
    if(!response.ok){
      const code=response.headers.get('X-ClickHouse-Exception-Code');
      await response.body?.cancel();
      if([401,403].includes(response.status)||code==='516') throw Error('Authentication failed');
      if(code==='81') throw Error('Unknown database');
      throw Error('ClickHouse HTTP failure');
    }
    const chunks=[];
    let size=0;
    for await(const chunk of response.body){
      size+=chunk.length;
      if(size>1024*1024) throw Error('Too much metadata');
      chunks.push(chunk);
    }
    const text=Buffer.concat(chunks).toString('utf8').trim();
    return text ? text.split('\n').map(line=>JSON.parse(line)) : [];
  }
  const [version]=await rows('SELECT version() AS v FORMAT JSONEachRow');
  if(!/^\d+(?:\.\d+){1,4}$/.test(version?.v)) throw Error('Unexpected version');
  const tables=await rows('SELECT database AS namespace, name, engine AS kind FROM system.tables WHERE database = currentDatabase() AND is_temporary = 0 ORDER BY name LIMIT 501 FORMAT JSONEachRow');
  return {version:'ClickHouse '+version.v,tables};
}
module.exports={redis,clickhouse};
