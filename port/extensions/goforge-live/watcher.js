'use strict';
const path=require('node:path');
const {Activity,eligible,snapshot,glob,LIMIT} = require('./activity');

const {contains,goFolder,serviceFor}=require('./services');

function tracked(workspace,uri,extras) {
  if (uri.scheme!=='file') return;
  const folder=workspace.getWorkspaceFolder(uri)?.uri;
  const root=folder?.scheme==='file'?folder.fsPath:[...extras.keys()].find(dir=>contains(dir,uri.fsPath));
  if (root && eligible(path.relative(root,uri.fsPath))) return root;
}

// Use the editor's existing recursive watcher. Serialize requests per path,
// collapse rename/write bursts and bound parallel reads during branch changes.
class Watcher {
  constructor(vscode,onUpdate) {
    this.vscode=vscode;
    this.onUpdate=onUpdate;
    this.activity=new Activity();
    this.extra=new Map();
    this.modules=new Set();
    this.queue=new Map();
    this.busy=new Set();
    this.serial=0;
    this.closed=false;
    const {workspace}=vscode;
    this.roots=workspace.workspaceFolders.filter(f=>f.uri.scheme==='file').map(f=>f.uri.fsPath);
    this.cancel=new vscode.CancellationTokenSource();
    this.subscriptions=[this.watch('**/*'),
      workspace.onDidSaveTextDocument(doc=>this.saved(doc)),
      workspace.onDidOpenTextDocument(doc=>this.remember(doc))];
    for (const doc of workspace.textDocuments) this.remember(doc);
    this.ready=this.warm().catch(()=>{ /* Recent files still have a baseline. */ });
  }
  watch(pattern) {
    const watcher=this.vscode.workspace.createFileSystemWatcher(pattern);
    return this.vscode.Disposable.from(watcher,
      watcher.onDidChange(uri=>this.enqueue(uri,false)),
      watcher.onDidCreate(uri=>this.enqueue(uri,true)),
      watcher.onDidDelete(uri=>this.enqueue(uri,false)));
  }
  track(uri) {return tracked(this.vscode.workspace,uri,this.extra);}
  services() {
    return new Set([...this.roots,...this.extra.keys(),...this.modules,...this.activity.recent().map(e=>e.service)]);
  }
  // Only called for explicit folder-picker selections. Never import project
  // settings, open a workspace, run a command or persist this permission.
  async addFolder(uri) {
    if (uri.scheme!=='file' || !this.vscode.workspace.isTrusted || !await goFolder(uri.fsPath))
      return 'Select a local folder containing go.mod or go.work.';
    if (this.closed) return;
    const root=uri.fsPath;
    if (this.extra.size>=12) return 'This window is already watching 12 additional folders.';
    if ([...this.roots,...this.extra.keys()].some(dir=>contains(dir,root)||contains(root,dir)))
      return 'This folder overlaps a project already being watched.';
    const pattern=new this.vscode.RelativePattern(uri,'**/*');
    const watcher=this.watch(pattern);
    this.extra.set(root,watcher);
    for (const doc of this.vscode.workspace.textDocuments) this.remember(doc);
    this.onUpdate();
    this.ready=this.warm(root,watcher).catch(()=>{});
    await this.ready;
  }
  removeFolder(root) {
    const watcher=this.extra.get(root);
    if (!watcher) return;
    this.extra.delete(root);
    watcher.dispose();
    for (const file of this.queue.keys()) if (contains(root,file)) this.queue.delete(file);
    for (const file of this.activity.feed.keys()) if (contains(root,file)) this.activity.forget(file);
    for (const file of this.activity.cache.keys()) if (contains(root,file)) this.activity.baseline(file,undefined);
    for (const dir of this.modules) if (contains(root,dir)) this.modules.delete(dir);
    this.onUpdate();
  }
  remember(doc) {
    const file=doc.uri.fsPath;
    if (doc.isDirty || this.queue.has(file) || this.activity.cache.has(file) ||
        !this.track(doc.uri) || doc.lineCount>20000) return;
    if (doc.offsetAt(doc.lineAt(doc.lineCount-1).range.end)<=LIMIT)
      this.activity.baseline(file,doc.getText().replaceAll('\r\n','\n'));
  }
  async warm(folder,watcher) {
    // Limit startup reads. An uncached file still appears in the feed, but
    // without invented line counts or a fabricated "before" revision.
    const {workspace}=this.vscode;
    const active=()=>!this.closed && (!folder || this.extra.get(folder)===watcher);
    const include=folder?new this.vscode.RelativePattern(this.vscode.Uri.file(folder),glob):glob;
    const files=await workspace.findFiles(include,'**/{.git,.idea,.vscode,vendor,node_modules,target,dist,build,out,bin,coverage}/**',1600,this.cancel.token);
    if (!active()) return;
    for (const uri of files) {
      if (path.basename(uri.fsPath)==='go.mod' && this.track(uri)) this.modules.add(path.dirname(uri.fsPath));
    }
    files.sort((a,b)=>Number(b.fsPath.endsWith('.go'))-Number(a.fsPath.endsWith('.go')));
    let used=0;
    const read=async uri=>{
      const root=this.track(uri);
      const file=uri.fsPath;
      const available=()=>active() && !this.queue.has(file) && !this.activity.feed.has(file) && !this.activity.cache.has(file);
      if (!root || !available()) return;
      const text=await snapshot(root,file);
      if (available() && typeof text==='string') {
        used+=text.length*2;
        this.activity.baseline(file,text);
      }
    };
    for(let i=0;i<files.length && active() && used<10*1024*1024;i+=4){
      await Promise.all(files.slice(i,i+4).map(read));
      if (i%64===0) await new Promise(resolve=>setTimeout(resolve,10));
    }
  }
  saved(doc) {
    if (!this.track(doc.uri)) return;
    const file=doc.uri.fsPath;
    // Invalidate a concurrent read. An echo arriving after the save compares
    // equal to this baseline. A subsequent, different write is still observed.
    const wasPending=this.queue.has(file);
    const changed=this.activity.feed.has(file);
    const small=doc.lineCount<=20000 && doc.offsetAt(doc.lineAt(doc.lineCount-1).range.end)<=LIMIT;
    this.activity.save(file,small?doc.getText().replaceAll('\r\n','\n'):undefined);
    if (wasPending) this.enqueue(doc.uri,false);
    if (changed) this.onUpdate();
  }
  enqueue(uri,created) {
    const root=this.track(uri);
    if (this.closed || !root) return;
    const file=uri.fsPath;
    const old=this.queue.get(file);
    if (this.queue.size>=512 && !old) this.queue.delete(this.queue.keys().next().value);
    const now=Date.now();
    this.queue.set(file,{file,root,created:created||old?.created,seq:++this.serial,
      due:Math.min(now+175,old?.deadline??Infinity),deadline:old?.deadline??now+850});
    this.schedule();
  }
  schedule() {
    if (this.closed || this.timer || this.busy.size>=3) return;
    let next=Infinity;
    for (const job of this.queue.values()) if (!this.busy.has(job.file)) next=Math.min(next,job.due);
    if (next===Infinity) return;
    this.timer=setTimeout(()=>{
      this.timer=undefined;
      for (const job of this.queue.values()) {
        if (this.busy.size>=3) break;
        if (job.due>Date.now() || this.busy.has(job.file)) continue;
        this.busy.add(job.file);
        this.process(job).catch(()=>{}).finally(()=>{
          this.busy.delete(job.file);
          if (this.queue.get(job.file)===job) this.queue.delete(job.file);
          this.schedule();
        });
      }
      this.schedule();
    },Math.max(1,next-Date.now()));
  }
  async process(job) {
    const {file,root,created,seq}=job;
    const valid=()=>!this.closed && this.queue.get(file)===job;
    const text=await snapshot(root,file);
    if (!valid()) return;
    if (text===undefined) {
      this.activity.baseline(file,undefined);
      if (this.activity.forget(file)) this.onUpdate();
      return;
    }
    const service=await serviceFor(root,file);
    if (!valid() || !service) return;
    if (path.basename(file)==='go.mod') {
      const dir=path.dirname(file);
      if (text===null) this.modules.delete(dir);
      else this.modules.add(dir);
      // A new or removed module can move existing rows between groups.
      for (const row of this.activity.feed.values()) {
        if (row.service===dir || (contains(row.service,dir) && contains(dir,row.file))) row.service=service;
      }
    }
    const compare=(a,b)=>this.vscode.commands.executeCommand('_goforge.live.compare',a,b).then(v=>v,()=>null);
    const entry=await this.activity.change(file,text,created,Date.now(),compare,valid,service);
    if (entry && valid()) this.onUpdate(entry.reverted?undefined:entry,seq);
  }
  dispose() {
    this.closed=true;
    clearTimeout(this.timer);
    this.queue.clear();
    for (const watcher of this.extra.values()) watcher.dispose();
    this.extra.clear();
    this.cancel.cancel();
    this.cancel.dispose();
    for (const sub of this.subscriptions) sub.dispose();
    this.activity=new Activity();
  }
}
module.exports={Watcher,tracked};
