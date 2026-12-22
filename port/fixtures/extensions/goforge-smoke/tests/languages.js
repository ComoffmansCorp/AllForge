const vscode=require('vscode');
const assert=require('node:assert/strict');
exports.run=async()=>{
  const ext=vscode.extensions.getExtension('allforge.languages');
  assert.ok(ext,'language extension is present');
  const api=await ext.activate();
  await api.ready;
  const root=vscode.workspace.workspaceFolders[0].uri;
  for(const [file,lang] of [['users.go','Go'],['web/app.ts','TypeScript'],['api/users.py','Python'],['tools/lib.rs','Rust'],['users.go','Go']]){
    const editor=await vscode.window.showTextDocument(vscode.Uri.joinPath(root,file));
    for(let i=0;i<60 && api.current()?.brand!=='AllForge · '+lang;i++) await new Promise(r=>setTimeout(r,80));
    assert.equal(api.current()?.brand,'AllForge · '+lang);
    console.log('profile',api.current().brand,editor.document.languageId);
    assert.equal(editor.document.languageId,lang.toLowerCase());
  }
  for(const id of ['vscode.typescript-language-features','golang.go','vscode.python','vscode.rust']) assert.ok(vscode.extensions.getExtension(id),id);
  const missing=await vscode.commands.executeCommand('_allforge.languages.missing',['golang.go','vscode.rust','missing.example']);
  assert.deepEqual(missing,['missing.example']);
  console.log('AllForge language switch OK');
  const until=async check=>{
    for(let i=0;i<80;i++){if(check())return;await new Promise(r=>setTimeout(r,80));}
    assert.ok(check(),'Expected editor mode did not become active');
  };
  const editor=vscode.window.activeTextEditor;
  const term=vscode.window.createTerminal({name:'Test shell',cwd:root.fsPath});
  try {
    term.show();
    const pid=await term.processId;
    assert.ok(pid);
    await vscode.commands.executeCommand('allforge.agents');
    await until(()=>vscode.window.tabGroups.activeTabGroup.activeTab?.label==='Агенты');
    await new Promise(r=>setTimeout(r,900));
    await vscode.commands.executeCommand('allforge.ide');
    await until(()=>vscode.window.activeTextEditor?.document===editor.document);
    assert.equal(await term.processId,pid);
    assert.ok(vscode.window.terminals.includes(term));
    console.log('AllForge IDE / Agents round trip OK, shell retained');
  } finally {term.dispose();}
};
