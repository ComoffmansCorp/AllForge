const {basename,dirname,isAbsolute,normalize}=require('node:path');
const canonical=path=>normalize(path).replace(/\/+$/,'')||'/';
const label=p=>p.alias||basename(p.path,'.code-workspace')||p.path;
const parent=p=>dirname(p.path);

// Pinning is independent of recency. A stored alias never renames anything on disk.
function catalog(rows){
  const paths=new Set();
  const result=[];
  let recent=0;
  for(const entry of Array.isArray(rows)?rows:[]){
    if(typeof entry?.path!=='string'||!isAbsolute(entry.path)) continue;
    const path=canonical(entry.path);
    if(paths.has(path)) continue;
    paths.add(path);
    const pinned=entry.pinned===true;
    if(!pinned && ++recent>24) continue;
    const alias=typeof entry.alias==='string'?entry.alias.trim().slice(0,70):'';
    result.push({path,pinned,alias});
  }
  return result;
}
function touch(items,rawPath,pin=false){
  const path=canonical(rawPath);
  const old=items.find(p=>p.path===path);
  return catalog([{...old,path,pinned:pin||old?.pinned===true},...items]);
}
function sections(items){
  return [
    {group:'Закреплённые',items:items.filter(p=>p.pinned).sort((a,b)=>label(a).localeCompare(label(b)))},
    {group:'Недавние',items:items.filter(p=>!p.pinned)}
  ].filter(group=>group.items.length);
}
module.exports={catalog,touch,sections,canonical,label,parent};
