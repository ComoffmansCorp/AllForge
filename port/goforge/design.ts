// Dark Graphite. Generate the VS Code theme and original SVG assets from one palette.
// Run with bun port/goforge/design.ts or append --check in CI.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { presets } from './presets';

const palette = {
  editor: '#17191C', sidebar: '#1D1F23', toolbar: '#1D1F23', terminal: '#17191C',
  raised: '#292C31', border: '#2B2E32', accent: '#80C5C6', text: '#D8DADD',
  secondary: '#A1A7AF', muted: '#777F89', selection: '#2D363B', active: '#20252A',
  success: '#88BF9B', warning: '#E4B96C', error: '#E78B8B', keyword: '#C3A8D9',
  string: '#A5CC9A', function: '#86C6CC', comment: '#79958D', type: '#9ABFD8',
  overlay: '#232529', edge: '#40454B', chosen: '#335F65', light: '#FAFAFA',
  transparent: '#00000000'
};
type Token = keyof typeof palette;
type Palette = typeof palette;
function theme(name:string, type:'light'|'dark', palette: Palette) {
  const colors: Record<string, string> = {};
  function bind(token: Token, keys: string, alpha = '') {
    for (const key of keys.trim().split(/\s+/)) {
      if (key in colors) throw Error('Repeated theme key ' + key);
      colors[key] = palette[token] + alpha;
    }
  }
  bind('editor','editor.background editorGutter.background editorGroup.emptyBackground tab.activeBackground modernEditorTab.activeBackground tab.unfocusedActiveBackground breadcrumb.background');
  bind('sidebar','sideBar.background sideBarSectionHeader.background activityBar.background modernActivityBar.background modernActivityBar.inactiveBackground tab.inactiveBackground tab.unfocusedInactiveBackground editorGroupHeader.tabsBackground editorGroupHeader.connectedTabsBackground panel.background panelSectionHeader.background');
  bind('toolbar','titleBar.activeBackground titleBar.inactiveBackground statusBar.background statusBar.noFolderBackground surface.background');
  bind('terminal','terminal.background');
  bind('raised','editorWidget.background editorHoverWidget.background editorSuggestWidget.background notifications.background dropdown.background toolbar.hoverBackground list.hoverBackground modernActivityBarItem.hoverBackground tab.hoverBackground button.secondaryBackground');
  bind('border','titleBar.border surface.border sideBar.border statusBar.border statusBar.noFolderBorder activityBar.border modernActivityBar.border panel.border panelSection.border editorGroup.border editorGroupHeader.tabsBorder tab.border sideBarSectionHeader.border input.border commandCenter.border commandCenter.inactiveBorder dropdown.border editorWidget.border editorHoverWidget.border menu.border editorIndentGuide.background1 terminal.border');
  bind('accent','activityBar.foreground activityBar.activeBorder modernActivityBarItem.activeForeground modernActivityBarItem.hoverForeground tab.activeBorderTop tab.unfocusedActiveBorderTop panelTitle.activeBorder textLink.foreground button.background commandCenter.activeBorder editorCursor.foreground terminalCursor.foreground progressBar.background list.highlightForeground activityBarBadge.background badge.background debugIcon.startForeground gitDecoration.modifiedResourceForeground');
  bind('text','foreground editor.foreground terminal.foreground titleBar.activeForeground tab.activeForeground sideBarTitle.foreground sideBar.foreground editorLineNumber.activeForeground panelTitle.activeForeground input.foreground dropdown.foreground commandCenter.foreground list.activeSelectionForeground list.inactiveSelectionForeground button.secondaryForeground');
  bind('secondary','descriptionForeground icon.foreground titleBar.inactiveForeground tab.inactiveForeground tab.unfocusedInactiveForeground statusBar.foreground statusBar.noFolderForeground sideBarSectionHeader.foreground panelTitle.inactiveForeground activityBar.inactiveForeground breadcrumb.foreground');
  bind('muted','editorLineNumber.foreground editorWhitespace.foreground disabledForeground gitDecoration.ignoredResourceForeground');
  bind('selection','list.activeSelectionBackground list.inactiveSelectionBackground editorSuggestWidget.selectedBackground editor.selectionBackground terminal.selectionBackground menu.selectionBackground');
  bind('accent','editor.inactiveSelectionBackground editor.selectionHighlightBackground', '25');
  bind('active','editor.lineHighlightBackground');
  bind('transparent','tab.divider modernActivityBarItem.activeBackground editor.lineHighlightBorder');
  bind('success','gitDecoration.renamedResourceForeground testing.iconPassed gitDecoration.addedResourceForeground gitDecoration.untrackedResourceForeground editorGutter.addedBackground terminal.ansiGreen debugIcon.continueForeground');
  bind('warning','editorWarning.foreground problemsWarningIcon.foreground terminal.ansiYellow');
  bind('error','errorForeground editorError.foreground problemsErrorIcon.foreground testing.iconFailed debugIcon.stopForeground gitDecoration.deletedResourceForeground editorGutter.deletedBackground terminal.ansiRed');
  bind('function','terminal.ansiCyan editorGutter.modifiedBackground');
  bind('keyword','terminal.ansiMagenta');
  for (const [kind, token] of [['added','success'],['modified','accent'],['deleted','error']] as const) {
    bind(token,'goforge.live.'+kind+'.flash','38');
    bind(token,'goforge.live.'+kind+'.soft','19');
  }
  bind('type','terminal.ansiBlue');
  bind('overlay','quickInput.background menu.background notificationsHeader.background peekViewTitle.background');
  bind('edge','goforge.overlay.border widget.border settings.textInputBorder settings.dropdownBorder pickerGroup.border checkbox.border editorSuggestWidget.border');
  bind('chosen','goforge.session.selection quickInputList.focusBackground');
  bind('function','button.hoverBackground');
  bind('light','quickInputList.focusForeground quickInputList.focusIconForeground quickInput.foreground menu.selectionForeground');
  bind('accent','focusBorder inputOption.activeBorder pickerGroup.foreground quickInputList.focusHighlightForeground settings.modifiedItemIndicator settings.headerForeground settings.focusedRowBorder list.focusHighlightForeground editorLink.activeForeground peekView.border terminal.ansiBrightCyan terminal.tab.activeBorder welcomePage.progress.foreground');
  bind('raised','input.background settings.textInputBackground settings.dropdownBackground settings.checkboxBackground checkbox.background commandCenter.background welcomePage.tileHoverBackground keybindingLabel.background');
  bind('sidebar','settings.editorBackground welcomePage.tileBackground peekViewResult.background editorOverviewRuler.background');
  bind('editor','button.foreground badge.foreground activityBarBadge.foreground settings.focusedRowBackground peekViewEditor.background peekViewEditorGutter.background');
  bind('text','settings.textInputForeground settings.dropdownForeground settings.checkboxForeground menu.foreground quickInputTitle.foreground keybindingLabel.foreground notifications.foreground editorSuggestWidget.foreground');
  bind('secondary','input.placeholderForeground pickerGroup.description settings.headerHoverForeground editorCodeLens.foreground');
  bind('selection','inputOption.activeBackground list.focusBackground settings.rowHoverBackground peekViewResult.selectionBackground toolbar.activeBackground');
  bind('border','settings.headerBorder keybindingLabel.border notifications.border dropdown.listBackground tree.indentGuidesStroke');
  bind('success','diffEditor.insertedLineBackground','18');
  bind('error','diffEditor.removedLineBackground','19');
  bind('accent','editor.wordHighlightBackground editor.wordHighlightStrongBackground','28');
  bind('toolbar','widget.shadow','99');
  if (type==='light') {
    // Dark text on pale neutral surfaces. Use white only on the saturated
    // command buttons and focused Quick Pick rows.
    for (const key of ['button.foreground','badge.foreground','activityBarBadge.foreground',
        'quickInputList.focusForeground','quickInputList.focusIconForeground']) colors[key]='#FFFFFF';
    colors['quickInput.foreground']=palette.text;
    colors['menu.selectionForeground']=palette.text;
    colors['quickInputList.focusHighlightForeground']='#FFF1AB';
    colors['button.hoverBackground']=palette.chosen;
    colors['widget.shadow']='#10182024';
  }
  const scopes: [Token, string, string?][] = [
    ['text','variable,variable.parameter,meta.definition.variable,punctuation,source.go'],
    ['keyword','keyword,storage,storage.type,storage.modifier,constant.language,support.type.builtin.go'],
    ['string','string,constant.other.placeholder'],
    ['comment','comment,punctuation.definition.comment','italic'],
    ['type','entity.name.type,support.type,entity.name.namespace,entity.name.struct,entity.name.interface'],
    ['function','entity.name.function,support.function,variable.function,entity.name.function.member'],
    ['warning','constant.numeric,constant.character.escape'],
    ['accent','keyword.operator.assignment,keyword.operator.comparison']
  ];
  return {
    name, type, colors, semanticHighlighting: true,
    tokenColors: scopes.map(([key, scope, fontStyle]) => ({scope:scope.split(','),settings:{foreground:palette[key],fontStyle}})),
    semanticTokenColors:{function:palette.function,method:palette.function,keyword:palette.keyword,
      type:palette.type,interface:palette.type,struct:palette.type,number:palette.warning,
      string:palette.string,comment:{foreground:palette.comment,italic:true}}
  };
}
function emit(path: string, data: unknown) {
  const file = join(import.meta.dir, path);
  const bytes = (typeof data === 'string' ? data : JSON.stringify(data,null,2)) + '\n';
  if (!process.argv.includes('--check')) writeFileSync(file, bytes);
  else if (readFileSync(file,'utf8') !== bytes) throw Error('Regenerate ' + file);
}
const extension = '../extensions/goforge-graphite/';
emit(extension+'graphite.json',theme('Dark Graphite','dark',palette));
const uiKeys=['editor','sidebar','toolbar','terminal','raised','border','accent','text','secondary','muted','selection','active','overlay','edge','chosen'] as const;
const syntaxKeys=['success','warning','error','keyword','string','function','comment','type'] as const;
for (const preset of presets) {
  const values={...palette};
  uiKeys.forEach((name,i)=>values[name]='#'+preset.ui[i]);
  syntaxKeys.forEach((name,i)=>values[name]='#'+preset.syntax[i]);
  emit(extension+preset.file+'.json',theme(preset.name,preset.type,values));
}
// Webviews receive these standard CSS variables from the host, including
// live preview and user overrides. Graphite is only a fallback.
const variables:Partial<Record<Token,string>>={
  editor:'editor.background',sidebar:'sideBar.background',toolbar:'titleBar.activeBackground',
  terminal:'terminal.background',raised:'input.background',border:'panel.border',accent:'textLink.foreground',
  text:'editor.foreground',secondary:'descriptionForeground',muted:'editorLineNumber.foreground',
  active:'editor.lineHighlightBackground',selection:'list.inactiveSelectionBackground',
  success:'testing.iconPassed',warning:'editorWarning.foreground',error:'errorForeground',overlay:'quickInput.background',
  edge:'widget.border',chosen:'focusBorder',function:'terminal.ansiCyan',type:'terminal.ansiBlue'
};
const styles=Object.entries(palette).map(([k,v])=>{
  const id=variables[k as Token];
  return '  --gf-'+k+': '+(id?'var(--vscode-'+id.replaceAll('.','-')+', '+v+')':v)+';';
});
for (const name of ['goforge-database','goforge-run']) emit('../extensions/'+name+'/palette.css',
  ':root {\n'+styles.join('\n')+'\n}\nbody.vscode-light,body.vscode-high-contrast-light{color-scheme:light}\nbody.vscode-dark,body.vscode-high-contrast{color-scheme:dark}');
