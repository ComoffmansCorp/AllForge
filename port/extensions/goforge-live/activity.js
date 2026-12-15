'use strict';
const fs = require('node:fs/promises');
const {constants} = require('node:fs');
const path = require('node:path');
const {TextDecoder} = require('node:util');

const LIMIT = 256 * 1024;
const CACHE_BYTES = 12 * 1024 * 1024;
const MAX_FILES = 80;
const MARK_MS = 5 * 60 * 1000;
const BURST_MS = 2400;
const extensions = 'go,mod,sum,work,proto,sql,graphql,gql,md,yaml,yml,json,toml,xml,tmpl,gotmpl,html,css,ts,tsx,js,jsx,sh,py,rs,txt';
const allowed = new Set(extensions.split(','));
const skipped = new Set(['vendor','node_modules','target','dist','build','coverage','out','bin','__pycache__']);
const glob = '**/*.{'+extensions+'}';
function eligible(relative) {
  const segments = relative.split(/[\\/]/);
  if (segments.some(s=>!s || s.startsWith('.') || skipped.has(s))) return false;
  const file = segments.at(-1);
  if (/(^|[_.-])(secrets?|credentials?|id_rsa|private[-_]?key|tokens?)([_.-]|$)/i.test(file)) return false;
  return allowed.has(path.extname(file).slice(1).toLowerCase()) ||
    /^(Makefile|Dockerfile|Containerfile|Justfile)(\..*)?$/.test(file);
}

// Read a bounded regular file within a local workspace. Null denotes deletion,
// undefined denotes a resource that should not be observed.
async function snapshot(root,file) {
  try {
    if (!eligible(path.relative(root,file))) return;
    const [base,directory] = await Promise.all([fs.realpath(root),fs.realpath(path.dirname(file))]);
    const rel = path.relative(base,directory);
    if (path.isAbsolute(rel) || rel.split(path.sep)[0]==='..' ||
        directory!==path.resolve(base,path.relative(root,path.dirname(file)))) return;
    const filename=path.join(directory,path.basename(file));
    const stat=await fs.lstat(filename);
    if (!stat.isFile() || stat.size>LIMIT) return;
    const handle=await fs.open(filename,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try {
      const current=await handle.stat();
      if (!current.isFile() || current.size>LIMIT) return;
      const data=Buffer.alloc(current.size+1);
      const {bytesRead}=await handle.read(data,0,data.length,0);
      if (bytesRead!==current.size || data.subarray(0,bytesRead).includes(0)) return;
      return new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(0,bytesRead)).replaceAll('\r\n','\n');
    } finally { await handle.close(); }
  } catch (e) {
    if (e.code==='ENOENT') return null;
  }
}

function age(ms) {
  if (ms<5000) return 'now';
  if (ms<60000) return Math.floor(ms/1000)+'s';
  if (ms<3600000) return Math.floor(ms/60000)+'m';
  return Math.floor(ms/3600000)+'h';
}
function ranges(before,after,hunks) {
  const old=before?.split('\n')||[];
  const last=Math.max(0,(after?.split('\n').length||1)-1);
  return (hunks||[]).map(([a,b,c,d])=>{
    const kind=a===b?'added':c===d?'deleted':'modified';
    const start=Math.min(last,c);
    const end=Math.min(last,Math.max(c,d-1));
    return {start,end,kind,removed:old.slice(a,Math.min(b,a+8)).join('\n').slice(0,700),add:d-c,del:b-a};
  });
}
function lineCount(text) {
  if (!text) return 0;
  return text.split('\n').length-(text.endsWith('\n')?1:0);
}
function weight(text) { return text ? text.length*2 : 0; }

// Two independent bounds: the best-effort baseline of project files and the
// visible feed. Neither retains data across workspace changes or restarts.
class Activity {
  constructor() {
    this.cache=new Map();
    this.feed=new Map();
    this.size=0;
    this.history=0;
    this.serial=0;
  }
  baseline(file,text) {
    this.size-=weight(this.cache.get(file));
    this.cache.delete(file);
    if (typeof text!=='string' || Buffer.byteLength(text)>LIMIT) return;
    this.cache.set(file,text);
    this.size+=weight(text);
    while (this.size>CACHE_BYTES || this.cache.size>2500) {
      const first=this.cache.keys().next().value;
      this.size-=weight(this.cache.get(first));
      this.cache.delete(first);
    }
  }
  forget(file) {
    const old=this.feed.get(file);
    if (old) this.history-=weight(old.before)+weight(old.after);
    return this.feed.delete(file);
  }
  save(file,text) {
    this.baseline(file,text);
    this.forget(file);
  }
  async change(file,after,created,now,compare,current,service) {
    const previous=this.feed.get(file);
    let before=previous ? previous.after : this.cache.get(file);
    if (after===undefined || before===after) return;
    // A series of atomic saves counts as one edit. Keep the text before
    // the burst so removed lines remain available after the final rename.
    if (previous && now-previous.time<BURST_MS) before=previous.before;
    else if (before===undefined && created) before=null;
    const kind=after===null?'deleted':before===null?'added':'modified';
    let hunks=null;
    if (before!==undefined && before!==after) {
      if (!before || !after) hunks=[[0,lineCount(before),0,lineCount(after)]];
      else hunks=await compare(before,after);
    }
    if (!current()) return;
    this.baseline(file,after);
    this.forget(file);
    if (before===after) return {reverted:true,file};
    const changes=ranges(before,after,hunks);
    const entry={id:++this.serial,file,service,time:now,kind,before,after,changes,
      added:hunks?changes.reduce((n,r)=>n+r.add,0):null,
      deleted:hunks?changes.reduce((n,r)=>n+r.del,0):null};
    this.feed.set(file,entry);
    this.history+=weight(before)+weight(after);
    // A bulk rewrite in one module should not evict the last edit in each
    // of the other services. Prefer the oldest row from a busier module.
    while (this.feed.size>MAX_FILES || this.history>CACHE_BYTES) {
      const counts=new Map();
      for (const e of this.feed.values()) counts.set(e.service,(counts.get(e.service)||0)+1);
      const largest=Math.max(...counts.values());
      for (const e of this.feed.values()) {
        if (counts.get(e.service)===largest) {this.forget(e.file);break;}
      }
    }
    return entry;
  }
  recent() { return Array.from(this.feed.values()).reverse(); }
  badges(now,dirty) {
    return this.recent().filter(e=>e.after!==null && now-e.time<MARK_MS).map(e=>{
      const conflict=dirty(e.file);
      return {file:e.file,kind:conflict?'conflict':e.kind,age:age(now-e.time),recent:now-e.time<15000,
        lines:conflict?[]:e.changes.map(r=>[r.start,r.end,r.kind])};
    });
  }
}
module.exports={Activity,age,snapshot,eligible,glob,LIMIT,MARK_MS};
