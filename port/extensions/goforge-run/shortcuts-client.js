'use strict';
// Names and hints are editorial. All key caps and command conditions come
// from this window's resolver. Never include command arguments in the guide.
const names={
  'allforge.ide':['Вернуться к коду','Открыть файл, с которого вы перешли к агентам.'],
  'allforge.agents':['Открыть агентов','Запускайте задачи и терминалы, проверяйте изменения.'],
  'allforge.agents.inbox':['Следующий результат агента','Открыть папку завершённой задачи.'],
  'goforge.search':['Поиск по проекту','Найдите файл, метод, тип или команду. Двойной Shift нажимайте два раза подряд.'],
  'goforge.live.sessions':['Переключить сессию','Выберите сервис или открытый терминал. Кнопка + создаёт сессию из папки.'],
  'goforge.live.previous':['Вернуться к предыдущей сессии','После первого переключения между сессиями. Повторное нажатие вернёт обратно.'],
  'goforge.live.newSession':['Создать сессию из папки'],
  'workbench.view.extension.goforge-live':['Показать внешние изменения','Панель изменений группирует файлы по сервисам. Включите доверие только для знакомого проекта.'],
  'goforge.live.toggle':['Следить за изменениями','Переходит к свежей правке в выбранном сервисе. Ввод текста ставит слежение на паузу.'],
  'goforge.projects.pick':['Переключить проект','Откройте закреплённый или недавний проект.'],
  'goforge.run.pick':['Запустить команду','Выберите конфигурацию. Команда откроется в отдельном терминале.'],
  'goforge.search.togglePreview':['Показать или скрыть предпросмотр'],
  'goforge.live.nextTab':['Следующая вкладка сессий'],
  'goforge.live.previousTab':['Предыдущая вкладка сессий'],
  'goforge.live.pinSession':['Закрепить сессию или снять закрепление'],
  'goforge.live.createFromSearch':['Создать сессию с введённым именем'],
  'goforge.search.nextTab':['Следующая вкладка поиска'],
  'goforge.search.previousTab':['Предыдущая вкладка поиска'],
  'workbench.action.showCommands':['Палитра команд','Введите часть названия действия.'],
  'workbench.action.quickOpen':['Открыть файл по имени','Добавьте номер строки после двоеточия для быстрого перехода.'],
  'workbench.action.findInFiles':['Поиск текста во всех файлах'],
  'workbench.action.terminal.toggleTerminal':['Открыть или скрыть терминал'],
  'workbench.action.terminal.new':['Создать терминал'],
  'workbench.action.terminal.split':['Разделить терминал'],
  'workbench.action.terminal.kill':['Завершить терминал'],
  'workbench.action.togglePanel':['Показать или скрыть нижнюю панель'],
  'workbench.action.toggleSidebarVisibility':['Показать или скрыть боковую панель'],
  'workbench.action.selectTheme':['Сменить тему','Выберите стрелками, подтвердите Enter или вернитесь к исходной теме клавишей Esc.'],
  'workbench.action.openSettings':['Открыть настройки'],
  'workbench.action.openGlobalKeybindings':['Изменить сочетания клавиш'],
  'workbench.action.files.save':['Сохранить файл'],
  'workbench.action.files.saveAll':['Сохранить все файлы'],
  'workbench.action.files.openFolder':['Открыть папку проекта'],
  'workbench.action.files.newUntitledFile':['Новый файл'],
  'workbench.action.closeActiveEditor':['Закрыть текущую вкладку'],
  'workbench.action.reopenClosedEditor':['Восстановить закрытую вкладку'],
  'workbench.action.splitEditor':['Разделить редактор'],
  'workbench.action.navigateBack':['Вернуться к предыдущему месту'],
  'workbench.action.navigateForward':['Перейти вперёд'],
  'workbench.action.gotoLine':['Перейти к строке'],
  'workbench.action.gotoSymbol':['Перейти к символу в файле'],
  'workbench.action.showAllSymbols':['Найти символ в проекте'],
  'workbench.view.explorer':['Файлы проекта'],
  'workbench.view.scm':['Открыть изменения Git'],
  'workbench.view.debug':['Открыть отладку'],
  'workbench.view.extensions':['Открыть дополнения'],
  'workbench.actions.view.problems':['Показать ошибки и предупреждения'],
  'workbench.action.debug.start':['Запустить отладку'],
  'workbench.action.debug.run':['Запустить без отладки'],
  'workbench.action.debug.stop':['Остановить отладку'],
  'workbench.action.debug.stepOver':['Шаг без входа в функцию'],
  'workbench.action.debug.stepInto':['Шаг с входом в функцию'],
  'workbench.action.debug.stepOut':['Выйти из функции'],
  'editor.debug.action.toggleBreakpoint':['Поставить или снять точку останова'],
  'editor.action.revealDefinition':['Перейти к определению','Установите курсор на имя функции или типа.'],
  'editor.action.goToImplementation':['Перейти к реализации'],
  'editor.action.goToReferences':['Найти использования'],
  'editor.action.rename':['Переименовать символ','Обновляет имя в связанных местах проекта.'],
  'editor.action.formatDocument':['Форматировать файл'],
  'editor.action.organizeImports':['Упорядочить импорты'],
  'editor.action.quickFix':['Показать быстрые исправления'],
  'editor.action.triggerSuggest':['Вызвать автодополнение'],
  'editor.action.showHover':['Показать документацию под курсором'],
  'editor.action.commentLine':['Добавить или убрать комментарий'],
  'editor.action.addSelectionToNextFindMatch':['Выделить следующее совпадение'],
  'editor.action.moveLinesUpAction':['Переместить строку вверх'],
  'editor.action.moveLinesDownAction':['Переместить строку вниз'],
  'editor.action.startFindReplaceAction':['Найти и заменить'],
  'editor.action.marker.nextInFiles':['Следующая ошибка в проекте'],
  'expandLineSelection':['Выделить строку','Если включено переключение сессий, его сочетание имеет приоритет.'],
  'actions.find':['Поиск в текущем файле'],
  'undo':['Отменить действие'],'redo':['Повторить действие'],'editor.action.selectAll':['Выделить всё'],
  'testing.runAtCursor':['Запустить тест под курсором'],'testing.runAll':['Запустить все тесты'],
  'go.test.cursor':['Запустить Go-тест под курсором'],'go.test.package':['Проверить Go-пакет'],
  'go.test.file':['Запустить тесты файла'],'go.toggle.test.file':['Перейти между кодом и тестом']
};
const quick=Object.keys(names).slice(0,8).concat(['workbench.action.showCommands','workbench.action.terminal.toggleTerminal','editor.action.revealDefinition','editor.action.quickFix','editor.action.rename','editor.action.formatDocument','workbench.action.openSettings','workbench.action.selectTheme']);
function category(id) {
  if (/^goforge\.live|goforge-live/.test(id)) return 'Сессии';
  if (/^go\.|test|debug|goforge.run/i.test(id)) return 'Go и запуск';
  if (/terminal/i.test(id)) return 'Терминал';
  if (/git|scm/i.test(id)) return 'Git';
  if (/search|find|goto|symbol|quickopen|navigation|navigate|references|definition/i.test(id)) return 'Поиск';
  if (/editor|cursor|line|selection|undo|redo/i.test(id)) return 'Редактор';
  return 'Интерфейс';
}
function describe(row) {
  const {id,number}=row;
  const [name,hint]=names[id]||[];
  const title=id==='goforge.live.tab'?'Вкладка '+(['Сессии','Агенты','Недавние','Найти'][number]||'сессий'):
    id==='goforge.live.jump'?'Открыть сессию № '+(number||'…'):name||row.title||id.split('.').at(-1).replace(/([a-z])([A-Z])/g,'$1 $2');
  const scope=[['goforgeSessionsVisible','В окне сессий'],['goforgeSearchVisible','В окне поиска AllForge'],
    ['terminalFocus','В терминале'],['editorTextFocus','В редакторе'],['inQuickOpen','В окне выбора'],['listFocus','В списке']]
    .find(([key])=>row.when.includes(key)&&!row.when.includes('!'+key));
  return {...row,title,note:hint||scope?.[1]||(row.custom?'Своя привязка':''),group:category(id)};
}
const norm=value=>value.toLowerCase().replaceAll('⌘','cmd').replaceAll('⌥','alt').replaceAll('⇧','shift').replaceAll('⌃','ctrl')
  .replaceAll('command','cmd').replaceAll('control','ctrl').replaceAll('option','alt').replaceAll('ё','е').replace(/[+\s]+/g,'');
