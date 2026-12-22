'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const TABS=['Сессии','Агенты','Недавние','Найти'];
const IGNORE=new Set(['vendor','node_modules','target','dist','build','coverage','out','bin','__pycache__']);

// Only expand folders in the explicitly watched roots, and only on Find.
// A native folder chooser remains available for anything outside them.
async function folders(roots,cancel,limit=1200) {
  const found=[...roots];
  const seen=new Set(found);
  for (let i=0;i<found.length && found.length<limit && !cancel();i++) {
    const children=await fs.readdir(found[i],{withFileTypes:true}).catch(()=>[]);
    for (const child of children) {
      if (!child.isDirectory() || child.name.startsWith('.') || IGNORE.has(child.name)) continue;
      const dir=path.join(found[i],child.name);
      if (!seen.has(dir)) {found.push(dir);seen.add(dir);}
      if (found.length>=limit) break;
    }
  }
  return found;
}

function picker(vscode,context,session) {
  const {window,ThemeIcon,commands}=vscode;
  const pins=new Set(),agents=new Set();
  const close=terminal=>{pins.delete(terminal);agents.delete(terminal);};
  let active;
  const command=(name,action)=>context.subscriptions.push(commands.registerCommand('goforge.live.'+name,(...args)=>active?.[action](...args)));
  command('tab','tab');
  command('nextTab','next');
  command('previousTab','previous');
  command('createFromSearch','create');
  command('pinSession','pin');
  context.subscriptions.push(window.onDidCloseTerminal(close));
  return {
    reset(){pins.clear();agents.clear();active?.hide();},
    show(rows,stream,current) {
      return new Promise(resolve=>{
        const pick=window.createQuickPick();
        let tab=0,done=false,dirs,loading=false;
        const icon=id=>new ThemeIcon(id);
        const subscriptions=[];
        const create={label:'Новая сессия из папки…',iconPath:icon('add'),create:true,alwaysShow:true};
        const browse={label:'Выбрать папку…',iconPath:icon('folder-opened'),create:true,alwaysShow:true};
        const finish=value=>{
          if (done) return;
          done=true;active=undefined;
          pick.hide();
          for (const d of subscriptions) d.dispose();
          pick.dispose();
          resolve(value);
        };
        const toggle=(set,row)=>{
          if (!row?.key) return;
          if (set.has(row.key)) set.delete(row.key);else set.add(row.key);
          render();
          const item=pick.items.find(r=>r.key===row.key);
          if (item) pick.activeItems=[item];
        };
        const present=row=>{
          const selected=row.key===current;
          const pinned=pins.has(row.key);
          const agent=agents.has(row.key);
          return {...row,iconPath:selected?icon('check'):agent?icon('hubot'):row.iconPath,
            buttons:[{iconPath:icon(pinned?'pinned':'pin'),tooltip:pinned?'Открепить сессию':'Закрепить сессию'},
              {iconPath:icon(agent?'remove':'hubot'),tooltip:agent?'Убрать из агентов':'Добавить к агентам'}]};
        };
        const render=()=>{
          if (done) return;
          pick.title='Сессии AllForge · '+TABS[tab];
          pick.placeholder=['Поиск или создание сессии…','Поиск связанной сессии…','Последние сессии и проекты…','Найти папку…'][tab];
          pick.busy=tab===3 && loading;
          const sorted=rows.sessions.slice().sort((a,b)=>Number(pins.has(b.key))-Number(pins.has(a.key)));
          switch (tab) {
            case 0: pick.items=sorted.map(present);break;
            case 1: pick.items=[...sorted.filter(r=>agents.has(r.key)).map(present),
              {label:'Связать сессию с агентами…',iconPath:icon('add'),link:true,alwaysShow:true}];break;
            case 2: pick.items=[...rows.recent,...rows.projects,...rows.actions];break;
            case 3: pick.items=[...(dirs||[]).map(dir=>({label:path.basename(dir),description:path.dirname(dir),dir,create:true,iconPath:icon('folder')})),browse];break;
          }
          if (!pick.items.length) pick.items=[create];
        };
        const change=index=>{
          if (!Number.isInteger(index)||index<0||index>=TABS.length) return;
          tab=index;
          if (tab===3 && !dirs && !loading) {
            loading=true;
            void folders([...stream.roots,...stream.extra.keys()],()=>done||stream.closed).then(found=>{
              dirs=found;loading=false;
              if (tab===3) render();
            });
          }
          render();
        };
        const newSession=()=>finish({...create,name:pick.value.trim()});
        active={tab:change,next:()=>change((tab+1)%4),previous:()=>change((tab+3)%4),
          hide:()=>finish(),pin:()=>toggle(pins,pick.activeItems[0]),create:newSession};
        pick.matchOnDescription=true;
        pick.sortByLabel=false;
        subscriptions.push(
          pick.onDidTriggerItemButton(({item,button})=>toggle(button===item.buttons[0]?pins:agents,item)),
          pick.onDidAccept(()=>{
            const row=pick.selectedItems[0]||pick.activeItems[0];
            if (!row) return newSession();
            if (row.link) {
              tab=-1;
              pick.value='';
              pick.title='Сессии AllForge · Агенты';
              pick.placeholder='Выберите сессию…';
              pick.items=rows.sessions.filter(r=>!agents.has(r.key)).map(present);
              if (!pick.items.length) change(1);
            } else if (tab===-1) {
              agents.add(row.key);change(1);
            } else finish(row);
          }),
          pick.onDidHide(()=>finish()));
        render();
        pick.show();
      });
    }
  };
}
module.exports={picker,folders};
