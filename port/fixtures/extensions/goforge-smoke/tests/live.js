const vscode=require('vscode');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,label) {
  for (let i=0;i<80;i++) {
    if(check()) {console.log('ok',label);return;}
    await wait(100);
  }
  throw Error('Timed out: '+label);
}

// Run exclusively against the temporary folder made by port/goforge/live-smoke.
exports.run=async()=>{
  const {workspace,window,commands,Uri}=vscode;
  const root=workspace.workspaceFolders[0].uri.fsPath;
  assert.equal(await fs.readFile(path.join(root,'.goforge-test'),'utf8'),'disposable\n');
  const file=path.join(root,'model.go'), second=path.join(root,'service.go'), fresh=path.join(root,'extra.go');
  const ext=vscode.extensions.getExtension('goforge.live');
  const api=await ext.activate();
  await api.ready;
  assert.ok(workspace.isTrusted);
  const show=file=>window.showTextDocument(Uri.file(file),{preview:false});
  const editor=await show(file);
  const run=(command,...args)=>commands.executeCommand('goforge.live.'+command,...args);
  const find=name=>api.changes.find(e=>e.file===name);
  assert.equal(api.following,false);
  await editor.edit(builder=>builder.insert(new vscode.Position(2,0),'// local\n'));
  await editor.document.save();
  await wait(750);
  assert.equal(api.changes.length,0,'local saves should be suppressed');
  console.log('ok local save filtered');
  const update='package demo\n\n// local\nconst Answer = 42\n';
  await fs.writeFile(file,update);
  await until(()=>find(file)?.line===3 && editor.document.getText()===update,'external edit, line range and clean reload');
  assert.equal(find(file).added,1);
  assert.equal(find(file).deleted,1);
  await fs.writeFile(second+'.tmp','package demo\n\nfunc Value() int { return Answer }\n');
  await fs.rename(second+'.tmp',second);
  await until(()=>find(second)?.line===2,'closed file replaced atomically');
  await wait(600);
  assert.equal(window.activeTextEditor.document.uri.fsPath,file);
  console.log('ok passive mode kept the active editor');
  const orders=path.join(root,'orders'),inventory=path.join(root,'inventory');
  const main=folder=>path.join(folder,'main.go');
  const write=(dir,n)=>fs.writeFile(main(dir),'package main\n\nfunc main() { println('+n+') }\n');
  await Promise.all([write(orders,1),write(inventory,2)]);
  await until(()=>find(main(orders))?.service===orders && find(main(inventory))?.service===inventory,
    'simultaneous main.go edits grouped by nearest go.mod');
  assert.equal(find(main(orders)).line,2);
  assert.equal(find(main(inventory)).line,2);
  await run('sessions',orders);
  await until(()=>api.scope===orders && window.activeTextEditor?.document.uri.fsPath===main(orders),'service session opens latest edit');
  const caret=new vscode.Position(2,4);
  window.activeTextEditor.selection=new vscode.Selection(caret,caret);
  await wait(180);
  await run('sessions',inventory);
  await until(()=>api.scope===inventory && window.activeTextEditor?.document.uri.fsPath===main(inventory),'switch to sibling service');
  await run('previous');
  await until(()=>api.scope===orders && window.activeTextEditor?.document.uri.fsPath===main(orders) &&
    window.activeTextEditor.selection.active.isEqual(caret),'previous session restores file and caret');
  await run('previous');
  await until(()=>api.scope===inventory && window.activeTextEditor?.document.uri.fsPath===main(inventory),'previous toggles back');
  await run('scope',orders);
  assert.equal(api.scope,orders);
  await run('follow');
  await write(orders,3);
  await wait(100);
  await write(inventory,4);
  await until(()=>window.activeTextEditor?.document.uri.fsPath===main(orders),'follow pinned service');
  await wait(700);
  assert.equal(window.activeTextEditor.document.uri.fsPath,main(orders));
  assert.ok(find(main(inventory)).time>=find(main(orders)).time);
  console.log('ok other service still recorded without switching editors');
  await run('clear');
  assert.ok(!find(main(orders)) && find(main(inventory)));
  await run('all');
  assert.equal(api.scope,'');
  await run('stop');
  // Exercise an outside folder through the same file watcher as the folder
  // picker, without granting commands the power to add arbitrary paths.
  const {Watcher}=require(path.join(ext.extensionPath,'watcher.js'));
  const other=new Watcher(vscode,()=>{});
  const payments=path.join(path.dirname(root),'payments');
  try {
    await other.ready;
    assert.equal(await other.addFolder(Uri.file(payments)),undefined);
    await write(payments,5);
    await until(()=>other.activity.feed.get(main(payments))?.service===payments,'separate repository received');
    assert.equal(other.activity.feed.get(main(payments)).changes[0]?.start,2);
    assert.ok(!find(main(payments)));
    other.removeFolder(payments);
    await write(payments,6);
    await wait(650);
    assert.ok(!other.activity.feed.has(main(payments)) && !other.activity.cache.has(main(payments)));
    console.log('ok detached service no longer observed');
  } finally {other.dispose();}
  // Isolate session history and use real terminals without a modal folder dialog.
  const {Sessions}=require(path.join(ext.extensionPath,'sessions.js'));
  const disposable=[];
  const source={services:()=>new Set([orders,inventory]),activity:{recent:()=>[]}};
  const fakeCommands={registerCommand:()=>new vscode.Disposable(()=>{}),executeCommand:()=>Promise.resolve()};
  const store=new Map();
  const context={subscriptions:disposable,workspaceState:{get:k=>store.get(k),update:(k,v)=>store.set(k,v)}};
  let filter='';
  const instance=new Sessions({...vscode,commands:fakeCommands},context,
    ()=>source,()=>filter,dir=>filter=dir);
  let t1,t2;
  try {
    await instance.launch(orders,'Demo shell');
    t1=instance.history[0];
    await until(()=>window.activeTerminal===t1 && filter===orders,'named shell in orders');
    const firstPid=await t1.processId;
    await instance.launch(inventory,'Demo shell');
    t2=instance.history[0];
    await until(()=>window.activeTerminal===t2 && filter===inventory,'distinct shell with same title');
    assert.notEqual(t1,t2);
    await instance.select(instance.history[1]);
    await until(()=>window.activeTerminal===t1 && filter===orders,'switch back to existing terminal');
    assert.equal(await t1.processId,firstPid);
    await instance.launch(orders,'Demo shell');
    assert.equal(instance.history[0],t1);
    assert.ok(window.terminals.includes(t2));
    console.log('ok terminal reuse, second shell remains open');
  } finally {t1?.dispose();t2?.dispose();for (const d of disposable) d.dispose();}
  await run('follow');
  assert.equal(api.following,true);
  await fs.writeFile(fresh,'package demo\n\nconst Extra = 0\n');
  await until(()=>find(fresh)?.kind==='added' && window.activeTextEditor?.document.uri.fsPath===fresh,'follow new file');
  await fs.writeFile(second,'package demo\n\nfunc Value() int { return Answer + Extra }\n');
  await until(()=>window.activeTextEditor?.document.uri.fsPath===second,'follow next external edit');
  const target=window.activeTextEditor;
  await target.edit(edit=>edit.insert(new vscode.Position(0,0),'// unsaved draft\n'));
  await until(()=>!api.following && target.document.isDirty,'typing stops follow');
  await fs.writeFile(second,'package demo\n\nfunc Value() int { return 7 }\n');
  await until(()=>find(second)?.conflict,'dirty model marked');
  await wait(750);
  assert.match(target.document.getText(),/unsaved draft/);
  assert.match(await fs.readFile(second,'utf8'),/return 7/);
  assert.equal(window.activeTextEditor.document.uri.fsPath,second);
  console.log('ok unsaved buffer preserved independently of disk');
  await run('compare',second);
  await until(()=>workspace.textDocuments.some(d=>d.uri.scheme==='goforge-live'&&d.getText().includes('return 7')),'diff gets a read-only disk snapshot');
  await fs.unlink(file);
  await until(()=>find(file)?.kind==='deleted','deleted file retained');
  await run('clear');
  assert.equal(api.changes.length,0);
  console.log('ok cleared the feed');
  const bindings=await commands.executeCommand('_goforge.shortcuts.list');
  assert.ok(bindings.length>100 && bindings.every(b=>b.caps.length>0 && !('args' in b)));
  assert.ok(bindings.some(b=>b.id==='goforge.live.tab' && b.number===1));
  assert.ok(bindings.some(b=>b.id==='goforge.live.previous' && b.keys.includes('l')));
  assert.ok(bindings.some(b=>b.id==='goforge.search' && b.caps.length===2));
  console.log('ok shortcuts from resolver',bindings.length);
  const shortcut=bindings.find(b=>b.id==='workbench.action.selectTheme');
  assert.ok(shortcut);
  console.log('ok color theme picker shortcut',shortcut.keys);
  await commands.executeCommand('goforge.shortcuts');
  await until(()=>window.tabGroups.all.some(group=>group.tabs.some(t=>t.label==='Keyboard Shortcuts')),'shortcut page opened');
};
