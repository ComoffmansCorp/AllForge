const path = require('node:path');
const {attachPreview}=require('./preview');
const LIMIT = 25000;
const modes = {':':'types','#':'symbols','?':'text','>':'actions','!':'run','/':'files'};
function parse(raw,scope) {
  const value=raw.trim();
  const mode=modes[value[0]]||scope;
  const text=(modes[value[0]] ? value.slice(1) : value).trim();
  const suffix=(!mode || mode==='files') && text.match(/^(.+?):([1-9]\d{0,6})(?::([1-9]\d{0,5}))?$/);
  return suffix ? {mode:'files',q:suffix[1],line:+suffix[2]-1,column:+(suffix[3]||1)-1} : {mode,q:text};
}

// Prefer an exact basename, then contiguous fragments, then compact matches at
// word and path boundaries. Tokens can be typed in any order.
function score(text, words) {
  const lower=text.toLowerCase();
  let total=0;
  for (const word of words) {
    if (word.includes('*')) {
      let from=0;
      const parts=word.split('*');
      for (const part of parts) {
        const i=lower.indexOf(part,from);
        if (i<0) return -1;
        from=i+part.length;
      }
      if (!lower.endsWith(parts.at(-1))) return -1;
      total+=180;
      continue;
    }
    if (lower===word) { total+=300; continue; }
    const at=lower.indexOf(word);
    if (at>=0) { total+=(at===0?215:160)-Math.min(at,40); continue; }
    let prev=-1, points=0;
    for (const c of word) {
      const i=lower.indexOf(c,prev+1);
      if (i<0) return -1;
      if (i===0 || /[\/_. -]/.test(text[i-1]) || text[i]!==lower[i]) points+=8;
      if (i===prev+1) points+=4;
      points-=Math.min(7,i-prev-1);
      prev=i;
    }
    total+=Math.max(1,Math.min(points+38,112));
  }
  return total+1/(1+text.length);
}
function rank(rows,q,limit=14) {
  if (!q) return rows.slice(0,limit);
  const words=q.toLowerCase().split(/\s+/);
  const matches=[];
  for (const row of rows) {
    const name=score(row.label,words);
    const points=name>0 ? name+24 : score(row.detail||'',words);
    if (points>0) matches.push({row,points});
  }
  return matches.sort((a,b)=>b.points-a.points).slice(0,limit).map(m=>m.row);
}

async function symbols(vscode,q,typesOnly=false) {
  const results=await vscode.commands.executeCommand('vscode.executeWorkspaceSymbolProvider',q);
  const rows=[];
  const words=q.toLowerCase().split(/\s+/);
  const K=vscode.SymbolKind;
  for (const symbol of results||[]) {
    if (typesOnly && ![K.Interface,K.Struct,K.Class,K.Enum,K.TypeParameter].includes(symbol.kind)) continue;
    const {uri,range}=symbol.location;
    if (!vscode.workspace.getWorkspaceFolder(uri)) continue;
    // gopls also matches import paths. "GetUser" can otherwise yield every
    // declaration in "example.org/user-service".
    const full=symbol.name.split('/').pop();
    const label=full.split('.').pop();
    const nameScore=score(label,words), fullScore=score(full,words);
    if (q && nameScore<0 && fullScore<0) continue;
    const points=q?Math.max(nameScore>0?nameScore+24:0,fullScore):1;
    const test=/^(Test|Fuzz|Benchmark)/.test(label);
    const icon=test?'beaker':symbol.kind===K.Interface?'symbol-interface':'symbol-method';
    const owner=full.slice(0,-label.length-1).split('.').pop();
    const description=test?'Test':symbol.kind===K.Interface?'Interface':symbol.kind===K.Method?owner||'Method':symbol.kind===K.Struct?'Struct':'Definition';
    const local=uri.toString()===vscode.window.activeTextEditor?.document.uri.toString();
    rows.push({label,description,detail:vscode.workspace.asRelativePath(uri)+':'+(range.start.line+1),icon,uri,range,points:points+Number(local)*5});
  }
  return rows.sort((a,b)=>b.points-a.points);
}

async function textMatches(vscode,q,token) {
  const rows=[];
  await vscode.workspace.findTextInFiles({pattern:q,isRegExp:false,isCaseSensitive:false},
    {maxResults:50,useIgnoreFiles:true,useDefaultExcludes:true,useSearchExclude:true,followSymlinks:false,
      previewOptions:{matchLines:1,charsPerLine:160}},match=>{
      if (!match.ranges || token.isCancellationRequested) return;
      const range=Array.isArray(match.ranges)?match.ranges[0]:match.ranges;
      if (!range) return;
      rows.push({label:match.preview.text.trim().slice(0,180),detail:vscode.workspace.asRelativePath(match.uri)+':'+(range.start.line+1),
        icon:'search',uri:match.uri,range});
    },token);
  return rows.sort((a,b)=>Number(a.label.startsWith('//'))-Number(b.label.startsWith('//')));
}

