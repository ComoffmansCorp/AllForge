const {readFileSync} = require('node:fs');
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const {defaults,normalize,directory,launch} = require('./config');
const {search} = require('./search');

function page() {
  const read = file=>readFileSync(path.join(__dirname,file),'utf8');
  return read('page.html').replaceAll('@@nonce@@',randomBytes(20).toString('hex'))
    .replace('@@style@@',()=>read('palette.css')+'\n'+read('style.css'))
    .replace('@@client@@',()=>read('client.js'));
}
function activate(context) {
  const vscode = require('vscode');
  const {workspace,window,commands} = vscode;
  const scopes={};
  const roots = ()=>(workspace.workspaceFolders||[]).filter(f=>f.uri.scheme==='file').map(f=>f.uri.fsPath);
  const key = 'commands.v1';
  const store = context.workspaceState;
  let panel, saving = false;
  let state;
  function load() {
    return state ||= (async()=>{
      const saved = store.get(key);
      if (Array.isArray(saved)) return saved;
      return defaults(roots());
    })();
  }
  const visible = async()=> (await load()).filter(c=>roots().includes(c.root));
  async function run(id) {
    const config=(await visible()).find(c=>c.id===id);
    if (!config) throw Error('Конфигурация больше недоступна.');
    await launch(vscode,config);
  }
  async function sync() {
    return panel?.webview.postMessage({type:'state',roots:roots(),items:await visible(),trusted:workspace.isTrusted});
  }
  async function change(message) {
    if (saving) throw Error('Идёт сохранение конфигурации.');
    saving=true;
    try {
      const all=await load();
      const {id,type}=message;
      const existing=(await visible()).find(item=>item.id===id);
      if ((type==='remove'||id) && !existing) throw Error('Конфигурация не найдена.');
      let next;
      if (type==='remove') next=all.filter(c=>c!==existing);
      else {
        const updated=normalize(message.fields,roots(),existing?.id);
        await directory(updated);
        next=existing?all.map(c=>c===existing?updated:c):[...all,updated];
      }
      await store.update(key,next);
      state=Promise.resolve(next);
      await sync();
    } finally { saving=false; }
  }
  function manage() {
    if (!roots().length) return window.showInformationMessage('Сначала откройте локальный проект.');
    if (panel) return panel.reveal();
    const current=panel=window.createWebviewPanel('goforge.run','Конфигурации запуска',vscode.ViewColumn.Active,
      {enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[]});
    const listener=current.webview.onDidReceiveMessage(async message=>{
      if (current!==panel) return;
      try {
        switch(message?.type) {
          case 'ready': await sync(); break;
          case 'save': case 'remove': await change(message); break;
          case 'run': await run(message.id); break;
        }
      } catch (e) { await current.webview.postMessage({type:'error',message:e.message}); }
    });
    current.onDidDispose(()=>{listener.dispose(); panel=undefined;});
    current.webview.html=page();
  }
  const options=async()=> (await visible()).map(c=>({
    label:c.name, detail:c.command, iconPath:new vscode.ThemeIcon('play-circle'),
    description:roots().length>1 ? path.basename(c.root)+' / '+c.cwd : c.cwd==='.'?'':c.cwd, id:c.id
  }));
  async function pick() {
    const items=await options();
    if (!items.length) return manage();
    const choice=await window.showQuickPick([...items,{label:'Изменить конфигурации запуска…',iconPath:new vscode.ThemeIcon('settings-gear')}],
      {title:'Запустить в новом терминале',placeHolder:'Имя или команда',matchOnDetail:true,matchOnDescription:true});
    if (choice) return choice.id?run(choice.id):manage();
  }
  const register=(id,fn)=>commands.registerCommand('goforge.'+id,async arg=>{
    try { await fn(arg); } catch(e) { await window.showErrorMessage(e.message); }
  });
  context.subscriptions.push(register('shortcuts',require('./shortcuts').shortcuts(vscode,context)),register('run.manage',manage),register('run.pick',pick),
    commands.registerCommand('_goforge.search.scope',prefix=>scopes.change?.(prefix)),
    register('search',query=>search(vscode,options,run,query,scopes)),workspace.onDidGrantWorkspaceTrust(sync),
    workspace.onDidChangeWorkspaceFolders(()=>{state=undefined; return sync();}), {dispose:()=>panel?.dispose()});
}
module.exports={activate,page};