function matches(item,query){
  const q=norm(query);
  if (!q) return true;
  const keys=[item.keys,item.caps.flat().join('')];
  if(keys.some(k=>norm(k).includes(q))) return true;
  const text=norm([item.id,item.title,item.note,item.group,item.english].join(' '));
  return query.toLowerCase().trim().split(/\s+/).every(word=>text.includes(norm(word)));
}
function start() {
  const host=acquireVsCodeApi();
  const byId=id=>document.getElementById(id);
  const el=(name,text,style)=>{
    const node=document.createElement(name);
    if(text) node.textContent=text;
    if(style) node.className=style;
    return node;
  };
  let rows=[],tab='Главное',limit=70;
  function show() {
    const query=byId('query').value;
    const list=byId('list');
    const selected=rows.filter(row=>(tab==='Все'||(tab==='Главное'?quick.includes(row.id):row.group===tab)) && matches(row,query));
    if (tab==='Главное') selected.sort((a,b)=>quick.indexOf(a.id)-quick.indexOf(b.id));
    byId('count').textContent=String(selected.length);
    for(const button of byId('tabs').children) button.setAttribute('aria-pressed',String(button.textContent===tab));
    const fragment=document.createDocumentFragment();
    for(const row of selected.slice(0,limit)){
      const details=el('details'), summary=el('summary'), name=el('div',row.title,'title');
      if(row.note) name.append(el('div',row.note,'note'));
      const sequence=el('div','','sequence');
      sequence.setAttribute('aria-label',row.keys);
      row.caps.forEach((chord,i)=>{
        if(i) sequence.append(el('span','→'));
        const keys=el('div','','keys');
        for(const key of chord) keys.append(el('kbd',key));
        sequence.append(keys);
      });
      summary.append(name,sequence);
      const info=el('div','','info');
      info.append(el('code',row.id),el('div',row.when?'Условие действия — '+row.when:'Действует без дополнительного условия.'));
      if (row.custom) info.append(el('div','Задано в настройках пользователя.'));
      details.append(summary,info);
      fragment.append(details);
    }
    if(!selected.length)fragment.append(el('div','Совпадений нет. Попробуйте другое слово или раздел «Все».','empty'));
    list.replaceChildren(fragment);
    byId('more').hidden=limit>=selected.length;
  }
  for(const label of ['Главное','Все','Сессии','Поиск','Редактор','Go и запуск','Терминал','Git','Интерфейс']){
    const b=el('button',label);
    b.onclick=()=>{tab=label;limit=70;show();scrollTo(0,0);};
    byId('tabs').append(b);
  }
  byId('more').onclick=()=>{limit+=100;show();};
  byId('edit').onclick=()=>host.postMessage({type:'settings'});
  byId('query').oninput=()=>{tab='Все';limit=70;show();scrollTo(0,0);};
  window.addEventListener('message',({data})=>{
    if(data?.type==='bindings' && Array.isArray(data.rows)){
      rows=data.rows.map(row=>describe({...row,english:row.title}));
      show();
    }else if(data?.type==='failure')byId('list').textContent='Не удалось получить сочетания этого окна.';
  });
  host.postMessage({type:'ready'});
}
if(typeof document!=='undefined')start();
if(typeof module!=='undefined')module.exports={matches,describe};
