import {test, expect} from 'bun:test';
import {mkdtempSync,existsSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Database} from 'bun:sqlite';
import {profile,probe} from '../../extensions/goforge-database/connection.js';
import {page} from '../../extensions/goforge-database/extension.js';

const pg={name:'Service',driver:'postgres',host:'localhost',port:'5432',database:'app',user:'dev',timeout:3};
test('only allowlisted metadata can enter workspace storage',()=>{
  const data = profile({...pg,password:'secret',token:'secret',url:'postgres://dev:secret@localhost/app',result:{tables:[]}});
  expect(JSON.stringify(data)).not.toContain('secret');
  expect(data.tls).toBe(true);
  expect(profile({...data,driver:'sqlite',file:'/db'})).toEqual({name:'Service',driver:'sqlite',comment:'',file:'/db'});
  for(const changed of [{driver:'http'},{host:'example:42'},{host:'user@host'},{port:0},{port:65536},{timeout:200},{name:''},{driver:'sqlite',file:'../db'}]){
    expect(()=>profile({...pg,...changed})).toThrow();
  }
});
test('SQLite only inspects an existing file without modifying it',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'forge-db-'));
  try{
    const file=join(folder,'catalog.sqlite');
    const source={name:'catalog',driver:'sqlite',file};
    expect((await probe(source)).error).toBeDefined();
    expect(existsSync(file)).toBe(false);
    const db=new Database(file,{create:true});
    db.run('CREATE TABLE users(id INTEGER, secret TEXT)');
    db.run("INSERT INTO users VALUES(1,'not-a-schema')");
    db.run('CREATE VIEW public_names AS SELECT id FROM users');
    db.close();
    const before=readFileSync(file);
    const result=await probe(source);
    expect(result.tables).toEqual([{namespace:'main',name:'public_names',kind:'View'},{namespace:'main',name:'users',kind:'Table'}]);
    expect(result.version).toStartWith('SQLite ');
    expect(JSON.stringify(result)).not.toContain('not-a-schema');
    expect(before.equals(readFileSync(file))).toBe(true);
  } finally {rmSync(folder,{recursive:true});}
});
test('the webview embeds local assets only, using fresh nonces',()=>{
  const html=page();
  expect(html).not.toContain('@@');
  expect(html).toContain("default-src 'none'");
  expect(html).toContain('type="password"');
  expect(html).not.toContain('innerHTML');
  expect(page()).not.toEqual(html);
});
test('Redis database indices, explicit key preview and HTTP authentication metadata',()=>{
  const redis={...pg,driver:'redis',port:6379,user:'',database:'0',password:'secret'};
  expect(profile(redis)).toMatchObject({database:'0',user:'',previewKeys:false});
  expect(profile({...redis,previewKeys:true}).previewKeys).toBe(true);
  for(const database of ['','-1','1.5','2/3',' 00 ']) expect(()=>profile({...redis,database})).toThrow();
  const ch={...redis,driver:'clickhouse',user:'default',database:'default',port:8123};
  expect(()=>profile({...ch,user:'u:pass'})).toThrow();
  for(const value of [ch,redis]) expect(profile(value)).not.toHaveProperty('password');
  expect(profile({...ch,previewKeys:true})).not.toHaveProperty('previewKeys');
  for(const fragment of ['Redis','ClickHouse','6379','8123','8443']) expect(page()).toContain(fragment);
});
