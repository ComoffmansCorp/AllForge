'use strict';
const api=acquireVsCodeApi();
const $=id=>document.getElementById(id);
let expanded,editing;
let data={tasks:[],spaces:[],notes:[]}, review={files:[],rows:[]}, mode='unified', tab='tasks', editor, logs={}, deps=[], chain;
const post=(type,extra={})=>api.postMessage({type,space:data.selected,...extra});
function el(tag,cls='',text=''){
  const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
}
function btn(label,fn,cls=''){
  const node=el('button',cls,label);node.onclick=fn;return node;
}
function empty(title,body){
  const node=el('div','empty');
  node.append(el('b','',title),body);
  return node;
}
const shells=new Map(), directories=new Map(), openDirs=new Set();
let currentShell, treeMode=false, previewFile, pendingFile, composing=false;
const agents={terminal:'Терминал',codex:'Codex',claude:'Claude',opencode:'OpenCode',gemini:'Gemini'};
const labels={draft:'Черновик',queued:'В очереди',running:'В работе',done:'Готово',stopped:'Остановлено',interrupted:'Прервано',failed:'Ошибка'};
function show(next){
  tab=next;
  document.body.dataset.tab=tab;
  for(const id of ['tasks','diff','comments'])$(id).classList.toggle('active',id===tab);
  $('queue').hidden=tab!=='tasks'||!$('welcome').hidden;
  $('dock').hidden=tab==='comments'||!$('welcome').hidden;
  $('notes').hidden=tab!=='comments'||!$('welcome').hidden;
  $('comments').hidden=!data.notes.length&&tab!=='comments';
  $('review').hidden=tab==='shell';
  $('console').hidden=tab==='diff';
  $('modes').hidden=!!previewFile;
  $('maximize').textContent=tab==='diff'?'↙':'⛶';
  $('wide').textContent=tab==='shell'?'↙':'⛶';
  requestAnimationFrame(fit);
}
function compose(){
  composing=true;show('tasks');renderTasks();$('prompt').focus();
}
function useNotes(list) {
  if(editing)$('cancel').click();
  $('prompt').value='Исправь замечания. Сверь каждую строку с текущим файлом и проверь результат.\n\n'+
    list.map(n=>locationOf(n)+'\n'+n.code+'\n'+n.text).join('\n\n');
  compose();
}
const locationOf=n=>n.file+' · '+(n.after? 'стало '+n.after:'было '+n.before);
function note(n){
  const box=el('div','note');
  box.append(el('b','',locationOf(n)),el('div','',n.text),
    btn('Создать задачу',()=>useNotes([n])),btn('Закрыть',()=>post('resolve',{id:n.id})));
  return box;
}
function comment(index){
  const row=review.rows[index];
  const box=el('div','note'),input=el('textarea');
  input.placeholder='Что нужно исправить?';input.maxLength=3000;
  input.value=editor.text;input.oninput=()=>editor.text=input.value;
  const close=()=>{editor=null;box.remove();};
  const save=()=>{
    if(!input.value.trim()) return;
    post('note',{file:review.file,index,text:input.value,line:row.text});close();
  };
  input.onkeydown=e=>{
    if(e.key==='Escape')close();
    if(e.key==='Enter'&&(e.metaKey||e.ctrlKey))save();
  };
  box.append(el('b','','Замечание  ·  '+locationOf({...row,file:review.file})),input,btn('Сохранить   ⌘↵',save,'primary'),btn('Отмена',close));
  return box;
}
function syntax(text){
  const code=el('span');
  if(text.length>2000){code.textContent=text;return code;}
  const token=/(\/\/.*|#.*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:async|await|package|from|import|var|interface|type|struct|class|const|let|def|func|fn|pub|return|for|in|if|else|not|None|nil|true|false|export|function|new|match|use|self)\b|\b[A-Za-z_]\w*(?=\s*\())/g;
  const parts=text.split(token);
  for(let i=0;i<parts.length;i++){
    const s=parts[i];if(!s)continue;
    code.append(i%2?el('span',/^[/#]/.test(s)?'comment':/^["']/.test(s)?'str':parts[i+1]?.trimStart().startsWith('(')?'fn':'kw',s):s);
  }
  return code;
}
function line(row,i,side){
  if(!row)return el('div');
  const node=el('div','line '+(!row.before?'added':!row.after?'removed':''));
  if(side!=='after')node.append(el('em','',row.before||''));
  if(side!=='before')node.append(el('em','',row.after||''));
  node.append(el('i'),syntax(row.text));
  node.onclick=()=>{
    if(previewFile||window.getSelection()?.toString())return;
    if(editor?.index!==i && editor?.text.trim())return $('source').querySelector('textarea')?.focus();
    editor={index:i,text:editor?.text||'',line:row.text};
    renderSource();
    const input=$('source').querySelector('textarea');
    input?.focus({preventScroll:true});input?.scrollIntoView({block:'nearest'});
  };
  return node;
}
function renderSource(){
  const target=$('source'), rows=previewFile?.rows||review.rows, fragment=document.createDocumentFragment(),top=target.scrollTop;
  target.className=mode==='code'?'code':'';
  for(const id of ['unified','code','split'])$(id).classList.toggle('active',mode===id);
  $('path').textContent=previewFile?.file||review.file||'Изменения';
  $('path').title=$('path').textContent;
  $('editFile').hidden=!previewFile&&(!review.file||review.files.find(f=>f.path===review.file)?.status==='D');
  $('stats').hidden=!!previewFile;
  if(previewFile){
    target.className='code';$('send').hidden=true;$('info').textContent='Предпросмотр файла';
    for(const [i,row] of rows.entries())fragment.append(line(row,i,'after'));
    target.replaceChildren(fragment);return;
  }
  $('stats').replaceChildren(el('span','plus','+'+rows.filter(r=>!r.before).length), '   ',el('span','minus','−'+rows.filter(r=>!r.after).length));
  $('info').textContent=review.message||'Нажмите на строку, чтобы оставить замечание';
  $('send').hidden=!data.notes.length;
  if(!rows.length)fragment.append(empty(review.file?'Предпросмотр недоступен':'Нет изменений',review.message||'Здесь появятся изменения в рабочей папке.'));
  const extra=i=>{
    const row=rows[i];
    for(const n of data.notes.filter(n=>n.file===review.file&&n.before===row.before&&n.after===row.after&&n.code===row.text.slice(0,300))) fragment.append(note(n));
    if(editor?.index===i&&editor.line===row.text)fragment.append(comment(i));
  };
  for(let i=0;i<rows.length;i++){
    if(mode==='code'&&!rows[i].after)continue;
    if(mode!=='split') {
      fragment.append(line(rows[i],i,mode==='code'?'after':null));extra(i);continue;
    }
    const left=[],right=[];
    if(rows[i].before&&rows[i].after){left.push(i);right.push(i);}
    else {
      while(i<rows.length&&!rows[i].after)left.push(i++);
      while(i<rows.length&&!rows[i].before)right.push(i++);
      i--;
    }
    for(let n=0;n<Math.max(left.length,right.length);n++){
      const pair=el('div','pair');
      pair.append(line(rows[left[n]],left[n],'before'),line(rows[right[n]],right[n],'after'));
      fragment.append(pair);
      if(left[n]!=null)extra(left[n]);
      if(right[n]!=null&&right[n]!==left[n])extra(right[n]);
    }
  }
  target.replaceChildren(fragment);target.scrollTop=top;
}
function files(){
  const root=$('files'),filter=$('filter').value.toLowerCase(),dirs=new Map([['',root]]);
  root.replaceChildren();
  $('count').textContent=review.files.length||'';
  $('filter').hidden=!treeMode&&review.files.length<9&&!filter;
  $('allFiles').classList.toggle('active',treeMode);
  $('modified').classList.toggle('active',!treeMode);
  if(treeMode)return renderTree(root,'',filter);
  for(const f of review.files){
    if(!f.path.toLowerCase().includes(filter))continue;
    const names=f.path.split('/'), name=names.pop();
    let dir='';
    for(const part of names){
      const parent=dirs.get(dir);dir+='/'+part;
      if(!dirs.has(dir)){
        const folder=el('details');folder.open=true;folder.append(el('summary','',part));
        dirs.set(dir,folder);parent.append(folder);
      }
    }
    const item=btn('',()=>openFile(f.path,true),review.file===f.path?'active':'');
    item.title=f.path;
    item.append(el('span','cut',name),el('small',f.status==='D'?'minus':f.status==='M'?'queued':'plus',f.status==='?'?'A':f.status));
    dirs.get(dir).append(item);
  }
  if(!root.childElementCount)root.append(el('small','',filter?'Ничего не найдено':'Нет изменений'));
}
function updateLogs(){
  for(const t of data.tasks){
    const pre=$('log-'+t.id);
    if(!pre)continue;
    const bottom=pre.scrollHeight-pre.clientHeight-pre.scrollTop<24;
    pre.textContent=logs[t.id]||t.excerpt||({draft:'Ожидает запуска',queued:'Ожидает другие задачи или свободную папку',running:'Запуск…',interrupted:'Работа прервана. Перед повтором проверьте изменения.'})[t.status]||'Нет вывода';
    if(bottom)pre.scrollTop=pre.scrollHeight;
  }
}
function taskButton(t,cls){
  const button=btn('',()=>{
    expanded=t.id;composing=false;show('tasks');renderTasks();
    if(data.inbox.includes(t.id))post('seen',{id:t.id});
  },cls+(t.id===expanded&&!composing?' active':''));
  button.title=agents[t.provider]+' · '+labels[t.status]+'\n'+t.prompt;
  button.append(el('i','dot '+t.status),el('span','cut',t.prompt.split('\n')[0]));
  return button;
}
function renderTasks(){
  const all=data.tasks, local=all.filter(t=>t.space===data.selected);
  const number=id=>'T'+(1+all.findIndex(t=>t.id===id));
  const active=local.find(t=>t.id===expanded)||local.find(t=>t.status==='running')||local[0];
  expanded=active?.id;
  $('summary').textContent=all.length?'В работе '+all.filter(t=>t.status==='running').length+' / '+all.length:'';
  $('start').hidden=!all.some(t=>t.status==='draft');
  $('stop').hidden=!all.some(t=>['running','queued'].includes(t.status));
  $('spaces').replaceChildren(...data.spaces.map(s=>{
    const group=el('div','group'), chosen=s.id===data.selected;
    const item=btn('',()=>{if(!chosen)post('select',{id:s.id});else show('tasks');},'project'+(chosen?' active':''));
    item.title=s.cwd;
    const tasks=all.filter(t=>t.space===s.id);
    item.append(el('span','mark',s.isolated?'⑂':'▱'),el('span','cut',s.label),el('small','',tasks.length||''));
    group.append(item);
    if(chosen){
      if(review.branch)group.append(el('small','ref cut','⑂  '+review.branch));
      for(const task of tasks)group.append(taskButton(task,'entry'));
    }
    return group;
  }));
  $('tabs').replaceChildren(...local.map(t=>taskButton(t,'tab')));
  if(composing||!active)$('tabs').append(el('span','tab active','Новая задача'));
  $('tabs').querySelector('.active')?.scrollIntoView({block:'nearest',inline:'nearest'});
  $('after').hidden=!all.length||!!editing;
  $('chain').hidden=!!editing;
  $('cancel').hidden=!active&&!editing;
  $('add').textContent=editing?'Сохранить':'Создать';
  $('compose').hidden=!!active&&!composing;
  $('deps').replaceChildren();
  if(all.length)$('deps').append('После');
  for(const t of all){
    const checkbox=el('input');checkbox.type='checkbox';checkbox.checked=deps.includes(t.id);
    checkbox.onchange=()=>{deps=checkbox.checked?[...deps,t.id]:deps.filter(d=>d!==t.id);};
    const label=el('label');label.title=t.prompt;label.append(checkbox,number(t.id));$('deps').append(label);
  }
  const cards=$('cards');cards.replaceChildren();
  if(!active||composing){
    cards.append(empty(editing?'Изменить задачу':'Новая задача','Опишите цель или откройте терминал, чтобы запустить свой CLI.'));
    return;
  }
  const t=active,card=el('article'),bar=el('footer'),log=el('pre');
  const busy=['queued','running'].includes(t.status);
  const meta=el('header');
  meta.append(el('i','dot '+t.status),el('b','',agents[t.provider]+(t.model?' · '+t.model:'')),el('small',t.status,labels[t.status]));
  if(t.after.length)meta.append(el('small','cut','После '+t.after.map(number).join(', ')));
  const prompt=el('div','instructions',t.prompt);
  log.id='log-'+t.id;card.append(meta,prompt,log);cards.append(card);
  bar.append(el('small','cut',number(t.id)+(t.attempt?' · Запуск '+t.attempt:'')));
  if(data.inbox.includes(t.id))bar.append(btn('Прочитано',()=>post('seen',{id:t.id})));
  if(t.provider==='terminal'&&t.status==='running'){
    bar.append(btn('Скопировать задание',()=>post('copy',{id:t.id})),btn('Завершить',()=>post('finish',{id:t.id}),'primary'));
  }
  if(!busy&&data.selected===t.space) {
    if(t.status==='draft')bar.append(btn('Изменить',()=>{
      editing=t.id;$('prompt').value=t.prompt;$('provider').value=t.provider;
      $('provider').onchange();$('model').value=t.model;deps=[...t.after];
      $('deps').hidden=true;renderTasks();compose();
    }));
    bar.append(btn('Удалить',()=>post('remove',{id:t.id})));
  }
  if(t.status==='done')bar.append(btn('Продолжить',()=>{deps=[t.id];$('deps').hidden=false;renderTasks();compose();}));
  else bar.append(btn(busy?(t.provider==='terminal'&&t.status==='running'?'Отвязать':'Стоп'):t.status==='draft'?'▷ Запустить':'Повторить',()=>post(busy?'stop':'run',{id:t.id}),'primary'));
  card.append(bar);updateLogs();
}
function render(){
  const blocked=!data.trusted||!data.spaces.length;
  $('welcome').hidden=!blocked;
  $('welcome').replaceChildren(el('b','',data.spaces.length?'Требуется доверие к проекту':'Откройте локальную папку'),btn(data.spaces.length?'Настроить доверие':'Открыть папку',()=>post(data.spaces.length?'trust':'open'),'primary'));
  for(const id of ['tree','terminal','pair','refresh','new','plusTab'])$(id).disabled=blocked;
  $('shells').replaceChildren(...data.terminals.filter(t=>t.space===data.selected).map(t=>btn('›_  '+t.name,()=>post('focus',{index:t.index}),'cut')));
  $('selection').hidden=!data.hasSelection;
  $('inbox').hidden=!data.inbox.length;$('inbox').textContent='Входящие '+data.inbox.length;
  $('comments').hidden=!data.notes.length&&tab!=='comments';
  $('comments').textContent='Замечания'+(data.notes.length?'  '+data.notes.length:'');
  $('notes').replaceChildren(...(data.notes.length?[btn('Собрать замечания в задачу',()=>useNotes(data.notes),'primary'),...data.notes.map(note)]:[empty('Нет замечаний','Выберите изменённый файл и нажмите на строку, чтобы оставить замечание.')]));
  renderTasks();if(!editor)renderSource();files();renderShells();show(tab);
}
function add(){
  if(!chain?.length)return;
  post('add',{editing,provider:$('provider').value,model:$('provider').value==='terminal'?'':$('model').value,after:deps,prompt:chain[0]});
}
$('after').onclick=()=>{$('deps').hidden=!$('deps').hidden;};
$('cancel').onclick=()=>{
  composing=false;editing=null;chain=null;deps=[];$('deps').hidden=true;$('prompt').value='';renderTasks();
};
$('add').onclick=()=>{chain=[$('prompt').value];add();};
$('chain').onclick=()=>{
  const text=$('prompt').value.trim();if(!text)return compose();
  chain=['Составь план изменений без редактирования файлов.\n','Внеси изменения по плану и проверь их тестами.\n','Проверь изменения, укажи регрессии и недостающие тесты. Не изменяй файлы.\n'].map(s=>s+text);add();
};
$('prompt').onkeydown=e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter')$('add').click();};
for(const id of ['tasks','diff','comments'])$(id).onclick=()=>show(id);
for(const id of ['code','unified','split'])$(id).onclick=()=>{mode=id;renderSource();};
$('filter').oninput=files;
$('new').onclick=$('plusTab').onclick=compose;
$('send').onclick=()=>useNotes(data.notes);
$('refresh').onclick=()=>{directories.clear();openDirs.clear();post('list',{path:''});post('refresh');};
$('tree').onclick=()=>post('worktree');
$('inbox').onclick=()=>{
  const t=data.tasks.find(t=>data.inbox.includes(t.id));if(!t)return;
  post('seen',{id:t.id});post('select',{id:t.space});show('diff');
};
$('selection').onclick=()=>post('selection');
$('provider').onchange=()=>{$('model').hidden=$('provider').value==='terminal';};
$('pair').onclick=()=>post('pair');

$('start').onclick=()=>post('run');
$('stop').onclick=()=>post('stop');
$('error').onclick=()=>$('error').hidden=true;
window.addEventListener('message',({data:msg})=>{
  switch(msg.type){
    case 'state':
      if(data.selected!==msg.selected){
        if(data.selected)$('cancel').click();
        directories.clear();openDirs.clear();previewFile=null;pendingFile=null;currentShell=null;expanded=null;review={files:[],rows:[]};editor=null;$('branch').textContent='';$('error').hidden=true;
      }
      if(msg.trusted&&msg.selected&&(!data.trusted||data.selected!==msg.selected))api.postMessage({type:'list',space:msg.selected,path:''});
      data=msg;render();break;
    case 'entries':
      if(msg.space===data.selected){directories.set(msg.path,msg.items);files();}
      break;
    case 'preview':
      if(msg.space!==data.selected||msg.file!==pendingFile)return;
      previewFile=msg;renderSource();files();show('tasks');break;
    case 'opened':case 'output':case 'exited':shellMessage(msg);break;
    case 'logs':logs=msg.logs;updateLogs();break;
    case 'selection':$('prompt').value+='\n\n'+msg.text;compose();break;
    case 'created':
      chain?.shift();
      if(chain?.length){deps=[msg.id];add();}
      else{expanded=msg.id;$('cancel').click();}
      break;
    case 'review':
      if(editor&&editor.text.trim())return;
      if(review.file!==msg.file){editor=null;$('source').scrollTop=0;}
      review=msg;$('branch').textContent=msg.branch?'⑂  '+msg.branch:'';
      $('error').hidden=true;files();if(!previewFile)renderSource();renderTasks();break;
    case 'error':chain=null;$('error').hidden=false;$('error').textContent=msg.message;break;
  }
});

function openFile(file,changed){
  if(editor?.text.trim())return $('source').querySelector('textarea')?.focus();
  editor=null;pendingFile=file;previewFile=null;
  if(changed){
    post('file',{file});show('diff');
  }else post('preview',{path:file});
}
function renderTree(parent,folder,filter){
  for(const entry of directories.get(folder)||[]){
    const file=folder?folder+'/'+entry.name:entry.name;
    if(entry.dir){
      const node=el('details'),head=el('summary','cut',entry.name);
      node.open=openDirs.has(file);node.append(head);
      node.ontoggle=()=>{
        if(node.open){
          openDirs.add(file);
          if(!directories.has(file))post('list',{path:file});
          else if(node.childElementCount===1)renderTree(node,file,filter);
        }else openDirs.delete(file);
      };
      parent.append(node);
      if(node.open&&directories.has(file))renderTree(node,file,filter);
      continue;
    }
    if(!file.toLowerCase().includes(filter))continue;
    const item=btn('',()=>openFile(file,false),(previewFile?.file||review.file)===file?'active':'');
    const status=review.files.find(f=>f.path===file)?.status;
    item.title=file;item.append(el('span','cut',entry.name));
    if(status)item.append(el('small',status==='M'?'queued':'plus',status==='?'?'A':status));
    parent.append(item);
  }
  if(!folder&&!parent.childElementCount)parent.append(el('small','',filter?'Ничего не найдено':'Нет файлов'));
}
$('allFiles').onclick=()=>{treeMode=true;files();};
$('modified').onclick=()=>{treeMode=false;files();};
$('editFile').onclick=()=>post('editFile',{path:previewFile?.file||review.file});
$('projects').onclick=()=>document.body.classList.toggle('no-projects');
$('explorer').onclick=()=>document.body.classList.toggle('no-files');
$('maximize').onclick=()=>show(tab==='diff'?'tasks':'diff');
$('wide').onclick=()=>show(tab==='shell'?'tasks':'shell');
function fit(){
  const shell=shells.get(currentShell);
  if(shell&&shell.node.clientWidth>20&&shell.node.clientHeight>20)shell.fit.fit();
}
new ResizeObserver(fit).observe($('screen'));
function renderShells(){
  const available=[...shells.values()].filter(s=>s.space===data.selected);
  if(!available.some(s=>s.id===currentShell))currentShell=available[0]?.id;
  $('terms').replaceChildren();$('shellEmpty').hidden=!!currentShell;$('screen').hidden=!currentShell;
  if(!currentShell)$('terms').append(el('span','termTitle','Терминал'));
  for(const shell of shells.values()){
    const {id,space,term,node}=shell;
    node.hidden=id!==currentShell;
    if(space!==data.selected)continue;
    const group=el('div','shellTab'+(!node.hidden?' active':''));
    const focus=btn(shell.name+(shell.ended?' · выход':''),()=>{currentShell=id;renderShells();term.focus();});
    const close=btn('×',()=>{
      api.postMessage({type:'closeShell',space,id});
      term.dispose();node.remove();shells.delete(id);renderShells();
    });
    close.title='Закрыть терминал';group.append(focus,close);$('terms').append(group);
  }
  requestAnimationFrame(fit);
}
function shellMessage(msg){
  const {id,space}=msg;
  if(msg.type==='opened'){
    const node=el('div','terminalView');
    const color=key=>getComputedStyle(document.body).getPropertyValue(key).trim();
    const term=new Terminal({fontSize:12,lineHeight:1.28,fontFamily:'Menlo, monospace',cursorBlink:true,
      scrollback:3000,theme:{foreground:color('--gf-text'),background:color('--gf-terminal'),cursor:color('--gf-accent')}});
    const addon=new FitAddon.FitAddon();
    term.loadAddon(addon);
    $('screen').append(node);
    const shell={term,node,space,id,name:msg.name,fit:addon};
    shells.set(id,shell);
    term.open(node);
    term.onData(text=>{if(!shell.ended&&data.selected===space)api.postMessage({type:'input',space,id,text});});
    term.onResize(({cols,rows})=>api.postMessage({type:'resize',space,id,cols,rows}));
    if(data.selected===space){currentShell=id;renderShells();fit();term.focus();}
    return;
  }
  const shell=shells.get(id);
  if(!shell||space!==shell.space)return;
  if(msg.type==='output')shell.term.write(msg.text);
  if(msg.type==='exited'){
    shell.ended=true;shell.term.options.disableStdin=true;
    shell.term.writeln('\r\n[Оболочка завершена · '+msg.code+']');renderShells();
  }
}
$('launch').onclick=$('terminal').onclick=$('plusShell').onclick=()=>{
  if(tab!=='shell')show('tasks');
  post(typeof Terminal==='function'?'shell':'terminal');
};
if(innerWidth<990)document.body.classList.add('no-files');
if(innerWidth<690)document.body.classList.add('no-projects');
post('ready');
