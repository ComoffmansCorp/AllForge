const {join, isAbsolute} = require('node:path');
const {isIP} = require('node:net');
const {execFile} = require('node:child_process');

const field = (x, max = 256) => typeof x === 'string' ? x.trim().slice(0,max) : '';
// Allow-list fields at both persistence and restore. A password may only travel to a probe.
function profile(value) {
  const name = field(value.name, 90);
  const driver = value.driver;
  if (!name || !['postgres','mysql','sqlite','redis','clickhouse'].includes(driver)) throw Error('Введите название и выберите драйвер.');
  const source = {name,driver,comment:field(value.comment,300)};
  if (driver === 'sqlite') {
    const file = field(value.file,4096);
    if (!isAbsolute(file)) throw Error('Выберите существующий файл SQLite.');
    return {...source,file};
  }
  const host = field(value.host);
  const port = Number(value.port);
  const user = field(value.user);
  const database = field(value.database);
  if (!isIP(host) && !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(host)) throw Error('Введите имя узла или IP-адрес без URL.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Укажите порт от 1 до 65535.');
  if (driver === 'redis') {
    if (!/^(0|[1-9][0-9]{0,8})$/.test(database)) throw Error('Укажите неотрицательный индекс базы Redis, например 0.');
    source.previewKeys=value.previewKeys===true;
  }
  if (driver === 'clickhouse' && user.includes(':')) throw Error('В имени пользователя HTTP нельзя использовать двоеточие.');
  if ((!user && driver !== 'redis') || !database) throw Error('Введите имя пользователя и базы данных.');
  if ([user,database].some(s => /[\x00-\x1f]/.test(s))) throw Error('Неверное имя базы или пользователя.');
  const timeout = Number(value.timeout);
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 30) throw Error('Укажите время ожидания от 1 до 30 секунд.');
  return {...source,host,port,user,database,timeout,tls:value.tls!==false};
}

function probe(input) {
  const source = profile(input);
  const password = typeof input.password === 'string' ? input.password : '';
  return new Promise(resolve => {
    // Use the packaged runtime in a separate process. Never inherit a project's .env,
    // database URL, password, Bun preload or proxy. A stalled driver cannot block the host.
    const child = execFile(process.execPath, ['--no-env-file',join(__dirname,'driver.js')], {
      env:{}, cwd:__dirname, timeout:((source.timeout || 5)+2)*1000, killSignal:'SIGKILL',
      maxBuffer:2*1024*1024
    }, (err,output) => {
      if (!err) {
        try { return resolve(JSON.parse(output)); } catch {}
      }
      resolve({error:err?.killed ? 'Время подключения истекло.' : 'Драйвер базы данных не завершил операцию.'});
    });
    child.stdin.on('error', () => {}); // An early exit is reported by execFile.
    child.stdin.end(JSON.stringify({...source,password}));
  });
}

module.exports = {profile,probe};
