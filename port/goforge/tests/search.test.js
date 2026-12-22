import {test, expect} from 'bun:test';
import {parse,rank,symbols,textMatches} from '../../extensions/goforge-run/search.js';
import {excerpt} from '../../extensions/goforge-run/preview.js';
import {mkdtemp,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('paths, abbreviated names, extensions and explicit line/column',()=>{
  const files=[
    {label:'user.go',detail:'internal/user.go'},
    {label:'user_service_test.go',detail:'pkg/user_service_test.go'},
    {label:'user.json',detail:'user.json'},
  ];
  expect(rank(files,'ust')[0]).toBe(files[1]);
  expect(rank(files,'user internal')[0]).toBe(files[0]);
  expect(rank(files,'user.go')[0]).toBe(files[0]);
  expect(rank(files,'*.go')).toHaveLength(2);
  expect(rank(files,'*_test.go')).toEqual([files[1]]);
  expect(parse('/ user.go:18:5')).toEqual({mode:'files',q:'user.go',line:17,column:4});
  expect(parse('? error:18')).toEqual({mode:'text',q:'error:18'});
  expect(parse('User','types')).toEqual({mode:'types',q:'User'});
  expect(parse('! mock').mode).toBe('run');
});
test('workspace symbols ignore matches in module prefixes and prioritize declarations over tests',async()=>{
  const K={Struct:22,Interface:10,Method:5,Function:11};
  const location={uri:{toString:()=>'/module/user.go'},range:{start:{line:17}}};
  const rows=[['TestGetUser',11],['org/getuser/pkg.User',22],['UserService.GetUser',5],['UserReader',10]];
  const vscode={commands:{executeCommand:async()=>rows.map(([name,kind])=>({name,kind,location}))},
    window:{},SymbolKind:K,workspace:{getWorkspaceFolder:()=>true,asRelativePath:()=>'pkg/user.go'}};
  const results=await symbols(vscode,'GetUser');
  expect(results.map(x=>x.label)).toEqual(['GetUser','TestGetUser']);
  expect(results[0].detail).toBe('pkg/user.go:18');
  expect((await symbols(vscode,'User',true)).map(x=>x.label)).toEqual(['User','UserReader']);
  expect((await symbols(vscode,'GU')).map(x=>x.label)).toContain('GetUser');
});
test('matching uses literal text, exact ranges and drops callbacks on cancellation',async()=>{
  const token={isCancellationRequested:false};
  const range={start:{line:7}};
  const workspace={asRelativePath:()=> 'file.go',findTextInFiles:async(query,options,visit,provided)=>{
    expect(query).toEqual({pattern:'ctx.Err()',isRegExp:false,isCaseSensitive:false});
    expect(options.followSymlinks).toBe(false);
    expect(provided).toBe(token);
    const match={ranges:[range],preview:{text:' ctx.Err() '}};
    visit(match);token.isCancellationRequested=true;visit(match);
  }};
  const results=await textMatches({workspace},'ctx.Err()',token);
  expect(results).toHaveLength(1);
  expect(results[0]).toMatchObject({label:'ctx.Err()',range,detail:'file.go:8'});
});
test('preview respects unsaved text, binary detection, workspace boundaries and line numbers',async()=>{
  const root=await mkdtemp(join(tmpdir(),'forge-preview-'));
  const uri={scheme:'file',fsPath:join(root,'f.go'),toString:()=>uri.fsPath};
  const workspace={getWorkspaceFolder:()=>({uri:{fsPath:root}}),textDocuments:[]};
  try {
    await writeFile(uri.fsPath,Array.from({length:80},(_,i)=>'line '+i).join('\n'));
    const snippet=await excerpt({workspace},{uri,line:31});
    expect(snippet.lines[snippet.active]).toBe('line 31');
    expect(snippet.first+snippet.active).toBe(32);
    expect(snippet.lines.length).toBeLessThan(30);
    await writeFile(uri.fsPath,'binary\0');
    expect((await excerpt({workspace},{uri})).message).toContain('Двоичный');
    workspace.textDocuments=[{uri,lineCount:1,lineAt:()=>({text:'edited'})}];
    expect((await excerpt({workspace},{uri})).lines).toEqual(['edited']);
    workspace.textDocuments=[];
    await symlink(tmpdir(),root+'/link');
    expect((await excerpt({workspace},{uri:{...uri,fsPath:root+'/link'}})).message).toContain('за пределами');
  } finally {await rm(root,{recursive:true});}
});
