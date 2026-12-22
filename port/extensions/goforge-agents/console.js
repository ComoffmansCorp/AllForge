const {randomUUID}=require('node:crypto');
const path=require('node:path');
const fs=require('node:fs/promises');

// A shell belongs to one trusted folder and one webview. Its input and scrollback
// never enter workspace storage, agent prompts or the clipboard bridge.
class Consoles {
  constructor(post){ this.post=post;this.items=new Map(); }
  open(space) {
    if(this.items.size>=12) throw Error('Закройте один из 12 открытых терминалов.');
    const id=randomUUID(), decoder=new TextDecoder();
    const shell=process.env.SHELL;
    const exe=shell&&path.isAbsolute(shell)?shell:'/bin/zsh';
    const send=(type,extra={})=>this.post({type,id,space:space.id,...extra});
    let chunk='',timer;
    const flush=()=>{
      clearTimeout(timer);timer=undefined;
      if(chunk && this.items.has(id))send('output',{text:chunk});
      chunk='';
    };
    const env={...process.env,TERM:'xterm-256color',COLORTERM:'truecolor',TERM_PROGRAM:'AllForge',PWD:space.cwd};
    for(const key of Object.keys(env))if(/^(VSCODE_(IPC|HANDLES|NLS|EXTHOST|ESM)|NODE_CHANNEL_FD|BUN_INSPECT)/.test(key))delete env[key];
    const proc=Bun.spawn([exe,'-i'],{cwd:space.cwd,env,terminal:{
      cols:80,rows:24,
      data(_term,bytes){
        chunk+=decoder.decode(bytes,{stream:true});
        if(chunk.length>=65536)flush();
        else timer??=setTimeout(flush,12);
      }
    }});
    this.items.set(id,{space:space.id,proc});
    send('opened',{name:path.basename(exe)});
    proc.exited.then(code=>{
      chunk+=decoder.decode();flush();
      if(this.items.delete(id))send('exited',{code});
      proc.terminal.close();
    });
    return id;
  }
  handle(space,{id,type,text,cols,rows}) {
    const item=this.items.get(id);
    if(!item||item.space!==space.id)return;
    const pty=item.proc.terminal;
    if(type==='input'&&typeof text==='string'&&text.length<=1048576)pty.write(text);
    if(type==='resize'&&Number.isInteger(cols)&&Number.isInteger(rows)&&cols>=2&&rows>=1&&cols<=1000&&rows<=500)pty.resize(cols,rows);
    if(type==='closeShell')this.close(id);
  }
  close(id){
    const item=this.items.get(id);
    if(!item)return;
    this.items.delete(id);
    item.proc.terminal.close();
    if(item.proc.exitCode===null)item.proc.kill('SIGHUP');
  }
  dispose(){for(const id of this.items.keys())this.close(id);}
}

// Walk a single level on demand. Refuse links, absolute paths and ../ even if
// a stale tree node was replaced between listing and opening the file.
async function localEntry(root,relative){
  if(typeof relative!=='string'||path.isAbsolute(relative)||relative.split('/').includes('..')||relative.split('/').includes('.git'))throw Error('Недопустимый путь.');
  const canonical=await fs.realpath(root),file=path.join(canonical,relative);
  if(await fs.realpath(file)!==file)throw Error('Ссылки за пределами проекта недоступны.');
  return file;
}
async function list(root,relative=''){
  const items=await fs.readdir(await localEntry(root,relative),{withFileTypes:true});
  return items.filter(e=>(e.isDirectory()||e.isFile())&&!['.git','.DS_Store'].includes(e.name))
    .map(e=>({name:e.name,dir:e.isDirectory()}))
    .sort((a,b)=>Number(b.dir)-Number(a.dir)||a.name.localeCompare(b.name)).slice(0,1000);
}
async function preview(root,relative){
  const file=await localEntry(root,relative);
  const stat=await fs.lstat(file);
  if(!stat.isFile()||stat.size>512*1024)throw Error('Просмотр доступен для текстовых файлов до 512 КБ.');
  const text=await fs.readFile(file,'utf8');
  if(text.includes('\0'))throw Error('Двоичный файл.');
  return {file,rows:text.replace(/\n$/,'').split('\n').slice(0,6000).map((text,i)=>({before:i+1,after:i+1,text}))};
}
module.exports={Consoles,list,preview};
