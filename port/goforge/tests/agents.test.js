import {test, expect} from 'bun:test';
import {mkdtemp, mkdir, writeFile, unlink, symlink, rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Board,makeTask,ready} from '../../extensions/goforge-agents/runner.js';
import {Terminals} from '../../extensions/goforge-agents/terminals.js';
import {Consoles,list,preview} from '../../extensions/goforge-agents/console.js';
import {git,changes,review,isolate} from '../../extensions/goforge-agents/review.js';
import {page} from '../../extensions/goforge-agents/extension.js';

const task=(space,fields={},tasks=[])=>makeTask({space,provider:'terminal',prompt:'Проверить изменения',...fields},tasks);
const spaces=new Map([['a',{cwd:'/a'}],['b',{cwd:'/b'}],['alias',{cwd:'/a'}]]);
test('a dependency waits through failure and retry and receives only a completed result',async()=>{
  const first=task('a'),second=task('b',{after:[first.id]},[first]);
  const pending=[],tasks=[first,second];
  const board=new Board(spaces,tasks,()=>{},(t,cwd,prompt,append,signal)=>new Promise((resolve,reject)=>{
    pending.push({resolve,reject,prompt});signal.addEventListener('abort',()=>reject(Error('stop')));
  }));
  board.queue(tasks.map(t=>t.id));
  expect(pending.length).toBe(1);
  pending[0].reject(Error('failure'));
  await Bun.sleep(0);
  expect([first.status,second.status]).toEqual(['failed','queued']);
  board.queue([first.id]);
  pending[1].resolve('Сводка проверки');
  await Bun.sleep(0);
  expect(pending[2].prompt).toContain('Сводка проверки');
  board.stop([second.id]);await Bun.sleep(0);
  expect(second.status).toBe('stopped');
  expect(first.attempt).toBe(2);
});
test('parallel work requires distinct folders and a supported provider',()=>{
  const tasks=['a','alias','b'].map(space=>({...task(space),status:'queued'}));
  expect(ready(tasks,spaces).map(t=>t.space)).toEqual(['a','b']);
  tasks[0].status='running';
  expect(ready(tasks,spaces,1)).toEqual([]);
  for(const data of [{provider:'sh'},{model:'--bad'},{prompt:' '},{after:['unknown']}])expect(()=>task('a',data)).toThrow();
});
test('manual terminals start empty and only pass on a user supplied summary',async()=>{
  const window={onDidCloseTerminal:()=>({dispose(){}}),createTerminal:opts=>({opts,show(){}})};
  const terminals=new Terminals({window},()=>{});
  const result=terminals.run(task('a'),'/a','текст',()=>{},new AbortController().signal);
  const [[term,entry]]=[...terminals.waiting.entries()];
  expect(term.opts.cwd).toBe('/a');
  expect(entry.prompt).toBe('текст');
  expect(terminals.open({cwd:'/a',id:'a'},term).opts.location.parentTerminal).toBe(term);
  entry.resolve('итог');
  expect(await result).toBe('итог');
  expect(terminals.waiting.size).toBe(0);
  expect(terminals.sessions.has(term)).toBe(true);
  terminals.dispose();
});
test('review compares the committed base and refuses links beyond the folder',async()=>{
  const parent=await mkdtemp(join(tmpdir(),'forge-review-')), root=join(parent,'repo');
  try{
    await mkdir(root);
    await git(root,'init','-q');
    await writeFile(join(root,'old'),'old\n');
    await writeFile(join(root,'a.txt'),'first\n');
    await git(root,'add','.');
    await git(root,'-c','user.name=AllForge','-c','user.email=demo@example.org','-c','commit.gpgsign=false','commit','-qm','base');
    await writeFile(join(root,'a.txt'),'second\n');
    await unlink(join(root,'old'));
    await writeFile(join(root,'extra'),'new\n');
    await symlink(parent,join(root,'link'));
    const {files}=await changes(root);
    const file=path=>files.find(f=>f.path===path);
    expect((await review(root,file('a.txt'))).map(r=>[r.before,r.after])).toEqual([[1,null],[null,1]]);
    expect((await review(root,file('extra')))[0].text).toBe('new');
    expect((await review(root,file('old')))[0].after).toBeNull();
    expect((await list(root)).map(i=>i.name)).toEqual(['a.txt','extra']);
    expect((await preview(root,'extra')).rows[0].text).toBe('new');
    await expect(review(root,file('link'))).rejects.toThrow();
    await expect(preview(root,'../repo/a.txt')).rejects.toThrow();
    await expect(list(root,'link')).rejects.toThrow();
    const tree=await isolate(root,join(parent,'trees'),'work');
    expect(await readFile(join(tree.cwd,'a.txt'),'utf8')).toBe('first\n');
    expect((await changes(tree.cwd,tree.base)).files).toEqual([]);
  }finally{await rm(parent,{recursive:true,force:true});}
});
test('embedded terminal forwards keystrokes to the selected workspace only',async()=>{
  const orig=process.env.SHELL,dir=await mkdtemp(join(tmpdir(),'forge-console-'));
  let output='',exit;
  const consoles=new Consoles(msg=>{if(msg.type==='output')output+=msg.text;if(msg.type==='exited')exit=msg.code;});
  try {
    process.env.SHELL='/bin/sh';
    const id=consoles.open({id:'a',cwd:dir});
    const send=(space,text)=>consoles.handle({id:space},{type:'input',id,text});
    send('b','echo BAD_WORKSPACE\r');
    consoles.handle({id:'a'},{type:'resize',id,cols:97,rows:30});
    send('a','printf "%s%s\\n" verified _shell; exit 0\r');
    for(let i=0;i<100&&exit===undefined;i++)await Bun.sleep(20);
    expect(exit).toBe(0);
    expect(output).toContain('verified_shell');
    expect(output).not.toContain('BAD_WORKSPACE');
    expect(consoles.items.size).toBe(0);
  }finally{
    consoles.dispose();
    if(orig===undefined)delete process.env.SHELL;else process.env.SHELL=orig;
    await rm(dir,{recursive:true,force:true});
  }
});
test('workspace uses local assets, script nonces and no HTML interpolation',()=>{
  const html=page();
  expect(html).toContain("default-src 'none'");
  expect(html).not.toContain('@@');
  expect(html).not.toContain('innerHTML');
  expect(page()).not.toBe(html);
  expect(html).not.toContain('<script src=');
});
