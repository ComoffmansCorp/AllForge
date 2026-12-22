const {start}=require('./runner');

class Terminals {
  constructor(vscode,changed) {
    this.vscode=vscode;
    this.changed=changed;
    this.sessions=new Map();
    this.waiting=new Map();
    this.events=vscode.window.onDidCloseTerminal(term=>{
      const task=this.sessions.get(term);
      if(!task)return;
      this.sessions.delete(term);
      this.waiting.get(term)?.reject(Error('Терминал закрыт до передачи результата.'));
      this.changed();
    });
  }
  open(space,parent,name){
    const term=this.vscode.window.createTerminal({name:name||space.label,cwd:space.cwd,
      ...(parent?{location:{parentTerminal:parent}}:{})});
    this.sessions.set(term,{space:space.id});
    term.show();
    this.changed();
    return term;
  }
  async run(t,cwd,prompt,append,signal) {
    const name=t.provider+' · '+t.prompt.trim().split('\n')[0].slice(0,30);
    if(t.provider==='terminal') {
      const term=this.open({id:t.space,cwd},null,name);
      this.sessions.set(term,{space:t.space,id:t.id});
      append('Запустите любой CLI в терминале. Скопируйте задание и вставьте его в агент. Нажмите «Завершить», чтобы передать результат.');
      try {
        return await new Promise((resolve,reject)=>{
          this.waiting.set(term,{resolve,reject,prompt});
          signal.addEventListener('abort',()=>reject(Error('Задача отвязана. Терминал продолжает работать.')),{once:true});
        });
      } finally {
        this.waiting.delete(term);
        this.changed();
      }
    }
    // Batch providers also have a terminal. Their output is streamed to the PTY and the task card.
    const emitter=new this.vscode.EventEmitter();
    let term;
    try {
      return await new Promise((resolve,reject)=>{
        const pty={
          onDidWrite:emitter.event,
          open:()=>{
            if(signal.aborted)return reject(Error('Остановлено'));
            start(t,cwd,prompt,text=>{
              emitter.fire(text.replace(/\r?\n/g,'\r\n'));append(text);
            },signal).then(resolve,reject);
          },
          close:()=>this.stop(t.id),
          handleInput:s=>{if(s.includes('\x03'))this.stop(t.id);}
        };
        term=this.vscode.window.createTerminal({name,pty});
        this.sessions.set(term,{space:t.space,id:t.id});
        term.show();this.changed();
      });
    } finally {
      emitter.fire('\r\n[Задача завершена]\r\n');
      emitter.dispose();
    }
  }
  dispose(){
    this.events.dispose();
    for(const entry of this.waiting.values())entry.reject(Error('Окно закрыто.'));
  }
}
module.exports={Terminals};
