const fs=require('node:fs/promises');
const {constants}=require('node:fs');
const path=require('node:path');
const MAX_BYTES=2*1024*1024;
const RADIUS=13;

async function excerpt(vscode,row) {
  if (!row.uri) return {message:row.id?'Run “'+row.label+'” in a new terminal.':row.label};
  const {workspace}=vscode;
  const root=workspace.getWorkspaceFolder(row.uri);
  if (!root || row.uri.scheme!=='file') return {message:'Open to inspect this file.'};
  const line=row.range?.start.line??row.line??0;
  let first=Math.max(0,line-RADIUS), lines=[];
  const doc=workspace.textDocuments.find(doc=>doc.uri.toString()===row.uri.toString());
  if (doc) {
    for(let i=first;i<Math.min(doc.lineCount,line+RADIUS+1);i++) lines.push(doc.lineAt(i).text);
  } else {
    const base=await fs.realpath(root.uri.fsPath);
    const target=await fs.realpath(row.uri.fsPath);
    const relative=path.relative(base,target);
    if (path.isAbsolute(relative)||relative.split(path.sep)[0]==='..') return {message:'File is outside this project.'};
    const file=await fs.open(target,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try {
      const stat=await file.stat();
      if (!stat.isFile() || stat.size>MAX_BYTES) return {message:'Preview available for text files up to 2 MB.'};
      const data=Buffer.alloc(stat.size);
      const {bytesRead}=await file.read(data,0,data.length,0);
      if (data.subarray(0,bytesRead).includes(0)) return {message:'Binary file'};
      lines=data.toString('utf8',0,bytesRead).split(/\r?\n/,line+RADIUS+1).slice(first);
    } finally { await file.close(); }
  }
  if (!lines.length) return {message:'Line outside the file.'};
  return {first:first+1,active:line-first,lines:lines.map(text=>text.slice(0,320).replaceAll('\t','    '))};
}

function attachPreview(vscode,picker) {
  let timer,revision=0;
  const listener=picker.onDidChangeActive(([row])=>{
    clearTimeout(timer);
    const id=++revision;
    if (!row) return;
    const query=picker.value;
    timer=setTimeout(async()=>{
      const data=await excerpt(vscode,row).catch(()=>({message:'Preview unavailable.'}));
      if (revision!==id || query!==picker.value) return;
      await vscode.commands.executeCommand('_goforge.search.preview',{...data,query,label:row.label,detail:row.detail||''});
    },55);
  });
  picker.onDidHide(()=>{revision++;clearTimeout(timer);listener.dispose();});
}
module.exports={excerpt,attachPreview};
