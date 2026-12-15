'use strict';
const {MARK_MS}=require('./activity');

// Fade the line background while retaining the overview marker for five minutes.
// A MarkdownString's appendText keeps external source inert, including command links.
function decorations(vscode,context) {
  const {window,ThemeColor,MarkdownString,Range,OverviewRulerLane}=vscode;
  const styles=new Map();
  const states=new WeakMap();
  const colors={added:'testing.iconPassed',modified:'textLink.foreground',deleted:'errorForeground'};
  for (const [kind,color] of Object.entries(colors)) {
    const phases=['flash','soft','quiet'];
    for (const phase of phases) {
      const type=window.createTextEditorDecorationType({
        isWholeLine:true,overviewRulerLane:OverviewRulerLane.Left,overviewRulerColor:new ThemeColor(color),
        backgroundColor:phase==='quiet'?undefined:new ThemeColor('goforge.live.'+kind+'.'+phase)
      });
      styles.set(kind+phase,type);
      context.subscriptions.push(type);
    }
  }
  return function paint(editor,entry,now) {
    const doc=editor.document;
    const age=entry ? now-entry.time : Infinity;
    const phase=age<1250?'flash':age<10500?'soft':'quiet';
    const current=entry && age<MARK_MS && !doc.isDirty && doc.uri.scheme==='file' && entry.after!==null;
    const key=current?entry.id+'-'+phase+'-'+doc.version:'';
    const old=states.get(editor);
    if ((old?.key||'')===key) return;
    if (old) for (const type of old.types) editor.setDecorations(type,[]);
    states.delete(editor);
    if (!current || doc.getText().replaceAll('\r\n','\n')!==entry.after) return;
    const updates=new Map();
    for (const change of entry.changes) {
      if (change.end>=doc.lineCount) continue;
      const type=styles.get(change.kind+phase);
      const range=new Range(change.start,0,change.end,doc.lineAt(change.end).text.length);
      const hoverMessage=new MarkdownString();
      hoverMessage.appendText('Live Changes   +'+change.add+'  −'+change.del+'   ·   '+new Date(entry.time).toLocaleTimeString());
      if (change.del) {
        hoverMessage.appendText('\n\nPrevious text\n'+(change.removed||'(empty line)'));
        if (change.del>8||change.removed.length===700) hoverMessage.appendText('\n…');
      }
      const option={range,hoverMessage};
      if (change.kind==='deleted' && phase!=='quiet') {
        option.renderOptions={after:{contentText:'   −'+change.del+' deleted',color:new ThemeColor(colors.deleted),fontStyle:'italic'}};
      }
      if (!updates.has(type)) updates.set(type,[]);
      updates.get(type).push(option);
    }
    for (const [type,options] of updates) editor.setDecorations(type,options);
    states.set(editor,{key,types:[...updates.keys()]});
  };
}
module.exports={decorations};
