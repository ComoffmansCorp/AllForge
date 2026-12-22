import {test,expect} from 'bun:test';
import {mkdtemp,writeFile,mkdir,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {defaults,launch,normalize,directory} from '../../extensions/goforge-run/config.js';
import {page} from '../../extensions/goforge-run/extension.js';

test('commands use fresh terminals and validate the trusted root and working directory at launch',async()=>{
  const root=await mkdtemp(join(tmpdir(),'forge-run-'));
  const terminals=[];
  const vscode={workspace:{workspaceFolders:[{uri:{scheme:'file',fsPath:root}}],isTrusted:true},
    window:{createTerminal:opts=>{
      const terminal={opts,show(){this.visible=true;},sendText(command,enter){this.input={command,enter};}};
      terminals.push(terminal);return terminal;
    }}};
  const cfg={name:'API',command:'go run .',cwd:'cmd',root};
  try {
    expect(await defaults([root])).toEqual([]);
    await mkdir(root+'/cmd');
    await writeFile(root+'/go.mod','module example.com/fixture');
    await writeFile(root+'/cmd/main.go','package main');
    expect((await defaults([root])).map(x=>x.command)).toEqual(['go run ./cmd','go test ./...','go build ./...']);
    const first=await launch(vscode,cfg);
    const second=await launch(vscode,cfg);
    expect(first).not.toBe(second);
    expect(first.visible).toBe(true);
    expect(first.input).toEqual({command:cfg.command,enter:true});
    expect(second.opts.cwd).toEndWith('/cmd');
    for (const patch of [{root:tmpdir()},{cwd:'../other'},{cwd:'/tmp'},{command:'hi\nthere'},{name:''}]) {
      expect(()=>normalize({...cfg,...patch},[root])).toThrow();
    }
    await symlink(tmpdir(),root+'/link');
    await expect(directory({...cfg,cwd:'link'})).rejects.toThrow('за пределами');
    vscode.workspace.isTrusted=false;
    await expect(launch(vscode,cfg)).rejects.toThrow('доверенный');
    expect(terminals).toHaveLength(2);
  } finally {await rm(root,{recursive:true});}
});
test('run editor uses local assets, CSP, fresh nonces and plain text',()=>{
  const html=page();
  expect(html).toContain("default-src 'none'");
  expect(html).not.toContain('@@');
  expect(html).not.toContain('innerHTML');
  expect(html).not.toBe(page());
});
