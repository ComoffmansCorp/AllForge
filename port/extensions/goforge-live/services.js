'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');

function contains(root,file) {
  const relative=path.relative(root,file);
  return !path.isAbsolute(relative) && relative.split(path.sep)[0]!=='..';
}

async function regular(file) {
  try {return (await fs.lstat(file)).isFile();} catch {return false;}
}

// No go list, subprocesses or module downloads. Resolve only the changed path.
// The directory is the ID, even when two checkouts declare the same module.
async function serviceFor(root,file) {
  if (!contains(root,file)) return;
  for (let dir=path.dirname(file);dir!==root && contains(root,dir);dir=path.dirname(dir)) {
    if (await regular(path.join(dir,'go.mod'))) return dir;
  }
  return root;
}

async function goFolder(folder) {
  return await regular(path.join(folder,'go.mod')) || await regular(path.join(folder,'go.work'));
}

// Use the shortest unambiguous directory suffix, e.g. east/api and west/api.
function serviceLabels(roots) {
  const result=new Map();
  const folders=[...new Set(roots)];
  for (const root of folders) {
    let name=path.basename(root);
    let parent=path.dirname(root);
    while (parent!==path.dirname(parent) && folders.some(f=>f!==root && f.endsWith(path.sep+name))) {
      name=path.join(path.basename(parent),name);
      parent=path.dirname(parent);
    }
    result.set(root,name||root);
  }
  return result;
}

function groups(rows,scope) {
  const byService=new Map();
  for (const entry of rows) {
    if (scope && entry.service!==scope) continue;
    if (!byService.has(entry.service)) byService.set(entry.service,[]);
    byService.get(entry.service).push(entry);
  }
  return byService;
}

module.exports={contains,goFolder,serviceFor,serviceLabels,groups};
