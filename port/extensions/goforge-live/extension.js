'use strict';
const path=require('node:path');
const {Watcher}=require('./watcher');
const {Sessions}=require('./sessions');
const {age,MARK_MS}=require('./activity');
const {decorations}=require('./decorations');
const {contains,groups,serviceLabels}=require('./services');

function activate(context) {
  const vscode=require('vscode');
  const {workspace,window,commands,Uri,ThemeIcon,ThemeColor}=vscode;
  const events=new vscode.EventEmitter();
  const status=window.createStatusBarItem('goforge.live.status',vscode.StatusBarAlignment.Left,47);
  status.name='Изменения';
  const paint=decorations(vscode,context);
  let stream,following=false,paused=false,followTimer,refreshTimer,clock,followSince=0,generation=0;
  let latestSequence=0,lastDisplay='',lastTree='',scope='';
  const openView='workbench.view.extension.goforge-live';
  const document=file=>workspace.textDocuments.find(d=>d.uri.scheme==='file' && d.uri.fsPath===file);
  const dirty=file=>!!document(file)?.isDirty;
  const entries=()=>stream?.activity.recent()||[];
  const inScope=e=>!scope || e.service===scope;
  const visible=()=>entries().filter(inScope);
  const itemFor=node=>stream?.activity.feed.get(typeof node==='string'?node:node?.file);
  const contextKey=(key,value)=>commands.executeCommand('setContext','goforge.live.'+key,value);
  const view=window.createTreeView('goforge.live.files',{
    showCollapseAll:false,
    treeDataProvider:{
      onDidChangeTreeData:events.event,
      getChildren(node) {
        const byService=groups(entries(),scope);
        if (!node && (scope || byService.size>1 || stream?.extra.size)) {
          const names=serviceLabels([...byService.keys(),...(stream?.extra.size?stream.roots:[])]);
          return [...byService.keys()].map(service=>({service,label:names.get(service)}));
        }
        const rows=node?byService.get(node.service)||[]:visible();
        return rows.map(({file})=>({file,grouped:!!node}));
      },
      getTreeItem(node) {
        if (node.service) {
          const rows=entries().filter(e=>e.service===node.service);
          const item=new vscode.TreeItem(node.label,vscode.TreeItemCollapsibleState.Expanded);
          item.id='service:'+node.service;
          item.iconPath=new ThemeIcon(scope?'pinned':'server',new ThemeColor('textLink.foreground'));
          item.description=rows.length+(rows.length===1?' file':' files')+
            (rows.length?' · '+age(Date.now()-rows[0].time):'');
          item.tooltip=node.service+'\n'+item.description+(scope?' · Под наблюдением':'');
          item.contextValue=scope?'pinned':'service';
          return item;
        }
        const entry=itemFor(node);
        if (!entry) return new vscode.TreeItem(path.basename(node.file));
        const {id,file,kind,added,deleted,time}=entry;
        const conflict=dirty(file);
        const relative=path.relative(entry.service,file);
        const name=path.basename(file);
        const label=entries().some(r=>r.id!==id && r.service===entry.service && path.basename(r.file)===name)?relative:name;
        const item=new vscode.TreeItem(label);
        const [icon,color]=conflict?['warning','editorWarning.foreground']:
          kind==='added'?['diff-added','testing.iconPassed']:kind==='deleted'?['diff-removed','errorForeground']:['diff-modified','textLink.foreground'];
        item.id=file;
        item.iconPath=new ThemeIcon(icon,new ThemeColor(color));
        const counts=added===null?'':[(added?'+'+added:''),(deleted?'−'+deleted:'')].filter(Boolean).join(' ');
        const elapsed=age(Date.now()-time);
        item.description=[conflict?'Есть несохранённые изменения':counts,node.grouped?'':elapsed].filter(Boolean).join(' · ');
        item.tooltip=file+'\n'+new Date(time).toLocaleTimeString()+' · '+kind+
          (counts?'   '+counts:'')+(conflict?'\nUnsaved changes protected. Compare disk versions separately.':'')+
          (entry.before===undefined?'\nНет предыдущего снимка.':'');
        item.contextValue=entry.before!==undefined?'comparable':'file';
        item.command={command:'goforge.live.open',title:'Открыть изменённый файл',arguments:[file]};
        return item;
      }
    }
  });
  const snapshots=workspace.registerTextDocumentContentProvider('goforge-live',{
    provideTextDocumentContent(uri) {
      const [,stamp,which]=uri.path.split('/');
      const entry=entries().find(e=>String(generation)+'-'+e.id===stamp);
      if (!entry || !['before','after'].includes(which)) throw Error('Срок хранения снимка истёк.');
      return entry[which]??'';
    }
  });
  async function compare(entry) {
    if (!entry || entry.before===undefined) return window.showInformationMessage('Предыдущая версия файла недоступна.');
    const name=path.basename(entry.file);
    const uri=side=>Uri.from({scheme:'goforge-live',path:'/'+generation+'-'+entry.id+'/'+side+'/'+name});
    await commands.executeCommand('vscode.diff',uri('before'),uri('after'),path.basename(entry.service)+' / '+name+' · Изменения · '+new Date(entry.time).toLocaleTimeString(),{preview:true});
  }
  async function open(entry,auto=false) {
    if (!entry || itemFor(entry)!==entry || (auto && !inScope(entry))) return;
    if (entry.after===null || dirty(entry.file)) {
      if (!auto) return compare(entry);
      return;
    }
    const uri=Uri.file(entry.file);
    const line=entry.changes[0]?.start||0;
    const selection=new vscode.Range(line,0,line,0);
    const editor=await window.showTextDocument(uri,{selection,preview:auto,preserveFocus:auto});
    if (editor.document.isDirty || (auto && (!following || !inScope(entry))) || itemFor(entry)!==entry) return;
    const range=editor.document.validateRange(selection);
    if (!auto) editor.selection=new vscode.Selection(range.start,range.end);
    editor.revealRange(range,vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    paint(editor,entry,Date.now());
  }
  function refresh() {
    clearTimeout(refreshTimer);
    refreshTimer=undefined;
    const now=Date.now();
    const rows=entries();
    const active=stream!==undefined;
    if (active) {
      const services=groups(rows);
      const n=scope?services.get(scope)?.length||0:rows.length;
      const count=scope?' · '+path.basename(scope)+'  '+n+'/'+rows.length:
        (services.size>1?' · '+services.size+' services':rows.length?' '+rows.length:'');
      status.text=(following?'$(eye) Наблюдение':paused?'$(debug-pause) Пауза':'$(pulse) Изменения')+count;
      status.color=following?new ThemeColor('textLink.foreground'):paused?new ThemeColor('editorWarning.foreground'):undefined;
      status.tooltip=following?'Перестать следить за правками':paused?'Наблюдение остановлено из-за несохранённых правок. Откройте «Изменения».':'Открыть изменения';
      if (scope) status.tooltip+='\n'+scope+' · '+n+' of '+rows.length+' files';
      status.command=following?'goforge.live.stop':openView;
      status.show();
    } else status.hide();
    const treeKey=JSON.stringify([scope,stream?.extra.size,rows.filter(inScope).map(e=>[e.id,e.service,dirty(e.file),age(now-e.time)])]);
    if (treeKey!==lastTree) {
      lastTree=treeKey;
      view.message=scope && !rows.some(inScope)?'Ожидаем изменения в '+path.basename(scope)+'. Используйте фильтр для просмотра всех сервисов.':undefined;
      events.fire(undefined);
    }
    const badges=stream?.activity.badges(now,dirty)||[];
    const display=JSON.stringify(badges);
    if (display!==lastDisplay) {
      lastDisplay=display;
      void commands.executeCommand('_goforge.live.display',badges);
    }
    for (const editor of window.visibleTextEditors) {
      const file=editor.document.uri.fsPath;
      paint(editor,stream?.activity.feed.get(file),now);
    }
    clearTimeout(clock);
    if (rows.length) {
      const newest=now-rows[0].time;
      const delay=newest<1250?1300-newest:newest<15000?1000:newest<60000?5000:newest<MARK_MS?15000:60000;
      if (newest<MARK_MS || view.visible) clock=setTimeout(refresh,delay);
    }
  }
  function queueRefresh() {
    if (!refreshTimer) refreshTimer=setTimeout(refresh,60);
  }
  function follow(value,blocked=false) {
    clearTimeout(followTimer);
    following=!!stream && value;
    paused=blocked;
    followSince=stream?.serial||0;
    void contextKey('following',following);
    refresh();
  }
  function updated(entry,seq) {
    queueRefresh();
    if (!following || !entry || !inScope(entry) || entry.after===null || seq<=followSince || seq<latestSequence) return;
    latestSequence=seq;
    clearTimeout(followTimer);
    followTimer=setTimeout(()=>{
      if (!following || !inScope(entry) || itemFor(entry)!==entry) return;
      if (window.activeTextEditor?.document.isDirty || dirty(entry.file)) return follow(false,true);
      // The IDE owns reload and conflict resolution. Following only navigates.
      void open(entry,true).catch(()=>{ /* The file may have moved again. */ });
    },300);
  }
  function setScope(dir) {
    if (!stream || typeof dir!=='string' || (dir && !stream.services().has(dir))) return;
    scope=dir;
    // Invalidate queued navigations from the previous scope.
    clearTimeout(followTimer);
    followSince=stream.serial;
    void contextKey('filtered',!!scope);
    refresh();
  }
  async function addService() {
    const current=stream;
    if (!current) return;
    const folders=await window.showOpenDialog({canSelectFiles:false,canSelectFolders:true,canSelectMany:true,
      title:'Наблюдать за сервисами в этом окне',openLabel:'Следить'});
    for (const uri of folders||[]) {
      if (stream!==current) return;
      const error=await current.addFolder(uri);
      if (error) void window.showWarningMessage(path.basename(uri.fsPath)+' · '+error);
    }
  }
  async function chooseService(dir) {
    const current=stream;
    if (!current) return;
    if (typeof dir==='string') return setScope(dir);
    const byService=groups(entries());
    const names=serviceLabels(current.services());
    const options=[{label:'Все сервисы',iconPath:new ThemeIcon(scope?'layers':'check'),dir:''}];
    for (const [dir,label] of names) {
      const n=byService.get(dir)?.length||0;
      options.push({label,description:(n?n+(n===1?' file':' files')+'  ·  ':'')+dir,
        iconPath:new ThemeIcon(dir===scope?'check':'server'),dir});
    }
    options.push({label:'Сменить сессию…',iconPath:new ThemeIcon('multiple-windows'),sessions:true});
    options.push({label:'Следить за другим сервисом…',iconPath:new ThemeIcon('add'),add:true});
    for (const root of current.extra.keys())
      options.push({label:'Перестать следить за '+names.get(root),description:root,remove:root,iconPath:new ThemeIcon('close')});
    const pick=await window.showQuickPick(options,{title:'Изменения · Сервисы',
      placeHolder:'Отслеживание изменений по сервисам',matchOnDescription:true});
    if (stream!==current || !pick) return;
    if (pick.add) return addService();
    if (pick.sessions) return commands.executeCommand('goforge.live.sessions');
    if (pick.remove) {
      current.removeFolder(pick.remove);
      sessions.prune();
      if (scope && contains(pick.remove,scope)) {follow(false);setScope('');}
      return;
    }
    setScope(pick.dir);
  }
  function start() {
    generation++;
    sessions.reset();
    stream?.dispose();
    stream=undefined;
    latestSequence=0;
    scope='';
    if (workspace.isTrusted && workspace.workspaceFolders?.some(f=>f.uri.scheme==='file') &&
        workspace.getConfiguration('goforge.live').get('enabled',true)) stream=new Watcher(vscode,updated);
    void contextKey('active',!!stream);
    void contextKey('filtered',false);
    lastTree='reset';
    follow(false);
  }
  const sessions=new Sessions(vscode,context,()=>stream,()=>scope,setScope);
  const register=(name,fn)=>commands.registerCommand('goforge.live.'+name,fn);
  context.subscriptions.push(events,status,view,snapshots,
    register('follow',()=>follow(true)),register('stop',()=>follow(false)),register('toggle',()=>follow(!following)),
    register('compare',node=>compare(itemFor(node))),
    register('diff',()=>{
      const rows=visible();
      const active=window.activeTextEditor?.document.uri.fsPath;
      return compare(rows.find(e=>e.file===active) || rows.find(e=>e.file===view.selection[0]?.file) || rows[0]);
    }),
    register('scope',chooseService),register('addService',addService),
    register('pin',node=>setScope(node?.service)),register('all',()=>setScope('')),
    register('latest',()=>open(visible()[0])),
    register('open',node=>open(itemFor(node))),
    register('clear',()=>{
      clearTimeout(followTimer);
      if (stream) for (const e of visible()) stream.activity.forget(e.file);
      refresh();
    }),
    workspace.onDidChangeWorkspaceFolders(start),
    workspace.onDidGrantWorkspaceTrust(start),
    workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('goforge.live.enabled')) start();}),
    window.onDidChangeVisibleTextEditors(queueRefresh),
    view.onDidChangeVisibility(queueRefresh),
    workspace.onDidChangeTextDocument(({document:doc})=>{
      if (!stream || doc.uri.scheme!=='file') return;
      if (doc.isDirty && following) follow(false,true);
      if (stream.activity.feed.has(doc.uri.fsPath)) queueRefresh();
    }),
    {dispose(){
      stream?.dispose();
      clearTimeout(refreshTimer);clearTimeout(clock);clearTimeout(followTimer);
    }});
  start();
  // Read-only metadata for integrations. No snapshot text crosses this API.
  return {
    get ready(){return stream?.ready;},
    get following(){return following;},
    get scope(){return scope;},
    get changes(){return entries().map(({file,service,kind,time,added,deleted,changes})=>({file,service,kind,time,added,deleted,line:changes[0]?.start,conflict:dirty(file)}));}
  };
}
module.exports={activate};
