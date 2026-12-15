'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {contains,groups,serviceLabels,goFolder}=require('./services');

const {picker}=require('./picker');
const RECENT='sessionFolders.v1';
function serviceAt(roots,file) {
  let best='';
  if (file) for (const dir of roots) {
    if (dir.length>best.length && contains(dir,file)) best=dir;
  }
  return best;
}
function terminalFolder(terminal) {
  const cwd=terminal.creationOptions?.cwd;
  const dir=typeof cwd==='string'?cwd:cwd?.scheme==='file'?cwd.fsPath:undefined;
  return dir && path.isAbsolute(dir)?dir:undefined;
}
function remember(history,key) {
  return [key,...history.filter(k=>k!==key)].slice(0,32);
}
function recentFolders(rows) {
  const dirs=new Set();
  return (Array.isArray(rows)?rows:[]).filter(row=>{
    if (typeof row?.dir!=='string' || !path.isAbsolute(row.dir) || dirs.has(row.dir) ||
        typeof row.name!=='string' || !row.name.trim() || row.name.length>70 || /[\r\n\0]/.test(row.name)) return false;
    dirs.add(row.dir);
    return true;
  }).slice(0,16).map(({dir,name})=>({dir,name}));
}

// A service keeps its editor position. A terminal is identified by its actual
// VS Code Terminal object, even when two shells have the same title and cwd.
class Sessions {
  constructor(vscode,context,stream,scope,setScope) {
    this.vscode=vscode;
    this.store=context.workspaceState;
    this.stream=stream;
    this.scope=scope;
    this.setScope=setScope;
    this.places=new Map();
    this.view=picker(vscode,context,this);
    this.history=[];
    this.busy=false;
    const {window,commands}=vscode;
    const command=(name,action)=>commands.registerCommand('goforge.live.'+name,async(...args)=>{
      if (!this.stream() || this.busy) return;
      this.busy=true;
      try {await action(...args);}
      catch (error) {void window.showWarningMessage('Sessions · '+error.message);}
      finally {this.busy=false;}
    });
    context.subscriptions.push(
      command('sessions',dir=>typeof dir==='string' && stream().services().has(dir)?this.select(dir):this.pick()),
      command('previous',()=>this.history[1]?this.select(this.history[1]):this.pick()),
      command('newSession',()=>this.create()),
      command('forgetSessions',()=>this.store.update(RECENT,undefined)),
      window.onDidCloseTerminal(t=>this.sync(this.history.filter(key=>key!==t)))
    );
  }
  reset() {
    this.view.reset();
    this.places.clear();
    this.sync([]);
  }
  sync(next) {
    this.history=next;
    void this.vscode.commands.executeCommand('setContext','goforge.live.canSwap',next.length>1);
  }
  prune() {
    const roots=this.stream()?.services();
    if (!roots) return;
    for (const dir of this.places.keys()) if (!roots.has(dir)) this.places.delete(dir);
    this.sync(this.history.filter(key=>typeof key!=='string'||roots.has(key)));
  }
  capture(roots) {
    const editor=this.vscode.window.activeTextEditor;
    const file=editor?.document.uri;
    if (file?.scheme!=='file') return;
    const dir=serviceAt(roots,file.fsPath);
    if (!dir) return;
    this.places.set(dir,{file:file.fsPath,selection:editor.selection});
    return dir;
  }
  async select(key) {
    const {window,workspace,Uri}=this.vscode;
    const stream=this.stream();
    if (!stream || !workspace.isTrusted) return;
    const roots=stream.services();
    const editorService=this.capture(roots);
    const previous=this.history[0] || editorService || this.scope();
    const history=previous?remember(this.history,previous):this.history;
    if (typeof key==='string') {
      if (!roots.has(key)) return;
      const place=this.places.get(key);
      const latest=stream.activity.recent().find(e=>e.service===key && e.after!==null);
      const files=[place?.file,latest?.file,path.join(key,'go.mod'),path.join(key,'go.work')];
      let target;
      for (const file of files) {
        if (!file || serviceAt(roots,file)!==key) continue;
        if (await fs.lstat(file).then(stat=>stat.isFile(),()=>false)) {target=file;break;}
      }
      if (this.stream()!==stream || !stream.services().has(key)) return;
      if (target) {
        const selection=target===place?.file?place.selection:target===latest?.file && latest.changes.length?
          new this.vscode.Range(latest.changes[0].start,0,latest.changes[0].start,0):undefined;
        await window.showTextDocument(Uri.file(target),{preview:false,preserveFocus:false,selection});
      } else {
        await this.vscode.commands.executeCommand('workbench.view.extension.goforge-live');
      }
      if (this.stream()!==stream) return;
      this.setScope(key);
    } else {
      if (!window.terminals.includes(key)) return;
      const folder=terminalFolder(key);
      const dir=serviceAt(roots,folder);
      this.setScope(dir);
      key.show(false);
    }
    this.sync(remember(history,key));
  }
  async launch(dir,name) {
    const {window,workspace,Uri}=this.vscode;
    const stream=this.stream();
    if (!stream || !workspace.isTrusted) return;
    if (!await fs.stat(dir).then(s=>s.isDirectory(),()=>false)) throw Error('This folder is no longer available.');
    const existing=window.terminals.find(t=>terminalFolder(t)===dir && (t.creationOptions?.name||t.name)===name);
    if (existing) return this.select(existing);
    // This path is reachable only from the user's folder or recent-session
    // selection. Never execute commands discovered in project files.
    if (!serviceAt(stream.services(),dir) && await goFolder(dir)) {
      const error=await stream.addFolder(Uri.file(dir));
      if (error) throw Error(error);
    }
    if (stream!==this.stream() || !workspace.isTrusted) return;
    const terminal=window.createTerminal({name,cwd:dir});
    await this.select(terminal);
    await this.store.update(RECENT,recentFolders([{dir,name},...recentFolders(this.store.get(RECENT))]));
  }
  async create(dir,suggested) {
    const {window}=this.vscode;
    if (!dir) {
      const selected=await window.showOpenDialog({canSelectFiles:false,canSelectFolders:true,canSelectMany:false,
        title:'New Session from Folder',openLabel:'Select Folder'});
      if (selected?.[0]?.scheme!=='file') return;
      dir=selected[0].fsPath;
    }
    const name=await window.showInputBox({title:'New Terminal Session',prompt:dir,value:suggested||path.basename(dir),
      validateInput:value=>value.trim() && value.length<=70 && !/[\r\n\0]/.test(value)?undefined:'Enter a name of up to 70 characters.'});
    if (name?.trim()) await this.launch(dir,name.trim());
  }
  async pick() {
    const {ThemeIcon,window,extensions}=this.vscode;
    const stream=this.stream();
    this.prune();
    const roots=stream.services();
    const names=serviceLabels(roots);
    const grouped=groups(stream.activity.recent());
    const terminals=window.terminals.filter(t=>!t.creationOptions?.hideFromUser);
    const sessions=new Map();
    const icon=id=>new ThemeIcon(id);
    for (const terminal of terminals) {
      const dir=terminalFolder(terminal);
      sessions.set(terminal,{key:terminal,label:terminal.creationOptions?.name||terminal.name,
        iconPath:icon('terminal'),description:dir?path.basename(dir):''});
    }
    for (const [dir,name] of names) {
      const changes=grouped.get(dir)||[];
      const file=this.places.get(dir)?.file||changes[0]?.file;
      sessions.set(dir,{key:dir,label:name,iconPath:icon(changes.length?'pulse':'server'),
        description:[changes.length?changes.length+' changed':'',file?path.basename(file):''].filter(Boolean).join(' · ')});
    }
    const active=this.history.filter(key=>sessions.has(key));
    // Default Enter goes back to the previous session when there is one.
    if (active.length>1) [active[0],active[1]]=[active[1],active[0]];
    const ordered=active.map(key=>sessions.get(key));
    const current=roots.has(this.scope())?this.scope():this.capture(roots);
    const actions=[{label:'New Session from Folder…',iconPath:icon('new-folder'),create:true}];
    if (current) actions.unshift({label:'New Terminal in '+names.get(current)+'…',iconPath:icon('terminal-new'),create:true,dir:current});
    const recent=recentFolders(this.store.get(RECENT)).filter(r=>!terminals.some(t=>terminalFolder(t)===r.dir && (t.creationOptions?.name||t.name)===r.name));
    const projects=extensions.getExtension('goforge.projects')?.exports?.folders||[];
    const chosen=await this.view.show({
      sessions:[...ordered,...[...sessions.values()].filter(r=>!active.includes(r.key))],
      recent:recent.map(r=>({label:r.name,description:r.dir,iconPath:icon('history'),recent:r})),
      projects:projects.filter(p=>!roots.has(p.dir) && !recent.some(r=>r.dir===p.dir))
        .map(p=>({label:p.name,description:p.dir,dir:p.dir,create:true,iconPath:icon('folder')})),actions
    },stream,this.history[0]||current);
    if (!chosen || this.stream()!==stream) return;
    if (chosen.create) return this.create(chosen.dir,chosen.name);
    if (chosen.recent) return this.launch(chosen.recent.dir,chosen.recent.name);
    await this.select(chosen.key);
  }
}
module.exports={Sessions,remember,recentFolders,serviceAt,terminalFolder};
