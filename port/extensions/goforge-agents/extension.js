const {readFileSync}=require('node:fs');
const {Terminals}=require('./terminals');
const {randomUUID,randomBytes}=require('node:crypto');
const path=require('node:path');
const {Board,makeTask}=require('./runner');
const {changes,review,isolate}=require('./review');

const {Consoles,list,preview}=require('./console');
function page(vendor=path.join(__dirname,'vendor')){
  const assets=name=>readFileSync(path.join(vendor,name),'utf8');
  const embedded=require('node:fs').existsSync(path.join(vendor,'xterm.js'));
  const read=name=>readFileSync(path.join(__dirname,name),'utf8');
  return read('index.html').replaceAll('@@nonce@@',randomBytes(20).toString('hex'))
    .replace('@@style@@',()=>read('../goforge-run/palette.css')+'\n'+(embedded?assets('xterm.css'):'')+'\n'+read('style.css'))
    .replace('@@terminal@@',()=>embedded?assets('xterm.js')+'\n;'+assets('addon-fit.js')+'\n':'')
    .replace('@@client@@',()=>read('client.js'));
}
function activate(context,vscode=require('vscode')) {
  const {commands,window,workspace,ViewColumn}=vscode;
  const store=context.workspaceState, key='agents.v1', saved=store.get(key)||{};
  const spaces=new Map(),notes=saved.notes||[], tasks=saved.tasks||[];
  const trees=saved.trees||[], treeDir=path.join(context.globalStorageUri.fsPath,'worktrees');
  const folders=()=> (workspace.workspaceFolders||[]).filter(f=>f.uri.scheme==='file').map(f=>f.uri.fsPath);
  let panel,previous,selection='',selected,focusFile,fileRows=[],generation=0,refreshTimer,logTimer,disposed=false;
  const terminals=new Terminals(vscode,()=>state());
  const inbox=new Set();
  const post=message=>panel?.webview.postMessage(message);
  const consoles=new Consoles(post);
  const error=e=>post({type:'error',message:e.message||String(e)});
  for(const t of tasks) {
    if(['queued','running'].includes(t.status)) t.status='interrupted';
    t.log='';
  }
  function persist(){
    return store.update(key,{notes,trees,tasks:tasks.map(({log,...task})=>task)});
  }
  function state(){
    if(!panel||disposed) return;
    return post({type:'state',trusted:workspace.isTrusted,selected,
      spaces:[...spaces.values()].map(({id,label,cwd,base})=>({id,label,cwd,isolated:!!base})),
      terminals:[...terminals.sessions].map(([term,info],index)=>({index,name:term.name,...info})),
      inbox:[...inbox],hasSelection:!!selection,
      tasks:tasks.filter(t=>spaces.has(t.space)).map(({log,answer,...t})=>({...t,excerpt:answer?.slice(0,240)})),
      notes:notes.filter(n=>n.space===selected)});
  }
  const board=new Board(spaces,tasks,save=>{
    if(disposed) return;
    if(save) {
      void persist().catch(error);
      state(); schedule();
    }
    if(!logTimer) logTimer=setTimeout(()=>{
      logTimer=null;
      void post({type:'logs',logs:Object.fromEntries(tasks.filter(t=>spaces.has(t.space)).map(t=>[t.id,t.log||t.answer]))});
    },150);
  },async(...args)=>{
    const [task,cwd]=args;
    const space=spaces.get(task.space);
    verify(space);
    if(cwd!==space.cwd) throw Error('Рабочая папка изменилась');
    try {
      return await terminals.run(...args);
    } finally {
      if(!disposed&&!args[4].aborted) {
        inbox.add(task.id);
        if(!panel?.visible) void window.showInformationMessage('Завершена задача в папке '+space.label,'Проверка').then(choice=>{
          if(choice==='Проверка'){show();void select(task.space).catch(error);}
        });
      }
    }
  });
  function verify(space){
    if(!workspace.isTrusted||!space||!folders().includes(space.root)) throw Error('Откройте локальную папку и подтвердите доверие к ней.');
  }
  terminals.stop=id=>board.stop([id]);
  function loadSpaces(){
    spaces.clear();
    for(const root of folders()){
      spaces.set(root,{id:root,root,label:path.basename(root),cwd:root});
      for(const tree of trees.filter(t=>t.root===root&&/^[a-f0-9-]{36}$/.test(t.id)))
        spaces.set(tree.id,{...tree,cwd:path.join(treeDir,tree.id)});
    }
    for(const [id,item] of consoles.items)if(!spaces.has(item.space))consoles.close(id);
    if(!spaces.has(selected)) selected=spaces.keys().next().value;
    board.stop(tasks.filter(t=>!spaces.has(t.space)).map(t=>t.id));
  }
  function schedule(){
    clearTimeout(refreshTimer);
    if(panel) refreshTimer=setTimeout(()=>void refresh().catch(error),450);
  }
  async function refresh(file=focusFile) {
    const id=++generation,space=spaces.get(selected);
    if(!panel||!space||!workspace.isTrusted) return;
    verify(space);
    let data;
    try{data=await changes(space.cwd,space.base);}
    catch(e){
      if(id!==generation||!panel)return;
      if(e.code!==128)throw e;
      fileRows=[];focusFile=undefined;
      return post({type:'review',branch:'',files:[],rows:[],message:'Для сравнения откройте репозиторий Git хотя бы с одним коммитом.'});
    }
    if(id!==generation||!panel) return;
    const entry=data.files.find(f=>f.path===file)||data.files[0];
    let rows=[],message='';
    if(entry) try {
      rows=await review(space.cwd,entry,space.base);
      if(!rows.length) message='Нет текстовых изменений.';
    } catch(e) {message=e.message;}
    if(id!==generation||!panel) return;
    focusFile=entry?.path;fileRows=rows.slice(0,6000);
    return post({type:'review',...data,file:focusFile,rows:fileRows,message:rows.length>6000?'Показаны первые 6 000 строк.':message});
  }
  async function select(id){
    if(!spaces.has(id)) throw Error('Рабочая папка недоступна.');
    generation++;
    selected=id;fileRows=[];focusFile=undefined;
    state();await refresh();
  }
  async function confirm(message,action,detail){
    return await window.showWarningMessage(message,{modal:true,detail},action)===action;
  }
  async function handle(data){
    if(data?.type==='ready'){
      state();post({type:'logs',logs:Object.fromEntries(tasks.filter(t=>spaces.has(t.space)).map(t=>[t.id,t.log||t.answer]))});
      return refresh();
    }
    if(data?.type==='open') return commands.executeCommand('workbench.action.files.openFolder');
    if(data?.type==='trust') return commands.executeCommand('workbench.trust.manage');
    if(data?.type==='select') return select(data.id);
    const space=spaces.get(selected);
    verify(space);
    if(data.space!==selected) throw Error('Папка изменилась. Повторите действие.');
    switch(data.type) {
      case 'shell':return consoles.open(space);
      case 'input':case 'resize':case 'closeShell':return consoles.handle(space,data);
      case 'list':{
        const items=await list(space.cwd,data.path);
        if(space.id===selected)return post({type:'entries',space:selected,path:data.path,items});
        return;
      }
      case 'preview':case 'editFile':{
        const {file,rows}=await preview(space.cwd,data.path);
        if(space.id!==selected)return;
        if(data.type==='editFile')return window.showTextDocument(vscode.Uri.file(file));
        return post({type:'preview',space:selected,file:data.path,rows});
      }
      case 'refresh':return refresh();
      case 'file':return refresh(data.file);
      case 'terminal':terminals.open(space);return;
      case 'pair':{
        const first=terminals.open(space,null,space.label+' · 1');
        terminals.open(space,first,space.label+' · 2');
        return;
      }
      case 'focus':{
        const term=[...terminals.sessions.keys()][data.index];
        if(term&&terminals.sessions.get(term).space===selected)term.show();
        return;
      }
      case 'finish':
      case 'copy':{
        const term=[...terminals.sessions].find(([shell,t])=>t.id===data.id&&terminals.waiting.has(shell))?.[0];
        const entry=terminals.waiting.get(term);
        if(!entry)throw Error('Интерактивная задача уже завершена.');
        if(data.type==='copy'){
          await vscode.env.clipboard.writeText(entry.prompt);
          return term.show();
        }
        const result=await window.showInputBox({title:'Завершить задачу',prompt:'Результат для следующих задач. Проверьте, нет ли секретных данных.',placeHolder:'Итог, результат тестов или следующий шаг'});
        if(result!==undefined)entry.resolve(result.trim().slice(0,6000));
        return;
      }
      case 'selection':return post({type:'selection',text:selection});
      case 'seen':inbox.delete(data.id);return state();
      case 'worktree':{
        const label=await window.showInputBox({title:'Новое рабочее дерево Git',prompt:'За основу берётся последний коммит. Несохранённые в Git правки останутся здесь.',placeHolder:'Название рабочей папки'});
        if(!label?.trim()) return;
        verify(space);
        const id=randomUUID();
        const {base}=await isolate(space.root,treeDir,id);
        trees.push({id,root:space.root,label:label.trim().slice(0,64),base});
        await persist();loadSpaces();return select(id);
      }
      case 'note':{
        const row=fileRows[data.index],text=data.text?.trim();
        if(!row||focusFile!==data.file||row.text!==data.line) throw Error('Строка изменилась. Откройте замечание заново.');
        if(!text||text.length>3000) throw Error('Введите замечание до 3 000 символов.');
        notes.push({id:randomUUID(),space:selected,file:focusFile,before:row.before,after:row.after,code:row.text.slice(0,300),text});
        await persist();return state();
      }
      case 'resolve':{
        const i=notes.findIndex(n=>n.id===data.id&&n.space===selected);
        if(i>=0) notes.splice(i,1);
        await persist();return state();
      }
      case 'add':{
        const task=makeTask(data,tasks.filter(t=>spaces.has(t.space)));
        if(data.editing){
          const existing=tasks.find(t=>t.id===data.editing&&t.space===selected&&t.status==='draft');
          if(!existing)throw Error('Задача уже запущена.');
          task.id=existing.id;task.after=existing.after;
          tasks[tasks.indexOf(existing)]=task;
        }else tasks.push(task);
        await persist();state();return post({type:'created',id:task.id});
      }
      case 'remove':{
        const i=tasks.findIndex(t=>t.id===data.id&&t.space===selected);
        if(i<0||['running','queued'].includes(tasks[i].status)||tasks.some(t=>t.after.includes(data.id))) throw Error('Остановите задачу и удалите зависимые задачи.');
        inbox.delete(data.id);tasks.splice(i,1);await persist();return state();
      }
      case 'run':{
        const group=tasks.filter(t=>spaces.has(t.space)&&(data.id?t.id===data.id:t.status==='draft'));
        if(!group.length) throw Error('Сначала создайте задачу.');
        const detail=group.map(t=>t.provider+' · '+spaces.get(t.space).cwd+'\n'+t.prompt.slice(0,140)).join('\n\n');
        if(group.some(t=>t.provider!=='terminal')&&!await confirm('Запустить задачи через локальные инструменты? Всего '+group.length+'','Запустить',detail+'\n\nАгенты могут менять файлы и передать код, задания и результаты предшествующих задач своим провайдерам.')) return;
        verify(space);
        board.queue(group.map(t=>t.id));return;
      }
      case 'stop':return board.stop(tasks.filter(t=>!data.id||t.id===data.id).map(t=>t.id));
    }
  }
  function show(){
    if(!workspace.workspaceFolders?.length) return commands.executeCommand('workbench.action.files.openFolder');
    if(window.activeTextEditor) {
      const ed=window.activeTextEditor;
      previous=ed.document;
      selection=ed.selection.isEmpty?'':workspace.asRelativePath(previous.uri)+':'+(ed.selection.start.line+1)+'\n'+previous.getText(ed.selection).slice(0,8000);
    }
    if(panel) {panel.reveal();state();return refresh().catch(error);}
    const current=panel=window.createWebviewPanel('allforge.agents','Агенты',ViewColumn.Active,
      {enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[]});
    const listener=current.webview.onDidReceiveMessage(data=>{if(panel===current) void handle(data).catch(error);});
    current.onDidDispose(()=>{listener.dispose();if(current===panel){panel=undefined;consoles.dispose();}generation++;});
    current.webview.html=page();
  }
  async function ide(){
    if(!panel?.active) return;
    if(previous&&!previous.isClosed) return window.showTextDocument(previous);
    if(consoles.items.size)return commands.executeCommand('workbench.action.files.newUntitledFile');
    panel.dispose();
  }
  loadSpaces();
  const watcher=workspace.createFileSystemWatcher('**/*');
  const timer=setInterval(()=>{if(panel?.visible&&spaces.get(selected)?.base) schedule();},5500);
  context.subscriptions.push(consoles,terminals,commands.registerCommand('allforge.agents.inbox',async()=>{
    show();
    const id=inbox.values().next().value;
    if(id) {
      inbox.delete(id);
      const task=tasks.find(t=>t.id===id);
      if(task&&spaces.has(task.space))await select(task.space);
    }
  }),commands.registerCommand('allforge.agents',show),commands.registerCommand('allforge.ide',ide),
    workspace.onDidChangeWorkspaceFolders(()=>{loadSpaces();void select(selected).catch(error);}),
    workspace.onDidGrantWorkspaceTrust(()=>{state();schedule();}),watcher,
    watcher.onDidChange(schedule),watcher.onDidCreate(schedule),watcher.onDidDelete(schedule),
    {dispose(){
      disposed=true;generation++;clearInterval(timer);clearTimeout(refreshTimer);clearTimeout(logTimer);
      board.stop(tasks.map(t=>t.id));panel?.dispose();
    }});
}
module.exports={activate,page};
