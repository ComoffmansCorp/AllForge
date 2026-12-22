const vscode = require('vscode');
const assert = require('node:assert/strict');

exports.run = async () => {
  const root = vscode.workspace.workspaceFolders[0].uri;
  const uri = vscode.Uri.joinPath(root,'internal/service/user.go');
  const editor = await vscode.window.showTextDocument(uri);
  assert.equal(editor.document.languageId,'go');
  const source = editor.document.getText();
  assert.match(source,/func .* GetUser\(/);
  console.log('ok opened Go project', root.fsPath);
  const ext = vscode.extensions.getExtension('golang.go');
  assert.ok(ext, 'missing golang.go');
  await ext.activate();
  assert.ok(ext.isActive);
  console.log('ok activated', ext.id,ext.packageJSON.version,process.version);
  const position = editor.document.positionAt(source.lastIndexOf('ctx.Err')+5);
  for (let i=0;i<30;i++) {
    await new Promise(resolve=>setTimeout(resolve,600));
    const hovers = await vscode.commands.executeCommand('vscode.executeHoverProvider',uri,position);
    if (!hovers?.length) continue;
    const hover = hovers[0];
    assert.equal(editor.document.getText(hover.range),'Err');
    console.log('ok hover range',hover.range.start.line,hover.range.start.character);
    const defs = await vscode.commands.executeCommand('vscode.executeDefinitionProvider',uri,position);
    const target = defs?.[0]?.targetUri ?? defs?.[0]?.uri;
    assert.ok(target?.fsPath.endsWith('/context/context.go'), 'expected Go standard library source');
    console.log('ok definition',target.fsPath);
    // RSCode reports registered commands. Activate the lazy extensions first.
    await vscode.extensions.getExtension('goforge.workspace').activate();
    await vscode.commands.executeCommand('goforge.database.open');
    assert.ok(vscode.extensions.getExtension('goforge.database').isActive);
    const commands = await vscode.commands.getCommands(true);
    for(const id of ['go.test.package','goforge.newModule','goforge.database.open']){
      assert.ok(commands.includes(id), 'missing '+id);
    }
    console.log('ok workspace commands and database activated');
    await checkNavigation(root);
    await testTerminal(root);
    return;
  }
  throw new Error('no hover for context.Context.Err');
};

async function testTerminal(root) {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'goforge-terminal-'));
  const output = path.join(dir,'result');
  const term = vscode.window.createTerminal({name:'AllForge smoke',cwd:root.fsPath,
    shellPath:'/bin/sh',shellArgs:[],env:{GOFORGE_RESULT:output,GOPROXY:'off',GOTOOLCHAIN:'local'}});
  try {
    term.show();
    term.sendText('go test ./... && echo passed > "$GOFORGE_RESULT"');
    for(let i=0;i<100;i++){
      await new Promise(resolve=>setTimeout(resolve,200));
      if (fs.existsSync(output) && fs.readFileSync(output,'utf8').trim()==='passed'){
        console.log('ok go test ./... inside the integrated terminal');
        return;
      }
    }
    throw new Error('integrated terminal did not complete go test');
  } finally {
    term.dispose();
    fs.rmSync(dir,{recursive:true});
  }
}

async function checkNavigation(root) {
  const commands = vscode.commands;
  const projects = vscode.extensions.getExtension('goforge.projects');
  const runner = vscode.extensions.getExtension('goforge.run');
  await projects.activate();
  await runner.activate();
  assert.ok(projects.isActive && runner.isActive);
  const context = await commands.executeCommand('_goforge.search.context');
  assert.ok(context.actions.some(c=>c.action==='goforge.run.manage'));
  const found=await commands.executeCommand('vscode.executeWorkspaceSymbolProvider','GetUser');
  assert.ok(found.some(s=>s.name.endsWith('GetUser') && s.location.uri.fsPath.endsWith('/user.go')));
  console.log('ok project manager, run commands, action catalog and workspace symbols');
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  for (const [query,file,line] of [['user_test.go:8','user_test.go',7],['? not found','user.go',23],['GetUser','user.go',17]]) {
    await commands.executeCommand('goforge.search',query);
    await wait(1100);
    await commands.executeCommand('quickInput.accept');
    await wait(450);
    const editor=vscode.window.activeTextEditor;
    assert.ok(editor.document.uri.fsPath.endsWith('/'+file),'search '+query+' opened '+editor.document.uri.fsPath);
    assert.equal(editor.selection.start.line,line,'Search '+query);
    console.log('ok search',query,file,line+1);
  }
  await commands.executeCommand('goforge.run.manage');
  const fs=require('node:fs');
  const path=require('node:path');
  const {launch}=require(path.join(runner.extensionPath,'config.js'));
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'goforge-two-'));
  const terminals=[];
  try {
    for(const cwd of ['cmd','internal/service']){
      const dest=path.join(dir,String(terminals.length));
      const term=await launch(vscode,{name:'Fixture',root:root.fsPath,cwd,command:"pwd > '"+dest.replaceAll("'","'\\''")+"'"});
      terminals.push(term);
    }
    assert.notEqual(terminals[0],terminals[1]);
    for (let i=0;i<60&&!fs.existsSync(path.join(dir,'1'));i++) await wait(200);
    for(const [index,cwd] of ['cmd','internal/service'].entries()){
      const file=path.join(dir,String(index));
      assert.ok(fs.existsSync(file),'terminal '+index+' did not start');
      assert.equal(fs.realpathSync(fs.readFileSync(file,'utf8').trim()),fs.realpathSync(path.join(root.fsPath,cwd)));
    }
    console.log('ok two separate integrated terminals with independent cwd');
  } finally { for (const t of terminals) t.dispose(); fs.rmSync(dir,{recursive:true}); }
}
