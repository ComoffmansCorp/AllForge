const vscode=require('vscode');
const fs=require('node:fs/promises');
const {catalog,touch,sections,canonical,label,parent}=require('./catalog');

function activate(context){
  const {commands,workspace,window,Uri,TreeItem,TreeItemCollapsibleState,ThemeIcon}=vscode;
  const key='projects.v1';
  const events=new vscode.EventEmitter();
  let items=catalog(context.globalState.get(key,[]));
  function current(){
    const uri=workspace.workspaceFile || workspace.workspaceFolders?.[0]?.uri;
    return uri?.scheme==='file'?canonical(uri.fsPath):undefined;
  }
  async function save(next){
    items=catalog(next);
    events.fire(undefined);
    await context.globalState.update(key,items);
  }
  const remember=()=>current()?save(touch(items,current())):Promise.resolve();
  const tree=window.createTreeView('goforge.projects.list',{
    showCollapseAll:false,
    treeDataProvider:{
      onDidChangeTreeData:events.event,
      getChildren:node=>node?node.items||[]:sections(items),
      getTreeItem(node){
        if(node.group){
          const group=new TreeItem(node.group,TreeItemCollapsibleState.Expanded);
          group.id='section:'+node.group;
          group.contextValue='group';
          return group;
        }
        const item=new TreeItem(label(node),TreeItemCollapsibleState.None);
        item.id='project:'+node.path;
        const active=node.path===current();
        item.iconPath=new ThemeIcon(active?'folder-opened':'folder',active?new vscode.ThemeColor('textLink.foreground'):undefined);
        item.tooltip=node.path;
        item.contextValue=node.pinned?'pinned':'recent';
        if(active) item.description='Текущий';
        else if(items.some(p=>p!==node && label(p)===label(node))) item.description=parent(node);
        item.command={command:'goforge.projects.open',title:'Открыть проект',arguments:[node.path]};
        return item;
      }
    }
  });
  const register=(suffix,fn)=>context.subscriptions.push(commands.registerCommand('goforge.projects.'+suffix,fn));
  const resolve=node=>items.find(p=>p.path===(typeof node==='string'?node:node?.path));
  async function open(node,newWindow=false){
    const p=resolve(node);
    if(!p) return;
    if(p.path===current()&&!newWindow) return commands.executeCommand('workbench.view.explorer');
    try{
      const stat=await fs.stat(p.path);
      if(!stat.isDirectory() && !(stat.isFile() && p.path.endsWith('.code-workspace'))) throw Error();
    }catch{
      const action=await window.showWarningMessage('Не удалось открыть '+p.path,'Убрать из проектов');
      if(action) await save(items.filter(item=>item.path!==p.path));
      return;
    }
    // Let the workbench handle unsaved buffers, window reuse and folder trust.
    await save(touch(items,p.path));
    await commands.executeCommand('vscode.openFolder',Uri.file(p.path),{forceNewWindow:newWindow,forceReuseWindow:!newWindow});
  }
  register('open',node=>open(node));
  register('openNew',node=>open(node,true));
  register('pinCurrent',()=>current()&&save(touch(items,current(),true)));
  for(const [command,pinned] of [['pin',true],['unpin',false]]){
    register(command,node=>save(items.map(p=>p===resolve(node)?{...p,pinned}:p)));
  }
  register('forget',node=>save(items.filter(p=>p!==resolve(node))));
  register('rename',async node=>{
    const p=resolve(node);
    if(!p) return;
    const alias=await window.showInputBox({title:'Название проекта',value:label(p),prompt:'Очистите поле, чтобы вернуть имя папки. Файлы останутся на месте.'});
    if(alias!==undefined) await save(items.map(x=>x.path===p.path?{...x,alias}:x));
  });
  register('add',async()=>{
    const chosen=await window.showOpenDialog({canSelectFiles:false,canSelectFolders:true,canSelectMany:true,title:'Добавить проекты',openLabel:'Закрепить проекты'});
    if(!chosen?.length)return;
    await save(chosen.filter(u=>u.scheme==='file').reduce((list,u)=>touch(list,u.fsPath,true),items));
  });
  register('pick',async()=>{
    const options=items.filter(p=>p.path!==current()).map(p=>({
      label:label(p),description:parent(p),iconPath:new ThemeIcon(p.pinned?'pin':'folder'),path:p.path
    }));
    options.push({label:'Открыть папку…',iconPath:new ThemeIcon('folder-opened')});
    const picked=await window.showQuickPick(options,{title:'Сменить проект',placeHolder:'Название или путь проекта',matchOnDescription:true});
    if(!picked)return;
    if(picked.path) return open(picked.path);
    return commands.executeCommand('workbench.action.files.openFolder');
  });
  context.subscriptions.push(tree,events,workspace.onDidChangeWorkspaceFolders(remember));
  return remember().then(()=>({
    get folders() {
      return items.filter(p=>!p.path.endsWith('.code-workspace')).map(p=>({dir:p.path,name:label(p)}));
    }
  }));
}
module.exports={activate};
