import {spawnSync} from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import {event,ensure,write,home} from './io.mjs'

const exe=process.env.LCEDA_BIN || 'lceda-pro'
function invokeCLI(args,opts={}) {
  const r=spawnSync(exe,args,{encoding:'utf8',windowsHide:true,timeout:opts.timeout||210000,maxBuffer:128*1024*1024})
  if(r.error) throw r.error
  if(opts.text && r.status===0) return r.stdout
  let obj
  try {obj=JSON.parse(r.stdout.replace(/^\uFEFF/,'').trim())}
  catch {throw Error('CLI 输出无效 '+r.stderr.slice(0,400)+' / '+r.stdout.slice(0,200))}
  if(r.status!==0||obj.ok!==true) throw Error((obj.error?.code||'CLI')+' '+(obj.error?.message||'CLI unsuccessful'))
  return obj.value
}
export function doctor(){
  const header=invokeCLI(['--help'],{text:true}).trim().split(/\r?\n/)[0]
  const v=header.match(/\b(\d+)\.(\d+)\.(\d+)/)
  ensure(v && (+v[1]>4||(+v[1]===4&&(+v[2]>1||(+v[2]===1&&+v[3]>=118)))),'需要嘉立创 EDA 专业版 4.1.118+')
  const info=invokeCLI(['doctor'])
  ensure(info?.versionMatch!==false,'客户端与端点版本不一致')
  return {header,connected:info.connected,bridgeVersion:info.bridgeVersion}
}
export function capabilities(dir,mutate=false){
  const version=doctor()
  event(dir,'doctor',version)
  const checks=['DMT_Project.waitForReady','SCH_SourcePrimitiveComponent.get','SCH_Drc.check','PCB_Drc.check','PCB_ManufactureData.getGerberFile']
  if(mutate) checks.push('SCH_PrimitiveComponent.modify','PCB_PrimitiveComponent.modify','SCH_SourceDocument.waitForPersistReady')
  const docs={}
  for(const method of checks){
    const [c,m]=method.split('.')
    const v=invokeCLI(['doc','api','--class-name',c,'--method-name',m])
    ensure(v?.returns&&Array.isArray(v.params),'缺少关键 API '+method)
    docs[method]={params:v.params.map(({name,type,required})=>({name,type,required})),returns:v.returns.type}
  }
  const format=invokeCLI(['doc','format','--search','component'])
  const types=format?.matches?.map(x=>x.name)||[]
  ensure(['TMSchComponent','TMPcbComponent'].every(v=>types.includes(v)),'版本缺少器件格式定义')
  write(path.join(dir,'capabilities.json'),{version,docs,types})
  return version
}
export function session(dir,file,visible,work){
  const full=fs.realpathSync(file).replaceAll('\\','/')
  const list=()=>invokeCLI(['session','list'])
  const old=list().filter(s=>s.status!=='closed')
  ensure(Array.isArray(old)&&!old.some(s=>s.path?.replaceAll('\\','/').toLowerCase()===full.toLowerCase()),'副本已经在编辑器打开')
  let result
  try{ result=invokeCLI(['open','--path',full,...visible?[]:['--headless']]) }
  catch(e){
    if(!/BRIDGE_NOT_READY/.test(e.message)||list().some(s=>s.path===full)) throw e
    event(dir,'cold-start-retry')
    result=invokeCLI(['open','--path',full,...visible?[]:['--headless']])
  }
  const id=result?.sessionId
  ensure(id&&!old.some(s=>s.sessionId===id)&&result.path?.replaceAll('\\','/')===full,'CLI 返回的会话或路径不属于当前副本')
  event(dir,'session.open',{id,file:path.basename(full),headless:result.headless})
  try{
    const client=invokeCLI(['doctor'])
    ensure(client.connected===true && client.versionMatch===true,'端点未连接或版本不匹配')
    const call=(action,data={})=>{
      let v
      for(let retry=0;;retry++){
        try{
          v=invokeCLI(['invoke','--session',String(id),'--timeout','180000','--code-file',path.join(home,'lib','editor.js').replaceAll('\\','/'),'--args',JSON.stringify({action,...data})])
          break
        }catch(e){
          if(!['scan','inventory'].includes(action)||retry>=10||!/工程树未就绪|未读到当前工程/.test(e.message))throw e
          event(dir,'loading',{retry:retry+1})
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,3000)
        }
      }
      ensure(v?.action===action,'编辑器未确认完成 '+action)
      event(dir,'invoke',{action})
      return action==='scan'?JSON.parse(v.data):v.data
    }
    return work(call)
  }finally{
    invokeCLI(['session','close','--session',String(id),'--destroy'])
    ensure(!list().some(x=>x.sessionId===id && x.status==='alive'),'会话尚未关闭 '+id)
    event(dir,'session.closed',{id})
  }
}
