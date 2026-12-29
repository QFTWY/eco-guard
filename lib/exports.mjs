import path from 'node:path'
import {inflateRawSync} from 'node:zlib'
import {digest,ensure,hash,write} from './io.mjs'
function parseTable(buf) {
  const txt=buf.toString(buf[0]===255&&buf[1]===254?'utf16le':'utf8').replace(/^\uFEFF/,'')
  const rows=[]
  let cell='',row=[],quoted=false
  for(let i=0;i<=txt.length;i++){
    const ch=txt[i]??'\n'
    if(ch==='"'){
      if(quoted&&txt[i+1]==='"'){cell+='"';i++}else quoted=!quoted
    }else if(!quoted&&['\n','\t'].includes(ch)){
      row.push(cell.trim());cell=''
      if(ch==='\n'){if(row.some(Boolean)) rows.push(row);row=[]}
    }else if(ch!=='\r')cell+=ch
  }
  const cols=rows.shift()
  ensure(!quoted&&cols?.includes('Designator')&&rows.length,'导出表缺少 Designator 或为空')
  const map=new Map()
  for(const cells of rows){
    const item=Object.fromEntries(cols.map((k,i)=>[k,cells[i]||'']))
    const refs=item.Designator.split(/[,，]/).map(x=>x.trim()).filter(Boolean)
    if(item.Quantity) ensure(+item.Quantity===refs.length,'BOM 数量与位号数不符')
    delete item['No.'];delete item.Quantity;delete item.Designator
    for(const ref of refs){ensure(!map.has(ref),'重复位号 '+ref);map.set(ref,item)}
  }
  return Object.fromEntries(map)
}
export function gerberIndex(b){
  const end=b.lastIndexOf(Buffer.from([80,75,5,6]))
  ensure(end>=0&&end+22<=b.length,'Gerber ZIP 目录缺失')
  let p=b.readUInt32LE(end+16),budget=64*1024*1024
  const entries=[]
  for(let i=0;i<b.readUInt16LE(end+10);i++){
    ensure(b.readUInt32LE(p)===0x02014b50,'Gerber 目录无效')
    const n=b.readUInt16LE(p+28),len=b.readUInt32LE(p+20),size=b.readUInt32LE(p+24),local=b.readUInt32LE(p+42)
    const name=b.toString('utf8',p+46,p+46+n)
    const start=local+30+b.readUInt16LE(local+26)+b.readUInt16LE(local+28)
    const method=b.readUInt16LE(p+10)
    ensure([0,8].includes(method)&&start+len<=b.length&&size<=budget,'无效 Gerber ZIP 成员')
    const raw=b.subarray(start,start+len)
    const data=method===8?inflateRawSync(raw,{maxOutputLength:budget}):raw
    ensure(data.length===size,'Gerber 长度不符')
    budget-=size
    entries.push({name,size,sha256:digest(data),rs274:/%FS|%MO/.test(data.toString('ascii',0,3000))})
    p+=46+n+b.readUInt16LE(p+30)+b.readUInt16LE(p+32)
  }
  ensure(entries.filter(e=>e.rs274).length>=2,'未查到足够的 Gerber 图层')
  return entries.sort((a,b)=>a.name.localeCompare(b.name))
}
export function saveExports(dir,result){
  const files={},maps={}
  for(const [key,file] of Object.entries({bom:'BOM.csv',placement:'PickAndPlace.csv',gerber:'Gerber.zip'})){
    const b=Buffer.from(result[key],'base64')
    ensure(b.length>20,'空文件 '+file)
    write(path.join(dir,file),b)
    files[file]={bytes:b.length,sha256:digest(b)}
    maps[key]=key==='gerber'?gerberIndex(b):parseTable(b)
  }
  write(path.join(dir,'files.json'),{files,...maps})
  return {files,...maps}
}
export function checkExports(before,after,plan,actual){
  const {kind,ref,to}=plan.intent
  const finalRef=kind==='rename'?to:ref
  const target=actual.pcb.find(x=>x.ref===finalRef)
  const errors=[]
  for(const key of ['bom','placement']){
    const a={...before[key]},b={...after[key]},from=a[ref],row=b[finalRef]
    if(!from||!row){errors.push('缺少目标行 '+key);continue}
    delete a[ref];delete b[finalRef]
    if(hash(a)!==hash(b))errors.push('非目标行变化 '+key)
    if(kind==='rename'&&hash(from)!==hash(row))errors.push('位号之外的字段变化 '+key)
    if(key==='bom'&&(row['Supplier Part']!==target?.sku||row['Manufacturer Part']!==target?.part||(row.Value??'')!==(target?.props.Value??''))) errors.push('BOM 物料不符')
    if(key==='placement'&&['Footprint','Mid X','Mid Y','Rotation','Layer'].some(k=>!row[k]||row[k]!==from[k]))errors.push('坐标、层或旋转变化')
  }
  const layers=o=>o.gerber.filter(e=>e.rs274).map(e=>e.name)
  if(hash(layers(before))!==hash(layers(after)))errors.push('Gerber 层清单变化')
  return {errors,bomRows:Object.keys(after.bom).length,placementRows:Object.keys(after.placement).length,
    layers:layers(after).length,changedFiles:after.gerber.filter(e=>!before.gerber.some(x=>x.name===e.name&&x.sha256===e.sha256)).map(e=>e.name)}
}
