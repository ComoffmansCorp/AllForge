(()=>{
  'use strict';
  const api=acquireVsCodeApi();
  const $=id=>document.getElementById(id);
  const el=(tag,text)=>{const node=document.createElement(tag); if (text) node.textContent=text; return node;};
  function icon(id){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use=document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','#'+id);
    svg.setAttribute('aria-hidden','true');
    svg.append(use);
    return svg;
  }
  function button(title,kind,fn){
    const node=el('button');
    node.className=kind;
    node.title=title;
    node.setAttribute('aria-label',title);
    node.append(icon(kind));
    node.onclick=fn;
    return node;
  }
  let editing,confirm=false;
  const error=text=>{$('error').textContent=text; $('error').hidden=!text;};
  function close(){
    editing=undefined;
    confirm=false;
    $('form').hidden=true;
    $('remove').textContent='Удалить';
    error('');
  }
  function edit(item){
    close();
    editing=item?.id;
    $('heading').textContent=editing?'Изменение конфигурации':'Новая конфигурация';
    $('name').value=item?.name||'';
    $('command').value=item?.command||'';
    $('cwd').value=item?.cwd||'.';
    $('root').value=item?.root||$('root').options[0].value;
    $('remove').hidden=!editing;
    $('form').hidden=false;
    $('name').focus();
    $('form').scrollIntoView({block:'nearest'});
  }
  function render({items,roots,trusted}){
    close();
    $('trust').hidden=trusted;
    $('add').disabled=!roots.length;
    $('project').textContent=roots.map(r=>r.split('/').pop()).join('  ·  ');
    $('roots').hidden=roots.length<2;
    $('root').replaceChildren(...roots.map(r=>new Option(r,r)));
    const list=$('list');
    list.replaceChildren();
    if (!items.length) list.append(el('p','Нажмите «Создать» и сохраните команду для запуска.'));
    for (const item of items) {
      const row=el('div');
      row.className='row';
      const copy=el('div');
      copy.className='copy';
      copy.append(el('strong',item.name),el('code',item.command));
      if (item.cwd!=='.'||roots.length>1) copy.append(el('small',item.root.split('/').pop()+' / '+item.cwd));
      const kind=/\btest\b/.test(item.command)?'tests':/^(docker|go build)/.test(item.command)?'box':/^go run/.test(item.command)?'play':'shell';
      const play=button('Запустить в новом терминале: '+item.name,'play',()=>{error('');api.postMessage({type:'run',id:item.id});});
      play.disabled=!trusted;
      row.append(icon(kind),copy,button('Изменить: '+item.name,'edit',()=>edit(item)),play);
      list.append(row);
    }
  }
  $('add').onclick=()=>edit();
  $('cancel').onclick=close;
  $('form').onsubmit=event=>{
    event.preventDefault();
    const fields=Object.fromEntries(['name','command','cwd','root'].map(id=>[id,$(id).value]));
    api.postMessage({type:'save',id:editing,fields});
  };
  $('remove').onclick=()=>{
    if (confirm) api.postMessage({type:'remove',id:editing});
    else {confirm=true; $('remove').textContent='Подтвердить удаление';}
  };
  document.addEventListener('keydown',e=>{if(e.key==='Escape') close();});
  window.addEventListener('message',({data})=>{
    if (data.type==='state') render(data);
    if (data.type==='error') error(data.message);
  });
  api.postMessage({type:'ready'});
})();
