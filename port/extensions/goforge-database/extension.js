const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {randomBytes} = require('node:crypto');
const {profile,probe} = require('./connection');

function page() {
  const read = file => readFileSync(join(__dirname,file),'utf8');
  const nonce = randomBytes(20).toString('hex');
  return read('page.html').replaceAll('@@nonce@@',nonce)
    .replace('@@style@@',()=>read('palette.css')+'\n'+read('style.css'))
    .replace('@@client@@',()=>read('client.js'));
}

function activate(context) {
  const {window,workspace,commands,ViewColumn} = require('vscode');
  let panel;
  const store = context.workspaceState;
  const key = 'sources.v1';
  const open = async () => {
    if (panel) { panel.reveal(); return; }
    const current = window.createWebviewPanel('goforge.database','Источники данных и драйверы',
      ViewColumn.Active,{enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[]});
    panel = current;
    let testing = false;
    const send = msg => { if (panel === current) return current.webview.postMessage(msg); };
    const handler = current.webview.onDidReceiveMessage(async message => {
      const {type,id} = message || {};
      try {
        if (type === 'ready') {
          const sources = store.get(key,[]).flatMap(item=>{
            try {return [profile(item)];} catch {return [];}
          });
          return send({type:'init',sources,trusted:workspace.isTrusted});
        }
        if (type === 'close') return current.dispose();
        if (type === 'save') {
          if (!Array.isArray(message.sources) || message.sources.length>100) throw Error('Можно добавить до 100 источников.');
          const sources = message.sources.map(profile);
          await store.update(key,sources);
          if (message.close) return current.dispose();
          return send({type:'saved',id});
        }
        if (type === 'browse') {
          const result = await window.showOpenDialog({canSelectMany:false,canSelectFiles:true,
            canSelectFolders:false,title:'Выбрать базу SQLite',openLabel:'Выбрать базу'});
          if (result?.[0]?.scheme === 'file') return send({type:'file',id,file:result[0].fsPath});
        }
        if (type === 'probe') {
          if (!workspace.isTrusted) throw Error('Для проверки требуется доверенный проект.');
          if (testing) throw Error('Дождитесь окончания проверки подключения.');
          testing = true;
          try { return send({type:'result',id,result:await probe(message.source)}); }
          finally {testing=false;}
        }
      } catch (e) {
        const error = type === 'save' && e.code ? 'Не удалось сохранить источники данных.' : e.message;
        send({type:'error',id,error});
      }
    });
    current.onDidDispose(()=>{handler.dispose(); if(panel===current) panel=undefined;});
    current.webview.html = page();
  };
  context.subscriptions.push(commands.registerCommand('goforge.database.open',open),
    {dispose:()=>panel?.dispose()});
}
module.exports = {activate,page};
