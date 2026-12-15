const path = require('node:path');
const fs = require('node:fs/promises');
const {randomUUID} = require('node:crypto');

function line(text, limit, field) {
  if (typeof text !== 'string' || !text.trim() || text.length > limit || /[\x00-\x1f\x7f]/.test(text))
    throw Error('Enter a single line for '+field+' (up to '+limit+' characters).');
  return text.trim();
}
function normalize(input, roots, id = randomUUID()) {
  if (!roots.includes(input.root)) throw Error('Choose a project folder.');
  const cwd = line(input.cwd || '.', 1024, 'working directory');
  if (path.isAbsolute(cwd) || cwd.split(path.sep).includes('..')) throw Error('Use a folder inside this project.');
  return {id, root:input.root, cwd:path.normalize(cwd), name:line(input.name,80,'name'), command:line(input.command,4096,'command')};
}
async function directory(config) {
  const root = await fs.realpath(config.root);
  const target = await fs.realpath(path.join(root, config.cwd)).catch(()=>null);
  if (!target || !(await fs.stat(target)).isDirectory()) throw Error('Working directory not found.');
  const relative = path.relative(root,target);
  if (relative.split(path.sep)[0] === '..' || path.isAbsolute(relative)) throw Error('Working directory is outside this project.');
  return target;
}

// Seeds are fixed Go commands, never shell text obtained from repository files.
async function defaults(roots) {
  const result = [];
  for (const root of roots) {
    const has = file => fs.stat(path.join(root,file)).then(s=>s.isFile(),()=>false);
    if (!await has('go.mod')) continue;
    const add = (name,command) => result.push(normalize({name,command,root}, roots));
    for (const dir of ['.','./cmd','./cmd/service']) {
      if (await has(dir+'/main.go')) { add('Local service','go run '+dir); break; }
    }
    add('Unit tests','go test ./...');
    add('Build packages','go build ./...');
    if (await has('compose.yaml') || await has('compose.yml') || await has('docker-compose.yml') || await has('docker-compose.yaml'))
      add('Docker environment','docker compose up');
  }
  return result;
}
async function launch(vscode, config) {
  const {workspace,window} = vscode;
  if (!workspace.isTrusted) throw Error('Trust this project before running terminal commands.');
  const roots = (workspace.workspaceFolders||[]).filter(f=>f.uri.scheme==='file').map(f=>f.uri.fsPath);
  const checked = normalize(config, roots, config.id);
  const cwd = await directory(checked);
  const terminal = window.createTerminal({name:checked.name,cwd});
  terminal.show();
  terminal.sendText(checked.command,true);
  return terminal;
}
module.exports = {normalize,directory,defaults,launch};