const icons: Record<string, {iconPath: string}> = {};
function icon(id: string, body: string, color: Token = 'secondary', width = 1.4) {
  const light={...palette,accent:'#146795',success:'#247345',secondary:'#636F7C',type:'#126693',warning:'#9A5409',keyword:'#744E9B'};
  for (const [suffix,tones] of [['',palette],['-light',light]] as const) {
  const iconPath = './icons/'+id+suffix+'.svg';
  icons[id+suffix] = {iconPath};
  emit(extension+iconPath, '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="'+tones[color]+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>');
  }
}
const go = '<path d="M6.9 5.8a3.3 3.3 0 1 0 .1 4V8.1H4.4"/><circle cx="11.7" cy="8" r="3.1"/>';
icon('go',go,'accent',1.65);
icon('go-test',go,'success',1.65);
icon('file','<path d="M3 1.5h6l4 4v9H3zM9 2v4h4M5.5 9h5m-5 2.5h4"/>');
icon('folder','<path d="M1 4q0-1 1-1h4l1.5 1.7H14q1 0 1 1V12q0 1-1 1H2q-1 0-1-1Z"/>');
icon('open','<path d="M1 12V4q0-1 1-1h4l1.5 1.7H13v2M1 13l2-6h12l-2 6Z"/>');
icon('sql','<ellipse cx="8" cy="4" rx="5.5" ry="2.2"/><path d="M2.5 4v8a5.5 2.2 0 0 0 11 0V4M2.5 8a5.5 2.2 0 0 0 11 0"/>','type');
icon('json','<path d="M6 2Q4 2 4 4v2q0 2-2 2 2 0 2 2v2q0 2 2 2m4-12q2 0 2 2v2q0 2 2 2-2 0-2 2v2q0 2-2 2"/>','warning');
icon('yaml','<path d="M2 3h7M5 8h8M8 13h6M2 8h.1M5 13h.1"/>','keyword',1.8);
icon('proto','<path d="M8 5v3M4 10V8h8v2M6 2h4v3H6zM2 10h4v4H2zm8 0h4v4h-4z"/>','keyword');
icon('docker','<path d="M1 9h11l3-2q-1 6-8 6-5 0-6-4ZM3 6h1m2 0h1m2 0h1M6 3h1m2 0h1"/>','type',1.7);
icon('make','<path d="M2 13V3l6 7 6-7v10"/>','secondary',1.8);
emit(extension+'files.json',{iconDefinitions:icons,
  light:{file:'file-light',folder:'folder-light',folderExpanded:'open-light',
    fileExtensions:{go:'go-light',sql:'sql-light',yaml:'yaml-light',yml:'yaml-light',json:'json-light',jsonc:'json-light',proto:'proto-light'},
    fileNames:{dockerfile:'docker-light',makefile:'make-light','go.mod':'file-light','go.sum':'file-light'},
    languageIds:{go:'go-light',dockerfile:'docker-light',makefile:'make-light'}},
  file:'file',folder:'folder',folderExpanded:'open',
  fileExtensions:{go:'go',sql:'sql',yaml:'yaml',yml:'yaml',json:'json',jsonc:'json',proto:'proto'},
  fileNames:{dockerfile:'docker',makefile:'make','go.mod':'file','go.sum':'file'},
  languageIds:{go:'go',dockerfile:'docker',makefile:'make'}});
const mark = '<path d="M5 40 22 7Q24 3 26 7L43 40M17 33 31 33" fill="none" stroke="currentColor" stroke-width="6.8" stroke-linecap="round" stroke-linejoin="round"/>';
emit('../../native/crates/app/src/workbench/letterpress.svg','<!-- Modified by GoForge contributors. See NOTICE.txt for attribution. -->\n<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">'+mark+'</svg>');
emit('goforge.svg','<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 60 60"><rect x="4" y="4" width="52" height="52" rx="12" fill="'+palette.editor+'"/><g transform="translate(11 11) scale(.8)">'+mark.replace('currentColor',palette.accent)+'</g></svg>');
// Alternate Dock appearances retain the stock window.appIcon setting.
for (const [file,background,foreground] of [
  ['AppIcon-Default','toolbar','accent'],['AppIcon-Dark','editor','accent'],
  ['AppIconBars-Default','accent','editor'],['AppIconBars-Dark','selection','function'],
  ['AppIconBarsCream-Default','text','editor'],['AppIconBarsCream-Dark','terminal','text']
] as const) {
  const shape = readFileSync(join(import.meta.dir,'goforge.svg'),'utf8').trim();
  emit('icons/'+file+'.svg',shape.replace(palette.editor,palette[background]).replace('stroke="'+palette.accent+'"','stroke="'+palette[foreground]+'"'));
}
