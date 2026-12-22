import {test,expect} from 'bun:test';
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';

const root=join(import.meta.dir,'../../extensions/goforge-graphite');
const read=f=>JSON.parse(readFileSync(join(root,f),'utf8'));
const manifest=read('package.json').contributes;
const luminance=color=>color.slice(1).match(/../g).slice(0,3).reduce((sum,pair,i)=>{
  const c=parseInt(pair,16)/255;
  return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
},.05);
function contrast(fg,bg) {
  const a=luminance(fg),b=luminance(bg);
  return Math.max(a/b,b/a);
}
test('preferred theme remains Graphite, with light and dark file icon associations',()=>{
  expect(manifest.configurationDefaults['workbench.colorTheme']).toBe('Dark Graphite');
  expect(manifest.themes.length).toBe(7);
  const icons=read('files.json');
  for(const id of Object.keys(icons.iconDefinitions))
    expect(existsSync(join(root,icons.iconDefinitions[id].iconPath))).toBe(true);
  for(const key of Object.keys(icons.fileExtensions))expect(icons.light.fileExtensions[key]).toBe(icons.fileExtensions[key]+'-light');
});
for(const {id,label,path,uiTheme} of manifest.themes) test('readable workbench and Go syntax in '+id,()=>{
  const doc=read(path);
  const c=doc.colors;
  expect(doc.type).toBe(uiTheme==='vs'?'light':'dark');
  expect(doc.name).toBe(label);
  for(const [text,surface] of [
    ['editor.foreground','editor.background'],['descriptionForeground','sideBar.background'],
    ['textLink.foreground','sideBar.background'],['quickInputList.focusForeground','quickInputList.focusBackground'],
    ['button.foreground','button.background'],['list.activeSelectionForeground','list.activeSelectionBackground']
  ]) expect(contrast(c[text],c[surface])).toBeGreaterThanOrEqual(4.5);
  for (const token of doc.tokenColors)
    expect(contrast(token.settings.foreground,c['editor.background'])).toBeGreaterThanOrEqual(4.5);
});
