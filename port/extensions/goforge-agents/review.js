const path=require('node:path');
const fs=require('node:fs/promises');
const {promisify}=require('node:util');
const exec=promisify(require('node:child_process').execFile);

async function git(cwd,...args) {
  const {stdout}=await exec('/usr/bin/git',['--literal-pathspecs','-c','core.fsmonitor=false','-c','core.hooksPath=/dev/null',...args],{
    cwd,encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0'}
  });
  return stdout;
}
async function changes(root,base='HEAD'){
  const [tracked,untracked,branch]=await Promise.all([
    git(root,'diff','--name-status','--no-renames','--no-ext-diff','-z',base,'--','.'),
    git(root,'ls-files','--others','--exclude-standard','-z','--','.'),
    git(root,'branch','--show-current')
  ]);
  const items=tracked.split('\0'), files=[];
  for(let i=0;i<items.length-1;i+=2) files.push({status:items[i],path:items[i+1]});
  for(const name of untracked.split('\0').filter(Boolean)) files.push({status:'?',path:name});
  return {branch:branch.trim()||'detached HEAD',files:files.sort((a,b)=>a.path.localeCompare(b.path))};
}
function lines(diff) {
  let old=0,current=0,inside=false;
  const rows=[];
  for(const line of diff.split('\n')) {
    if(line.startsWith('@@ ')) {
      const match=/^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
      if(!match) continue;
      old=Number(match[1]); current=Number(match[2]); inside=true;
    } else if(inside && [' ','+','-'].includes(line[0])) {
      rows.push({before:line[0]==='+'?null:old++,after:line[0]==='-'?null:current++,text:line.slice(1)});
    }
  }
  return rows;
}
async function review(root,file,base='HEAD') {
  if(!file || !file.path || path.isAbsolute(file.path)||file.path.split('/').includes('..')) throw Error('Недопустимый путь');
  const abs=path.join(root,file.path);
  if(file.status!=='D'){
    const [real,canonical,stat]=await Promise.all([fs.realpath(abs),fs.realpath(root),fs.lstat(abs)]);
    if(real!==path.join(canonical,file.path)||!stat.isFile()||stat.size>512*1024) throw Error('Для просмотра доступны текстовые файлы до 512 КБ.');
    if(file.status==='?'){
      const source=await fs.readFile(abs,'utf8');
      if(source.includes('\0')) throw Error('Двоичный файл');
      return source.replace(/\n$/,'').split('\n').map((text,i)=>({before:null,after:i+1,text}));
    }
  }
  return lines(await git(root,'diff','--no-ext-diff','--no-textconv','--no-renames','--no-color','-U1000000',base,'--',file.path));
}
async function isolate(root,dest,id) {
  if((await git(root,'rev-parse','--show-prefix')).trim()) throw Error('Для создания рабочего дерева откройте корень репозитория Git.');
  const base=(await git(root,'rev-parse','--verify','HEAD')).trim();
  const cwd=path.join(dest,id);
  await fs.mkdir(dest,{recursive:true});
  await git(root,'worktree','add','-b','allforge/'+id,cwd,base);
  return {cwd,base};
}
module.exports={git,changes,lines,review,isolate};
