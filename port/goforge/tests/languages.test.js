import {test, expect} from 'bun:test';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {survey,profiles} from '../../extensions/goforge-languages/profiles.js';
import {activate} from '../../extensions/goforge-languages/extension.js';

async function fixture(names,fn){
  const root=await mkdtemp(join(tmpdir(),'allforge-'));
  try{
    for(const n of names) {
      await mkdir(dirname(join(root,n)),{recursive:true});
      await writeFile(join(root,n),'not valid manifest content');
    }
    await fn(root);
  }finally{await rm(root,{recursive:true,force:true});}
}
test('local root, nested services, mixed sources, exclusions and pinning',()=>fixture(
  ['go.mod','main.go','web/package.json','web/src/ui.tsx','web/eslint.config.js','api/pyproject.toml','api/index.py',
   'node_modules/other/Cargo.toml','dist/req.js','tools/Cargo.toml','tools/src/lib.rs'],async root=>{
    await symlink(join(root,'tools'),join(root,'external'));
    const get=await survey(root);
    expect(get().name).toBe('Go');
    expect(get(join(root,'web/src/ui.tsx')).name).toBe('TypeScript');
    expect(get(join(root,'web/src/ui.tsx')).tools).toContain('dbaeumer.vscode-eslint');
    expect(get(join(root,'api/index.py')).name).toBe('Python');
    expect(get(join(root,'tools/src/lib.rs')).name).toBe('Rust');
    expect(get(join(root,'external/src/lib.rs')).name).toBe('Go');
    expect(get(join(root,'tools/src/lib.rs'),'C++').name).toBe('C++');
  }));
test('every profile resolves from source and unknown roots remain neutral', async()=>{
  for (const p of profiles) await fixture(['a.'+p.types[0]],async root=>expect((await survey(root))()?.name).toBe(p.name));
  await fixture(['README.md','target/a.rs','vendor/a.go','.venv/script.py'],async root=>expect((await survey(root))()).toBeNull());
});
test('trust, built-ins, disabled tools and user-only automatic installs',()=>fixture(['pyproject.toml'],async root=>{
  const installed=[], handlers={},on=fn=>fn;
  let mode='off', trust,change;
  const workspace={isTrusted:false,workspaceFolders:[{uri:{scheme:'file',fsPath:root}}],
    onDidChangeWorkspaceFolders:on,onDidGrantWorkspaceTrust:fn=>trust=fn,onDidChangeConfiguration:fn=>change=fn,
    createFileSystemWatcher:()=>({onDidCreate:on,onDidDelete:on}),getConfiguration:()=>({inspect:()=>({globalValue:mode,workspaceValue:'automatic'})})};
  const api=activate({workspaceState:{get:()=>undefined},subscriptions:[]},{workspace,window:{onDidChangeActiveTextEditor:on},
    commands:{registerCommand:(cmd,fn)=>handlers[cmd]=fn,async executeCommand(cmd,id){
      if(cmd.endsWith('.missing')) return id.filter(i=>i!=='charliermarsh.ruff');
      if(cmd.endsWith('.display')) return 'AllForge · '+id.name;
      if(cmd.endsWith('.installExtension')) installed.push(id);
    }},extensions:{getExtension:id=>id==='ms-python.python'}});
  await api.ready;
  expect(api.current().brand).toBe('AllForge · Python');
  workspace.isTrusted=true;await trust();await api.settled();
  expect(installed).toEqual([]);
  mode='automatic';change({affectsConfiguration:()=>true});
  await new Promise(resolve=>setTimeout(resolve,10));
  await api.settled();
  expect(installed).toEqual(['detachhead.basedpyright']);
}));
