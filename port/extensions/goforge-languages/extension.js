const {profiles,survey} = require('./profiles');

function activate(context, vscode=require('vscode')) {
  const {workspace,window,commands,extensions,ConfigurationTarget}=vscode;
  const execute=(...args)=>commands.executeCommand(...args);
  const config=()=>workspace.getConfiguration('allforge.languages');
  const mode=()=>config().inspect('extensions')?.globalValue??'ask';
  const cache=new Map(), seen=new Set(), pending=new Set();
  const key=root=>'language:'+root;
  let active, generation=0, timer, queue=Promise.resolve();
  function rootForEditor() {
    const file=window.activeTextEditor?.document.uri;
    const folders=(workspace.workspaceFolders||[]).filter(f=>f.uri.scheme==='file');
    return (file?.scheme==='file' && workspace.getWorkspaceFolder(file) || folders.find(f=>f.uri.fsPath===active?.root) || folders[0])?.uri.fsPath;
  }
  async function install(target,manual=false) {
    const current=()=>active===target && workspace.isTrusted && rootForEditor()===target.root && (manual||mode()!=='off');
    if(!current()) return;
    const {profile,root}=target;
    const candidates=profile.tools.filter(id=>!extensions.getExtension(id) && !pending.has(id));
    const missing=candidates.length ? await execute('_allforge.languages.missing',candidates):[];
    if(!current()) return;
    if(!missing.length) {
      if(manual) await window.showInformationMessage(profile.name+' · Всё установлено. Отключённые расширения останутся выключенными.');
      return;
    }
    const token=JSON.stringify([root,missing]);
    if(!manual && seen.has(token)) return;
    seen.add(token);
    if(manual || mode()!=='automatic') {
      const choice=await window.showInformationMessage(profile.name+' · Установить из Open VSX? '+missing.join(', '),
        'Установить один раз','Всегда для доверенных проектов','Позже');
      if(!current()) return;
      if(choice==='Всегда для доверенных проектов') await config().update('extensions','automatic',ConfigurationTarget.Global);
      else if(choice!=='Установить один раз') return;
    }
    for(const id of missing) {
      if(!current()) {seen.delete(token);break;}
      if(pending.has(id)||extensions.getExtension(id)||!profile.tools.includes(id)) continue;
      pending.add(id);
      try {
        await execute('workbench.extensions.installExtension',id,{installPreReleaseVersion:false});
      } catch(e) {
        void window.showWarningMessage('Не удалось установить '+id+'. Повторите через «Установить расширения для языка проекта». '+e.message);
      } finally {pending.delete(id);}
    }
  }
  async function refresh(force=false) {
    const id=++generation, root=rootForEditor(), file=window.activeTextEditor?.document.uri;
    let profile=null;
    if(root) {
      if(!cache.has(root)) cache.set(root,survey(root).catch(()=>{cache.delete(root);return ()=>null;}));
      profile=(await cache.get(root))(file?.scheme==='file'?file.fsPath:null,context.workspaceState.get(key(root)));
    }
    if(id!==generation) return;
    if(!force && active && root===active.root && profile?.name===active.profile?.name && String(profile?.tools)===String(active.profile?.tools)) return active;
    const target=active={root,profile};
    target.brand=await execute('_allforge.languages.display',profile);
    if(active===target && profile && workspace.isTrusted && mode()!=='off')
      queue=queue.then(()=>install(target)).catch(e=>console.warn('Language tools:',e.message));
    return target;
  }
  function invalidate(){
    clearTimeout(timer);
    timer=setTimeout(()=>{cache.clear();void refresh();},350);
  }
  context.subscriptions.push(
    commands.registerCommand('allforge.languages.select',async()=>{
      const root=rootForEditor();
      if(!root) return window.showInformationMessage('Сначала откройте локальную папку.');
      const selected=context.workspaceState.get(key(root));
      const choice=await window.showQuickPick([{label:'Автоматически',description:active?.profile?.name},
        ...profiles.map(p=>({label:p.name,name:p.name,description:p.tools.join(', ')||'Встроено'}))].map(item=>({...item,picked:item.name===selected})),
        {title:'Язык проекта',placeHolder:'Определить автоматически или закрепить язык за папкой'});
      if(!choice) return;
      await context.workspaceState.update(key(root),choice.name);
      cache.delete(root);
      await refresh(true);
    }),
    commands.registerCommand('allforge.languages.install',async()=>{
      if(!workspace.isTrusted) return window.showWarningMessage('Перед установкой расширений подтвердите доверие к проекту.');
      if(!active?.profile) return execute('allforge.languages.select');
      const target=active;
      queue=queue.then(()=>install(target,true)).catch(e=>window.showWarningMessage(e.message));
      await queue;
    }),
    window.onDidChangeActiveTextEditor(()=>refresh()),
    workspace.onDidChangeWorkspaceFolders(invalidate),
    workspace.onDidGrantWorkspaceTrust(()=>refresh(true)),
    workspace.onDidChangeConfiguration(e=>{
      if(e.affectsConfiguration('allforge.languages.extensions')) {seen.clear();void refresh(true);}
    }),
    {dispose(){clearTimeout(timer);generation++;active=undefined;}}
  );
  const watcher=workspace.createFileSystemWatcher('**/*',false,true,false);
  context.subscriptions.push(watcher,watcher.onDidCreate(invalidate),watcher.onDidDelete(invalidate));
  const ready=refresh();
  return {ready,current:()=>active,settled:()=>queue};
}
module.exports={activate};
