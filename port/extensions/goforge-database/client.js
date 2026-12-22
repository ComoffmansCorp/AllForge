(() => {
  'use strict';
  const api = acquireVsCodeApi();
  const $ = id => document.getElementById(id);
  const fields = ['name','comment','driver','host','port','user','password','database','file','timeout','tls','previewKeys'];
  const names = {postgres:'PostgreSQL',mysql:'MySQL',sqlite:'SQLite',redis:'Redis',clickhouse:'ClickHouse'};
  const tabs = Array.from(document.querySelectorAll('[data-tab]'));
  const sources = [];
  let active, trusted=false, dirty=false, pending=null, sequence=0, confirmRemove=false;
  const defaults={
    postgres:{port:5432,user:'postgres',database:'postgres',tls:true},
    mysql:{port:3306,user:'root',database:'mysql',tls:true},
    sqlite:{},
    redis:{port:6379,user:'',database:'0',tls:false,previewKeys:false},
    clickhouse:{port:8123,user:'default',database:'default',tls:false}
  };
  const make = driver => ({name:names[driver],driver,host:'localhost',
    timeout:5,comment:'',password:'',file:'',...defaults[driver]});
  const text = (element, value, kind='') => {
    element.textContent=value;
    element.dataset.kind=kind;
  };
  function row(tag,label,css) {
    const element = document.createElement(tag);
    if (css) element.className=css;
    element.textContent=label;
    return element;
  }
  function changed() {
    dirty=true;
    $('apply').disabled=false;
    text($('notice'),'');
  }
  function list() {
    $('list').replaceChildren();
    sources.forEach(item=>{
      const b=row('button','');
      b.dataset.driver=item.driver;
      b.title=names[item.driver]+' · '+item.name;
      b.setAttribute('aria-current',String(item===active));
      b.append(document.querySelector('header svg').cloneNode(true), row('span',item.name||names[item.driver]));
      b.onclick=()=>select(item);
      $('list').append(b);
    });
  }
  function tab(name) {
    tabs.forEach(b=>{
      const selected=b.dataset.tab===name;
      b.setAttribute('aria-selected',String(selected));
      $(b.dataset.tab).hidden=!selected;
    });
  }
  function updateUrl() {
    const c=active;
    const host=c.host.includes(':')?'['+c.host+']':c.host;
    const scheme={postgres:'postgresql',mysql:'mysql',redis:c.tls?'rediss':'redis',clickhouse:c.tls?'https':'http'};
    const user=c.user && c.driver!=='clickhouse' ? encodeURIComponent(c.user)+'@' : '';
    const db=encodeURIComponent(c.database||'');
    const suffix=c.driver==='postgres'?'?sslmode='+(c.tls?'verify-full':'disable'):'';
    $('url').value=c.driver==='sqlite' ? (c.file?'file:'+c.file.split('/').map(encodeURIComponent).join('/')+'?mode=ro':'') :
      scheme[c.driver]+'://'+user+host+':'+c.port+'/'+(c.driver==='clickhouse'?'?database='+db:db+suffix);
    if(c.driver==='clickhouse') $('protocol').textContent=c.tls?'Интерфейс HTTPS · обычно порт 8443':'Интерфейс HTTP · обычно порт 8123. Для удалённых узлов используйте TLS.';
    if(c.driver==='redis') $('protocol').textContent=c.tls?'Соединение TLS. Значения не загружаются.':'Значения не загружаются. Для удалённых узлов используйте TLS.';
    $('tlsNote').textContent=c.tls?'Сервер должен поддерживать TLS и иметь доверенный сертификат.':
      'TLS отключён. Используйте только для доверенного локального подключения.';
  }
  function status() {
    const c=active;
    $('test').disabled=!trusted || !c || pending!==null;
    const result=c?.result;
    const box=$('schemas');
    box.replaceChildren();
    if (!trusted) text($('result'),'Подтвердите доверие к проекту для проверки подключения.');
    else if (pending && pending.source===c) text($('result'),'Подключение…');
    else if (result?.error) text($('result'),result.error,'error');
    else if (result) text($('result'),'✓  '+result.version+'   ·   '+result.ms+' ms','ok');
    else text($('result'),c?.driver==='sqlite'?'Только чтение':'');
    if (c?.driver==='redis') {
      if(!c.previewKeys) box.append(row('p','Включите просмотр ключей на вкладке «Основные» и проверьте подключение.'));
      else if(!result?.keys) box.append(row('p','Проверьте подключение, чтобы увидеть имена ключей.'));
      else if(result.notice) box.append(row('p',result.notice));
      else {
        box.append(row('strong','DB '+c.database+'  ·  '+result.keys.length+' ключей'));
        for (const key of result.keys) box.append(row('div',key||'(пустой ключ)','table'));
        if(result.truncated) box.append(row('p','Показана только часть имён ключей.'));
      }
      return;
    }
    if (!result?.tables) {
      box.append(row('p','Проверьте подключение для просмотра таблиц и представлений.'));
      return;
    }
    const schemas=new Map();
    for (const t of result.tables) {
      if (!schemas.has(t.namespace)) schemas.set(t.namespace,[]);
      schemas.get(t.namespace).push(t);
    }
    if (!schemas.size) box.append(row('p','Нет доступных таблиц и представлений.'));
    for (const [name,tables] of schemas) {
      const group=document.createElement('details');
      group.open=true;
      group.append(row('summary',name+'  ·  '+tables.length));
      for (const t of tables) {
        const node=row('div',t.name,'table');
        node.append(row('small',t.kind==='View'?'Представление':t.kind==='Table'?'Таблица':t.kind)); group.append(node);
      }
      box.append(group);
    }
    if(result.truncated) box.append(row('p','Первые 500 объектов.'));
  }
  function select(c) {
    confirmRemove=false;
    active=c;
    list();
    $('remove').disabled=!c;
    $('empty').hidden=!!c;
    $('editor').hidden=!c;
    $('test').parentElement.hidden=!c;
    $('scroll').scrollTop=0;
    text($('notice'),'');
    if (!c) { $('password').value=''; return; }
    for (const key of fields) {
      if ($(key).type==='checkbox') $(key).checked=!!c[key];
      else $(key).value=c[key]??'';
    }
    const local=c.driver==='sqlite';
    const redis=c.driver==='redis';
    $('driverNotes').hidden=!redis && c.driver!=='clickhouse';
    $('scanLabel').hidden=!redis;
    $('dbLabel').textContent=redis?'Индекс базы':'База данных';
    $('database').inputMode=redis?'numeric':'text';
    $('user').placeholder=redis?'Имя пользователя ACL, если задано':'';
    document.querySelector('[data-tab="schemas"]').textContent=redis?'Ключи':'Схемы';
    $('local').hidden=!local;
    $('server').hidden=local;
    for(const b of tabs) b.hidden=local && ['ssl','options'].includes(b.dataset.tab);
    tab('general');updateUrl();status();
  }
  function add(driver) {
    const c=make(driver);
    const base=c.name;
    let i=2;
    while (sources.some(s=>s.name===c.name)) c.name=base+' '+(i++);
    sources.push(c);select(c);changed();$('name').select();
  }
  function invalidate() {
    changed();
    delete active.result;
    active.revision=(active.revision||0)+1;
    updateUrl();status();
  }
  for(const key of fields) {
    if (key==='driver') continue;
    $(key).oninput=()=>{
      if (!active) return;
      if (['host','port','user'].includes(key) && active.password) {
        active.password='';
        $('password').value='';
      }
      active[key]=$(key).type==='checkbox'?$(key).checked:$(key).value;
      if(key==='tls' && active.driver==='clickhouse' && Number(active.port)===(active.tls?8123:8443)) {
        active.port=active.tls?8443:8123;
        $('port').value=active.port;
      }
      if (key==='name' || key==='comment') {changed();list();}
      else invalidate();
    };
  }
  $('driver').onchange=()=>{
    const old=active;
    const c=make($('driver').value);
    if (old.name!==names[old.driver]) c.name=old.name;
    c.comment=old.comment;
    sources[sources.indexOf(old)]=c;
    select(c);changed();
  };
  for (const b of tabs) b.onclick=()=>tab(b.dataset.tab);
  for (const b of document.querySelectorAll('[data-new]')) b.onclick=()=>add(b.dataset.new);
  $('add').onclick=()=>$('menu').hidden=!$('menu').hidden;
  $('first').onclick=()=>$('menu').hidden=false;
  document.addEventListener('click',e=>{
    if (!['add','first'].includes(e.target.id)) $('menu').hidden=true;
    if(e.target!==$('remove') && confirmRemove){confirmRemove=false;text($('notice'),'');}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape') $('menu').hidden=true;});
  $('remove').onclick=()=>{
    if(!confirmRemove) {
      confirmRemove=true;
      text($('notice'),'Нажмите − ещё раз, чтобы удалить «'+active.name+'”.');
      return;
    }
    const index=sources.indexOf(active);
    sources.splice(index,1);
    select(sources[index]||sources.at(-1));changed();
  };
  let browsing;
  $('browse').onclick=()=>{
    browsing={source:active,id:++sequence};
    api.postMessage({type:'browse',id:browsing.id});
  };
  $('test').onclick=()=>{
    if(!active || pending || !trusted) return;
    pending={source:active,id:++sequence,revision:active.revision};
    const {result,revision,...source}=active;
    status();
    api.postMessage({type:'probe',id:pending.id,source});
  };
  function save(close) {
    if(!dirty && close) return api.postMessage({type:'close'});
    const clean=sources.map(({password,result,revision,...metadata})=>metadata);
    const bad=clean.find(c=>!c.name.trim() || (c.driver==='sqlite'? !c.file.startsWith('/') :
      !c.host || !c.port || !c.database || (!c.user && c.driver!=='redis')));
    if(bad){select(bad);text($('notice'),'Заполните обязательные поля.','error');return;}
    $('apply').disabled=true;
    api.postMessage({type:'save',sources:clean,close});
  }
  $('ok').onclick=()=>save(true);
  $('apply').onclick=()=>save(false);
  $('cancel').onclick=()=>api.postMessage({type:'close'});
  window.addEventListener('message',({data:m})=>{
    if(m.type==='init'){
      trusted=m.trusted;
      sources.splice(0,sources.length,...m.sources);
      if(sources.length) select(sources[0]);
      else {sources.push(make('postgres'));select(sources[0]);changed();}
    } else if (m.type==='saved') {
      if ($('apply').disabled){dirty=false;text($('notice'),'Сохранено в проекте','ok');}
    } else if (m.type==='file' && browsing?.id===m.id && browsing.source===active) {
      active.file=m.file;$('file').value=m.file;invalidate();
    } else if ((m.type==='result'||m.type==='error') && pending && m.id===pending.id) {
      if(pending.source.revision===pending.revision) pending.source.result=m.result||{error:m.error};
      pending=null;status();
    } else if(m.type==='error') {
      $('apply').disabled=!dirty;
      text($('notice'),m.error,'error');
    }
  });
  api.postMessage({type:'ready'});
})();
