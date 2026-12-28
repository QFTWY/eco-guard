import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
export const home = fileURLToPath(new URL('../',import.meta.url))
export const digest = data=>createHash('sha256').update(data).digest('hex')
export function stable(o) {
  if(Array.isArray(o)) return o.map(stable)
  if(o && typeof o==='object') return Object.fromEntries(Object.keys(o).sort().map(k=>[k,stable(o[k])]))
  return o
}
export const hash = o=>digest(JSON.stringify(stable(o)))
export const read = p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''))
export const write = (p,o)=>fs.writeFileSync(p,typeof o==='string'||Buffer.isBuffer(o)?o:JSON.stringify(o,null,2)+'\n',{flag:'wx'})
export function ensure(ok,reason) { if(!ok) throw new Error(reason) }
export function inside(parent,child){
  const r=path.relative(parent,child)
  return !(r==='..'||r.startsWith('..'+path.sep)||path.isAbsolute(r))
}
export function createRun(root,tag,source) {
  const base=path.resolve(root||'runs')
  if(source) ensure(!inside(source,base),'报告目录必须在源工程目录之外')
  fs.mkdirSync(base,{recursive:true})
  const dest=path.join(fs.realpathSync(base),tag+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8))
  if(source) ensure(!inside(source,dest),'禁止将副本写到源目录')
  fs.mkdirSync(dest)
  return dest
}
export function tree(dir) {
  const files={}
  function walk(sub) {
    for (const e of fs.readdirSync(path.join(dir,sub),{withFileTypes:true})) {
      if(['.git','node_modules','.svn'].includes(e.name)) continue
      const name=sub+e.name, location=path.join(dir,name)
      ensure(!e.isSymbolicLink(),'工程包含符号链接或目录联接，拒绝复制 '+name)
      if(e.isDirectory()) walk(name+'/')
      else {
        ensure(e.isFile(),'非常规工程文件 '+name)
        Object.defineProperty(files,name,{value:digest(fs.readFileSync(location)),enumerable:true})
      }
    }
  }
  walk('')
  return files
}
export function copyTree(src,dst,expected=tree(src)){
  ensure(!inside(src,dst)&&!fs.existsSync(dst),'副本目录重复或嵌套')
  fs.mkdirSync(dst)
  for(const file of Object.keys(expected)){
    const f=path.join(dst,file)
    ensure(inside(dst,f),'非法路径')
    fs.mkdirSync(path.dirname(f),{recursive:true})
    fs.copyFileSync(path.join(src,file),f,fs.constants.COPYFILE_EXCL)
  }
  ensure(hash(tree(dst))===hash(expected),'副本哈希不一致')
}
export function event(dir,step,data={}){
  const obj={time:new Date().toISOString(),step,...data}
  fs.appendFileSync(path.join(dir,'events.jsonl'),JSON.stringify(obj)+'\n')
  console.log('  '+step,JSON.stringify(data).slice(0,180))
}
export function seal(dir) {
  write(path.join(dir,'manifest.json'),tree(dir))
}
export function verify(dir){
  const files={...tree(dir)}
  delete files['manifest.json']
  const ref=read(path.join(dir,'manifest.json'))
  ensure(hash(files)===hash(ref),'证据文件已发生变化')
  return Object.keys(ref).length
}
export function restore(dir,to){
  verify(dir)
  const src=path.join(dir,'before')
  const dst=path.resolve(to)
  ensure(!inside(path.resolve(dir),dst),'请在运行目录外恢复')
  const m=tree(src)
  ensure(hash(m)===read(path.join(dir,'report.json')).sourceHash,'快照指纹不一致')
  copyTree(src,dst,m)
  return hash(m)
}
