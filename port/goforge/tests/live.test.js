import {test,expect} from 'bun:test';
import {mkdtemp, mkdir, writeFile, rm, symlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Activity,age,snapshot,eligible,LIMIT,MARK_MS} from '../../extensions/goforge-live/activity.js';
import {groups,serviceLabels,serviceFor,goFolder,contains} from '../../extensions/goforge-live/services.js';

const current=()=>true;
const compare=async()=>[[0,1,0,1]];
const change=(a,file,text,time=10,service='/a')=>a.change(file,text,false,time,compare,current,service);

test('external rewrites retain the start of a burst and clear when reverted',async()=>{
  const a=new Activity();
  a.baseline('f','first');
  await change(a,'f','second');
  const e=await change(a,'f','third',210);
  expect(e.changes[0].removed).toBe('first');
  expect(a.recent()).toHaveLength(1);
  expect((await change(a,'f','first',400)).reverted).toBe(true);
  expect(a.recent()).toHaveLength(0);
  expect(a.history).toBe(0);
  expect(await change(a,'f','first',500)).toBeUndefined();
  await change(a,'f','fourth',600);
  expect((await change(a,'f','fifth',4000)).before).toBe('fourth');
  a.save('f','saved');
  expect(a.recent()).toHaveLength(0);
  expect(await change(a,'f','saved',5000)).toBeUndefined();
});

test('missing baseline, creation, deletion and stale comparison use distinct states',async()=>{
  const a=new Activity();
  const unknown=await change(a,'a','hi');
  expect(unknown.added).toBeNull();
  expect(unknown.changes).toEqual([]);
  const created=await a.change('b','one\ntwo\n',true,1,compare,current,'/b');
  expect(created.kind).toBe('added');
  expect(created.added).toBe(2);
  const old=await a.change('a','stale',false,5000,compare,()=>false,'/a');
  expect(old).toBeUndefined();
  expect(a.cache.get('a')).toBe('hi');
  const removed=await change(a,'b',null,6000,'/b');
  expect(removed.kind).toBe('deleted');
  expect(removed.deleted).toBe(2);
  expect(removed.changes[0].removed).toBe('one\ntwo');
  expect(a.badges(7000,current)).toEqual([{file:'a',kind:'conflict',age:'6s',lines:[],recent:true}]);
  expect(a.badges(7000+MARK_MS,current)).toHaveLength(0);
  expect([0,5000,61000,3600000].map(age)).toEqual(['now','5s','1m','1h']);
});

test('a bulk change in one service preserves another service and honors byte caps',async()=>{
  const a=new Activity();
  await change(a,'/one/main.go','package one',1,'/one');
  for(let i=0;i<120;i++) await change(a,'/two/'+i+'.go','package two',i+2,'/two');
  expect(a.feed.size).toBe(80);
  expect(groups(a.recent(),'/one').get('/one')[0].file).toBe('/one/main.go');
  expect(groups(a.recent()).get('/two')).toHaveLength(79);
  for(let i=0;i<50;i++) await change(a,'/big/'+i+'.go','x'.repeat(LIMIT),300+i,'/big');
  expect(a.history).toBeLessThanOrEqual(12*1024*1024);
  expect(a.size).toBeLessThanOrEqual(12*1024*1024);
  expect(a.feed.has('/one/main.go')).toBe(true);
});

test('module boundaries distinguish identical filenames and sibling paths',async()=>{
  const root=await mkdtemp(join(tmpdir(),'live-services-'));
  try {
    const east=join(root,'east/api'), west=join(root,'west/api');
    for (const dir of [east,west]) {
      await mkdir(join(dir,'cmd'),{recursive:true});
      await writeFile(join(dir,'go.mod'),'module same');
      expect(await goFolder(dir)).toBe(true);
      expect(await serviceFor(root,join(dir,'cmd/main.go'))).toBe(dir);
    }
    expect(await serviceFor(root,join(root,'other.go'))).toBe(root);
    expect(await serviceFor(root,join(root+'2','x.go'))).toBeUndefined();
    expect(contains(east,east+'-dev')).toBe(false);
    expect([...serviceLabels([east,west]).values()]).toEqual(['east/api','west/api']);
  } finally {await rm(root,{recursive:true,force:true});}
});

test('baseline ignores credentials, links, generated trees, huge and binary files',async()=>{
  for (const name of ['.env','.git/f.go','vendor/f.go','a/credentials.json','client-secret.yaml','../outside.go'])
    expect(eligible(name)).toBe(false);
  const root=await mkdtemp(join(tmpdir(),'live-files-'));
  try {
    const dir=join(root,'project');
    await mkdir(dir);
    await writeFile(join(root,'outside.go'),'outside');
    await symlink(root,join(dir,'parent'));
    await symlink(join(root,'outside.go'),join(dir,'link.go'));
    await writeFile(join(dir,'a.go'),'line\r\n');
    await writeFile(join(dir,'b.go'),'x'.repeat(LIMIT+1));
    await writeFile(join(dir,'c.go'),'a\x00b');
    for (const file of ['b.go','c.go','link.go','parent/outside.go','../outside.go'])
      expect(await snapshot(dir,join(dir,file))).toBeUndefined();
    expect(await snapshot(dir,join(dir,'a.go'))).toBe('line\n');
    expect(await snapshot(dir,join(dir,'missing.go'))).toBeNull();
  } finally {await rm(root,{recursive:true,force:true});}
});
