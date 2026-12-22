const fs = require('node:fs/promises');
const {join} = require('node:path');
const exec = require('node:util').promisify(require('node:child_process').execFile);

// Accept a portable subset of Go module paths. Only the last component becomes a directory.
function validate(name) {
  if (!name || name.length > 255 || !name.split('/').every(part =>
      /^[A-Za-z0-9_][A-Za-z0-9._~-]*$/.test(part) && !part.endsWith('.'))) {
    return 'Укажите путь модуля, например example.org/order-service';
  }
}

async function create(parent, name) {
  if (validate(name)) throw new Error(validate(name));
  const folder = join(parent, name.split('/').pop());
  const env = {...process.env, GOWORK: 'off', GOTOOLCHAIN: 'local', GOPROXY: 'off', GOFLAGS: ''};
  const {stdout} = await exec('go', ['version'], {env, timeout: 5000});
  const sdk = /\bgo(1\.\d+)/.exec(stdout);
  if (!sdk) throw new Error('Go SDK не найден. Проверьте go version в терминале.');
  await fs.mkdir(folder); // Exclusive, including for existing empty folders and symlinks.
  try {
    await exec('go', ['mod','init',name], {cwd: folder, env, timeout: 8000});
    await fs.writeFile(join(folder, 'main.go'),
      'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello, Go!")\n}\n', {flag:'wx'});
  } catch (error) {
    await fs.rmdir(folder).catch(() => {}); // Never remove non-empty folders.
    throw error;
  }
  return folder;
}

exports.activate = context => {
  const {window,commands,Uri} = require('vscode');
  context.subscriptions.push(commands.registerCommand('goforge.newModule', async () => {
    const name = await window.showInputBox({title:'Новый модуль Go', prompt:'Путь модуля',
      placeHolder:'example.org/order-service', validateInput: validate});
    if (!name) return;
    const picked = await window.showOpenDialog({canSelectFiles:false, canSelectFolders:true,
      canSelectMany:false, title:'Выберите родительскую папку',openLabel:'Создать ' + name.split('/').pop()});
    if (!picked || !picked.length) return;
    try {
      if (picked[0].scheme !== 'file') throw new Error('Выберите локальную папку.');
      const folder = await create(picked[0].fsPath, name);
      await commands.executeCommand('vscode.openFolder',Uri.file(folder),{forceNewWindow:!!require('vscode').workspace.workspaceFolders, filesToOpen:[Uri.file(join(folder,'main.go'))]});
    } catch (error) {
      window.showErrorMessage(error.code === 'EEXIST' ? 'Папка с таким названием уже существует.' :
        'Не удалось создать модуль Go. ' + error.message);
    }
  }));
};
exports.create = create;
exports.validate = validate;