async function search(vscode, options, run, initial, scopes) {
  const {window,workspace,commands,ThemeIcon,CancellationTokenSource}=vscode;
  const context=await commands.executeCommand('_goforge.search.context');
  const picker=window.createQuickPick();
  let scope;
  const editor=window.activeTextEditor;
  if (initial===undefined && editor && !editor.selection.isEmpty && editor.selection.isSingleLine) {
    initial=editor.document.getText(editor.selection).slice(0,200);
  }
  picker.title='Поиск AllForge';
  picker.placeholder='Поиск файлов, символов и кода…';
  if (typeof initial==='string') picker.value=initial;
  attachPreview(vscode,picker);
  picker.matchOnDetail=true;
  picker.sortByLabel=false;
  const cancel=new CancellationTokenSource();
  const active=new Set(workspace.textDocuments.map(doc=>doc.uri.toString()));
  let timer, request, closed=false, generation=0, files=[], configs=[], limited=false;
  const actions=[
    ['Конфигурации запуска','goforge.run.manage','terminal'],
    ['Сменить проект','goforge.projects.pick','folder-opened'],
    ['Справочник сочетаний клавиш','goforge.shortcuts','keyboard'],
    ['Цветовая тема','workbench.action.selectTheme','color-mode'],
    ['Открыть агентов','allforge.agents','hubot'],
    ['Выбрать язык проекта','allforge.languages.select','globe'],
    ['Установить расширения для языка проекта','allforge.languages.install','extensions'],
    ...(workspace.isTrusted && workspace.workspaceFolders?.length && workspace.getConfiguration('goforge.live').get('enabled',true)?[
      ['Сменить сессию','goforge.live.sessions','multiple-windows'],
      ['Изменения','workbench.view.extension.goforge-live','pulse'],
      ['Следить за другим сервисом','goforge.live.addService','add']
    ]:[]),
    ['Источники данных и драйверы','goforge.database.open','database'],
    ['Новый модуль Go','goforge.newModule','add'],
    ['Поиск в файлах','workbench.action.findInFiles','search'],
    ['Палитра команд','workbench.action.showCommands','list-unordered'],
    ['Недавние проекты','workbench.action.openRecent','history']
  ].filter(([_,id])=>id!=='goforge.run.manage'||workspace.workspaceFolders?.length)
    .map(([label,action,icon])=>({label,action,icon,detail:'Действие'}));
  const known=new Set(actions.map(item=>item.action));
  for (const {action,label,shortcut} of context.actions) {
    if (known.has(action) || action==='goforge.search') continue;
    known.add(action);
    actions.push({action,label,icon:'list-unordered',description:shortcut||'',detail:'IDE action'});
  }
  const fileRow=uri=>({label:path.basename(uri.fsPath),detail:workspace.asRelativePath(uri),uri,icon:/_test\.go$/.test(uri.fsPath)?'beaker':'file-code'});
  const moreFiles=q=>({label:'Найти ещё файлы…',detail:q,icon:'files',action:'workbench.action.quickOpen',args:[q]});
  const moreText=q=>({label:'Показать все совпадения…',detail:q,icon:'search',action:'workbench.action.findInFiles',args:[{query:q,triggerSearch:true}]});
  const recent=context.recent.map(file=>fileRow(vscode.Uri.file(file)));
  files=recent;
  let pending=true;
  function refresh() {
    if (closed) return;
    const seq=++generation;
    clearTimeout(timer);
    request?.cancel();
    request?.dispose();
    request=new CancellationTokenSource();
    const token=request.token;
    const {mode,q,line,column}=parse(picker.value,scope);
    const source=picker.value;
    const include=type=>!mode||mode===type;
    const candidates=(!q&&!mode&&recent.length)?recent:files;
    const fileRows=include('files')?rank(candidates,q,mode?40:10).map(row=>({...row,line,column})):[];
    const direct=row=>q.toLowerCase().split(/\s+/).every(word=>(row.label+' '+row.detail).toLowerCase().includes(word));
    const actionRows=mode==='actions'?rank(actions,q,60):!mode&&q?rank(actions.filter(direct),q,3):[];
    const runRows=mode==='run'?rank(configs,q,60):!mode&&q?rank(configs.filter(direct),q):[];
    const doSymbols=mode==='types' || mode==='symbols' || (!mode&&q.length>0&&!q.includes('*'));
    const doText=include('text') && q.length>=(mode?1:2) && (mode || !q.includes('*'));
    let symbolRows=[], textRows=[];
    const publish=busy=>{
      if (closed || seq!==generation) return;
      const found=symbolRows.slice(0,mode?50:9);
      const declarations=new Set(found.map(r=>r.detail));
      const hits=textRows.filter(r=>!declarations.has(r.detail)).slice(0,mode?50:9);
      const rows=[...found,...fileRows,...hits];
      if (mode||!busy) rows.push(...actionRows,...runRows);
      if (!mode && q && !busy && rows.every(r=>r.action || r.id) && !rows.some(r=>r.label.toLowerCase()===q.toLowerCase())) {
        // With no project hit, Enter must not accidentally run a fuzzy action.
        rows.unshift(moreText(q));
      }
      if (limited && include('files')) rows.push(moreFiles(q));
      if (doText && !busy && (textRows.length || !rows.length) && !rows.some(r=>r.action==='workbench.action.findInFiles')) rows.push(moreText(q));
      if (mode==='actions' && q && actionRows.length>=60) rows.push({label:'Другие действия…',action:'workbench.action.quickOpen',args:['>'+q],icon:'list-unordered'});
      // Commands are never constructed from what the user typed.
      const previous=picker.activeItems[0];
      const index=previous && picker.items.indexOf(previous);
      picker.items=rows.map(row=>({...row,source,alwaysShow:true,iconPath:row.iconPath||new ThemeIcon(row.icon)}));
      if (index>0) {
        const keep=picker.items.find(r=>r.label===previous.label&&r.detail===previous.detail);
        if (keep) picker.activeItems=[keep];
      }
      picker.busy=busy||pending;
    };
    publish(doSymbols||doText);
    if (doSymbols||doText) timer=setTimeout(async()=>{
      // A slow language server must not hold up the file list or text results.
      const jobs=[];
      if (doSymbols) jobs.push(symbols(vscode,q,mode==='types').then(items=>{symbolRows=items;publish(true);}));
      if (doText) jobs.push(textMatches(vscode,q,token).then(items=>{textRows=items;publish(true);}));
      const outcomes=await Promise.allSettled(jobs);
      if (token.isCancellationRequested) return;
      if (outcomes.some(item=>item.status==='rejected')) {
        if (doSymbols&&!symbolRows.length) symbolRows=[{label:'Поиск символов в проекте…',action:'workbench.action.quickOpen',args:['#'+q],icon:'symbol-method'}];
        if (doText&&!textRows.length) textRows=[moreText(q)];
      }
      publish(false);
    },125);
  }
  const change=prefix=>{scope=modes[prefix];refresh();};
  scopes.change=change;
  picker.onDidChangeValue(refresh);
  picker.onDidAccept(async()=>{
    const row=picker.selectedItems[0]||picker.activeItems[0];
    if (!row || row.source!==picker.value || !picker.items.includes(row)) return;
    picker.hide();
    try {
      if (row.id) await run(row.id);
      else if (row.action) await commands.executeCommand(row.action,...(row.args||[]));
      else if (row.uri) {
        const selection=row.range || (row.line!==undefined ? new vscode.Range(row.line,row.column,row.line,row.column) : undefined);
        const editor=await window.showTextDocument(row.uri,{selection,preview:false});
        // An already active document can be reused without applying open options.
        if (selection) {
          const range=editor.document.validateRange(selection);
          editor.selection=new vscode.Selection(range.start,range.end);
          editor.revealRange(range,vscode.TextEditorRevealType.InCenterIfOutsideViewport);
        }
      }
    } catch(e) { window.showErrorMessage(e.message); }
  });
  picker.onDidHide(()=>{
    if (closed) return;
    closed=true;
    if (scopes.change===change) scopes.change=undefined;
    clearTimeout(timer);
    request?.cancel(); request?.dispose();
    cancel.cancel(); cancel.dispose();
    picker.dispose();
  });
  picker.show();
  refresh();
  options().then(items=>{configs=items;refresh();},()=>{});
  workspace.findFiles('**/*',undefined,LIMIT+1,cancel.token).then(uris=>{
    if (closed) return;
    limited=uris.length>LIMIT;
    const open=[],rest=[];
    for (const uri of uris.slice(0,LIMIT)) (active.has(uri.toString())?open:rest).push(fileRow(uri));
    const order=new Map(context.recent.map((p,i)=>[p,i]));
    files=open.concat(rest).sort((a,b)=>(order.get(a.uri.fsPath)??999)-(order.get(b.uri.fsPath)??999));
  },()=>{limited=true;}).finally(()=>{pending=false;refresh();});
}
module.exports={parse,score,rank,symbols,textMatches,search};
