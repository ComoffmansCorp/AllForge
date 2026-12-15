import {test, expect} from 'bun:test';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {create,validate} from '../../extensions/goforge-go/extension.js';

test('a new module builds and cannot overwrite a project', async () => {
  for (const bad of ['','.', '..', '../svc','/service','example.org/.','-v','one/two/../main']) {
    expect(validate(bad)).toBeTruthy();
  }
  const parent = await mkdtemp(join(tmpdir(),'forge-module-'));
  try {
    const folder = await create(parent,'example.org/hello');
    expect(await readFile(join(folder,'go.mod'),'utf8')).toStartWith('module example.org/hello');
    const result = Bun.spawnSync(['go','run','.'],{cwd:folder, env:{...process.env,GOWORK:'off',GOTOOLCHAIN:'local',GOPROXY:'off'}});
    expect(result.exitCode, result.stderr.toString()).toBe(0);
    expect(result.stdout.toString().trim()).toBe('Hello, Go!');
    await expect(create(parent,'example.org/hello')).rejects.toThrow();
  } finally {await rm(parent,{recursive:true});}
}, 120_000); // A cold Go cache compiles the standard library on the first run.
