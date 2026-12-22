import {test,expect} from 'bun:test';
import {catalog,touch,sections,label} from '../../extensions/goforge-projects/catalog.js';
test('recent order switches between folders without losing aliases and pins',()=>{
  let list=catalog([{path:'/go/svc',pinned:true,alias:'Orders'},{path:'/clients/svc'},{path:'relative'}]);
  list=touch(list,'/clients/svc/');
  expect(list.map(p=>p.path)).toEqual(['/clients/svc','/go/svc']);
  list=touch(list,'/go/../go/svc');
  expect(list).toHaveLength(2);
  expect(sections(list).map(s=>s.group)).toEqual(['Закреплённые','Недавние']);
  expect(label(list[0])).toBe('Orders');
  expect(label({path:'/home/backend.code-workspace'})).toBe('backend');
});
test('recent list is bounded and keeps pinned folders',()=>{
  let list=touch([],'/pinned',true);
  for(let n=0;n<40;n++) list=touch(list,'/folder-'+n);
  expect(list).toHaveLength(25);
  expect(list[0].path).toBe('/folder-39');
  expect(list.at(-1).path).toBe('/pinned');
  expect(sections([])).toEqual([]);
});
