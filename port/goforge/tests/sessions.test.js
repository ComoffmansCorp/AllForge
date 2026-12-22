import {test, expect} from 'bun:test';
import {mkdtemp, mkdir, symlink, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {serviceAt,remember,recentFolders} from '../../extensions/goforge-live/sessions';
import {folders,picker} from '../../extensions/goforge-live/picker';
import {helpPage} from '../../extensions/goforge-run/shortcuts';
import {describe,matches} from '../../extensions/goforge-run/shortcuts-client';

test('MRU toggles between terminal objects even with identical names',()=>{
  const a={name:'shell'},b={name:'shell'};
  const list=remember(remember([a],b),a);
  expect(list.length).toBe(2);
  expect(list[0]===a && list[1]===b).toBe(true);
  expect(serviceAt(['/p','/p/lib','/p/library'],'/p/library/data.go')).toBe('/p/library');
  expect(serviceAt(['/p/lib'],'/p/library/data.go')).toBe('');
  expect(recentFolders([{dir:'/p',name:'api',command:'ignored'},{dir:'/p',name:'old'},{dir:'rel',name:'x'}]))
    .toEqual([{dir:'/p',name:'api'}]);
});

test('Find skips hidden paths, symlinks and dependencies and honors cancellation',async()=>{
  const root=await mkdtemp(join(tmpdir(),'session-find-'));
  try {
    for(const dir of ['.git','vendor','node_modules','cmd/api']) await mkdir(join(root,dir),{recursive:true});
    await symlink(root,join(root,'link'));
    expect(await folders([root],()=>false)).toEqual([root,join(root,'cmd'),join(root,'cmd/api')]);
    expect(await folders([root],()=>true)).toEqual([root]);
    expect(await folders([root],()=>false,2)).toHaveLength(2);
  } finally {await rm(root,{force:true,recursive:true});}
});

test('Agents is opt-in and pins, tabs and assignment never execute a command',async()=>{
  const commands=new Map();
  let dialog;
  const control={show(){},hide(){},dispose(){},onDidAccept(fn){this.accept=fn;return this;},
    onDidHide(fn){this.cancel=fn;return this;},onDidTriggerItemButton(fn){this.button=fn;return this;}};
  const api={ThemeIcon:class{constructor(id){this.id=id;}},window:{onDidCloseTerminal:()=>{},createQuickPick:()=>dialog=control},
    commands:{registerCommand:(id,fn)=>commands.set(id,fn)}};
  const view=picker(api,{subscriptions:[]});
  const result=view.show({sessions:[{key:'/a',label:'api'},{key:'/b',label:'billing'}]}, {},'/a');
  const row=dialog.items[1];
  dialog.button({item:row,button:row.buttons[0]});
  expect(dialog.items[0].label).toBe('billing');
  commands.get('goforge.live.tab')(1);
  expect(dialog.items.map(r=>r.link)).toEqual([true]);
  commands.get('goforge.live.tab')(0);
  const target=dialog.items[0];
  dialog.button({item:target,button:target.buttons[1]});
  commands.get('goforge.live.nextTab')();
  expect(dialog.items.map(r=>r.label)).toEqual(['billing','Связать сессию с агентами…']);
  dialog.selectedItems=[dialog.items[0]];
  dialog.accept();
  expect((await result).key).toBe('/b');
});

test('guide reads bindings, supports Russian search and aliases and contains no remote resources',async()=>{
  const item=describe({id:'goforge.live.previous',title:'Previous',keys:'cmd+l',caps:[['⌘','L']],when:'goforge.live.canSwap'});
  for(const query of ['⌘L','cmd + l','Command L','сесси','предыдущ'])expect(matches(item,query)).toBe(true);
  expect(matches(item,'alt+s')).toBe(false);
  expect(describe({...item,id:'goforge.live.tab',number:1}).title).toContain('Агенты');
  const html=await helpPage();
  expect(html).toContain("default-src 'none'");
  expect(html).not.toContain('@@');
  expect(html).not.toContain('innerHTML');
});
