'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomBytes}=require('node:crypto');

async function helpPage() {
  const read=file=>fs.readFile(path.join(__dirname,file),'utf8');
  const [html,palette,style,client]=await Promise.all(['shortcuts.html','palette.css','shortcuts.css','shortcuts-client.js'].map(read));
  return html.replaceAll('@@nonce@@',randomBytes(20).toString('hex'))
    .replace('@@style@@',()=>palette+'\n'+style).replace('@@client@@',()=>client);
}

function shortcuts(vscode,context) {
  const {window,commands}=vscode;
  let panel;
  const refresh=async current=>{
    try {
      const rows=await commands.executeCommand('_goforge.shortcuts.list');
      if (panel===current) await current.webview.postMessage({type:'bindings',rows});
    } catch { if(panel===current) void current.webview.postMessage({type:'failure'}); }
  };
  context.subscriptions.push({dispose:()=>panel?.dispose()});
  return async()=>{
    if (panel) {panel.reveal();return refresh(panel);}
    const html=await helpPage();
    if (panel) return panel.reveal();
    const current=panel=window.createWebviewPanel('goforge.shortcuts','Keyboard Shortcuts',vscode.ViewColumn.Active,
      {enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[]});
    const message=current.webview.onDidReceiveMessage(data=>{
      if (current!==panel) return;
      if (data?.type==='ready') void refresh(current);
      if (data?.type==='settings') void commands.executeCommand('workbench.action.openGlobalKeybindings');
    });
    const visible=current.onDidChangeViewState(()=>{if (current.active) void refresh(current);});
    current.onDidDispose(()=>{message.dispose();visible.dispose();panel=undefined;});
    current.webview.html=html;
  };
}
module.exports={helpPage,shortcuts};
