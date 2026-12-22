const fs = require('node:fs/promises');
const path = require('node:path');

// Names and package IDs are application data. No repository field is a command or package ID.
const profiles = [
  ['Go','Go','65d8d1','007677','go.mod go.work','go','golang.go'],
  ['Rust','Rs','ffac82','a6471c','cargo.toml','rs','rust-lang.rust-analyzer'],
  ['Python','Py','ffd36c','916000','pyproject.toml requirements.txt setup.py setup.cfg pipfile poetry.lock pyrightconfig.json','py pyw pyi','ms-python.python detachhead.basedpyright charliermarsh.ruff'],
  ['TypeScript','TS','81baff','1c60ad','tsconfig.json deno.json deno.jsonc','ts tsx mts cts'],
  ['JavaScript','JS','f4da65','866300','package.json jsconfig.json','js jsx mjs cjs'],
  ['Vue','Vue','64dbac','147651','vue.config.js nuxt.config.ts','vue','Vue.volar'],
  ['Svelte','Sv','ff986e','a63d11','svelte.config.js svelte.config.ts','svelte','svelte.svelte-vscode'],
  ['Kotlin','Kt','c69aff','7938b7','build.gradle.kts','kt kts','fwcd.kotlin'],
  ['Java','J','ffa07c','a4431c','pom.xml build.gradle','java','redhat.java'],
  ['Scala','Sc','f98c96','b32037','build.sbt','scala sc','scalameta.metals'],
  ['Swift','Sw','ff9878','ac390a','package.swift','swift','swiftlang.swift-vscode'],
  ['C++','C++','98acff','4059a6','cmakelists.txt meson.build','cc cpp cxx hpp hh hxx','llvm-vs-code-extensions.vscode-clangd'],
  ['C','C','aacef7','335b90','','c','llvm-vs-code-extensions.vscode-clangd'],
  ['C#','C#','c69aff','7334a3','global.json','cs csproj sln','muhammad-sammy.csharp'],
  ['Ruby','Rb','ff8899','b51b39','gemfile rakefile','rb erb','Shopify.ruby-lsp'],
  ['PHP','PHP','b2b2ff','5547a6','composer.json','php phtml'],
  ['Dart','Dt','65d4ff','006897','pubspec.yaml','dart','Dart-Code.dart-code'],
  ['Lua','Lua','a4baff','3057bd','.luarc.json','lua','sumneko.lua'],
  ['Shell','Sh','9adf8d','356e2f','','sh bash zsh','timonwong.shellcheck'],
  ['Zig','Zig','ffbf61','97570a','build.zig','zig','ziglang.vscode-zig'],
  ['Haskell','Hs','c7a6ff','6439a0','stack.yaml cabal.project','hs cabal','haskell.haskell'],
  ['Julia','Jl','cc9cff','7d3b9c','manifest.jl','jl','julialang.language-julia'],
  ['R','R','95b7ff','295bb2','renv.lock','r rmd','REditorSupport.r'],
  ['HTML','HT','ffa98d','9a4921','','html htm'],
  ['CSS','CSS','a5aaff','6346ab','','css scss less'],
  ['SQL','SQL','89d7fe','105f97','','sql'],
].map(([name,badge,dark,light,marks,types,tools])=>({
  name,badge,dark:'#'+dark,light:'#'+light,marks:marks.split(' ').filter(Boolean),
  types:types.split(' '),tools:tools?tools.split(' '):[]
}));
const markers = new Map(profiles.flatMap(p=>p.marks.map(m=>[m,p])));
const suffixes = new Map(profiles.flatMap(p=>p.types.map(t=>[t,p])));
const ignore = new Set('build dist node_modules target vendor venv coverage out bin obj generated __pycache__ pods third_party'.split(' '));
function choose(names, counts) {
  const found = new Set(names.map(n=>markers.get(n)).filter(Boolean));
  const top = profiles.filter(p=>counts.get(p)).sort((a,b)=>counts.get(b)-counts.get(a))[0];
  const js = profiles.find(p=>p.name==='JavaScript');
  if (found.has(js) && found.size>1) found.delete(js);
  if (!found.size) return top;
  if (top && found.has(top)) return top;
  if (top && [...found].some(p=>({
    JavaScript:['TypeScript','Vue','Svelte'],TypeScript:['Vue','Svelte'],
    'C++':['C'],Java:['Kotlin'],Kotlin:['Java']
  })[p.name]?.includes(top.name))) return top;
  return profiles.find(p=>found.has(p));
}
// One bounded survey per local root. Resolve nested manifests on tab changes without rescanning.
async function survey(root) {
  const queue=[['',0]], dirs=new Map();
  let budget=4500;
  while (queue.length && budget>0 && dirs.size<100) {
    const [rel,level]=queue.shift(), names=[], counts=new Map();
    const dir=await fs.opendir(path.join(root,rel)).catch(()=>null);
    if (!dir) continue;
    dirs.set(rel,{names,counts});
    for await (const e of dir) {
      if (--budget<0) break;
      const n=e.name.toLowerCase();
      if (e.isDirectory() && level<5 && !n.startsWith('.') && !ignore.has(n) && queue.length<100)
        queue.push([path.join(rel,e.name),level+1]);
      if (!e.isFile()) continue;
      if (markers.has(n) || /^(\.eslintrc|eslint\.config)/.test(n)) names.push(n);
      const p=suffixes.get(path.extname(n).slice(1));
      if (p && !/(\.min\.js|\.d\.ts|\.gen\.go|\.pb\.go)$/.test(n)) counts.set(p,(counts.get(p)||0)+1);
    }
  }
  for(const [rel,entry] of [...dirs].reverse()) {
    if (!rel) continue;
    const parent=dirs.get(path.dirname(rel)==='.'?'':path.dirname(rel));
    if (parent) for(const [p,n] of entry.counts) parent.counts.set(p,(parent.counts.get(p)||0)+n);
  }
  return (file,manual)=>{
    let rel=file?path.relative(root,path.dirname(file)):'';
    if (rel.startsWith('..') || path.isAbsolute(rel)) rel='';
    while(rel && !dirs.get(rel)?.names.some(n=>markers.has(n))) {
      rel=path.dirname(rel);
      if (rel==='.') rel='';
    }
    const {names=[],counts=new Map()}=dirs.get(rel)||{};
    const p=profiles.find(p=>p.name===manual)||choose(names,counts);
    if(!p) return null;
    const lint=['JavaScript','TypeScript','Vue','Svelte'].includes(p.name)&&names.some(n=>n.includes('eslint'));
    return {...p,tools:lint?[...p.tools,'dbaeumer.vscode-eslint']:p.tools};
  };
}
module.exports={profiles,survey};
