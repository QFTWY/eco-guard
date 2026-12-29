import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {read,home,hash,write,ensure,createRun} from './io.mjs'
import {schema,validate} from './policy.mjs'
export const cases=read(path.join(home,'examples/cases.json'))
export const rules='你是 ECO Guard 需求分类器。只解释数据，不调用工具或读取文件。必须输出严格 JSON，字段为 kind,ref,to,donor,reason，全部字符串。kind 为 material（仅同板两脚同规格电阻实例字段同步，to 填新 C 料号，donor 填参照位号）、rename（同类位号改名，to 填新位号，donor 为空字符串）或 reject（缺信息、封装引脚冲突、位号已占用、非支持动作均拒绝，to 和 donor 都为空字符串）。ref 是目标原位号，reason 中文给出具体理由和风险。不要授权执行。'
export function batchPrompt(){
 const requests=Object.fromEntries(cases.map((v,i)=>['case'+(i+1),v.request]))
 return rules+' 分别处理每一条独立输入，按各自编号输出。改阻值是允许提议的明确需求，额定规格和封装须相符。'+JSON.stringify(requests)
}
function codex(prompt,dir,shape=path.join(home,'schema/intent.schema.json')){
 const win=process.platform==='win32'
 const launcher=process.env.CODEX_JS || (win?path.join(process.env.APPDATA,'npm/node_modules/@openai/codex/bin/codex.js'):'')
 const bin=launcher?process.execPath:'codex'
 const args=[...launcher?[launcher]:[],'exec','--skip-git-repo-check','--ephemeral','--ignore-user-config','--sandbox','read-only','--color','never','--output-schema',shape,'-']
 if(process.env.ECO_MODEL) args.splice(-1,0,'--model',process.env.ECO_MODEL)
 const r=spawnSync(bin,args,{cwd:dir,input:prompt,encoding:'utf8',windowsHide:true,timeout:300000,maxBuffer:4e6})
 const model=r.stderr?.match(/^model: (.+)$/m)?.[1]?.trim()
 const provider=r.stderr?.match(/^provider: (.+)$/m)?.[1]?.trim()
 ensure(r.status===0&&model&&provider==='openai','Codex 运行失败 '+(r.error?.message||r.stderr?.slice(-240)))
 return {provider,model,raw:r.stdout.trim(),tokens:r.stderr.match(/tokens used\s*([\d,]+)/i)?.[1]??null,params:{host:'codex exec',sandbox:'read-only',outputSchema:true}}
}
export async function infer(request,dir,driver='codex'){
 const prompt=rules+'\n需求数据 '+JSON.stringify(request)
 const start=Date.now()
 let x
 if(driver==='codex') x=codex(prompt,dir)
 else{
   ensure(driver==='api'&&process.env.ECO_ENDPOINT&&process.env.ECO_MODEL&&process.env.ECO_KEY&&process.env.ECO_VENDOR,'须配置 ECO_ENDPOINT、ECO_MODEL、ECO_VENDOR 和 ECO_KEY')
   const url=new URL(process.env.ECO_ENDPOINT)
   ensure(url.protocol==='https:'&&!url.username&&!url.password&&!url.search,'需要 HTTPS 完整 chat/completions 地址')
   const params={model:process.env.ECO_MODEL,messages:[{role:'user',content:prompt+'\n'+JSON.stringify(schema)}],stream:false}
   const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+process.env.ECO_KEY,'Content-Type':'application/json'},redirect:'error',body:JSON.stringify(params),signal:AbortSignal.timeout(120000)})
   ensure(r.ok,'模型服务 HTTP '+r.status)
   const data=await r.json()
   x={provider:process.env.ECO_VENDOR,model:data.model||params.model,raw:data.choices[0].message.content,tokens:data.usage||null,params:{host:url.host,model:params.model,stream:false}}
 }
 const result={...x,request,ms:Date.now()-start,cost:null,time:new Date().toISOString()}
 write(path.join(dir,'response.json'),result)
 result.intent=validate(JSON.parse(result.raw))
 write(path.join(dir,'intent.json'),result.intent)
 return result
}
export async function bench(root,driver){
 const dir=createRun(root,'models'),results=[]
 console.log(dir)
 if(driver==='batch'){
   const shape=path.join(dir,'batch.schema.json')
   const ids=cases.map((_,i)=>'case'+(i+1))
   const {$schema,...item}=schema
   write(shape,{type:'object',additionalProperties:false,properties:Object.fromEntries(ids.map(k=>[k,item])),required:ids})
   const requests=Object.fromEntries(cases.map((v,i)=>[ids[i],v.request]))
   const started=Date.now()
   const x=codex(batchPrompt(),dir,shape)
   const values=JSON.parse(x.raw)
   const info={...x,rules,requests,ms:Date.now()-started,time:new Date().toISOString(),cost:null}
   write(path.join(dir,'response.json'),info)
   for(const [i,c] of cases.entries()){
     const intent=validate(values[ids[i]])
     const pass=Object.entries(c.expected).every(([k,v])=>intent[k]===v)
     results.push({request:c.request,expected:c.expected,intent,pass})
     write(path.join(dir,ids[i]+'.json'),intent)
   }
   const pass=results.every(x=>x.pass)
   write(path.join(dir,'benchmark.json'),{...info,version:read(path.join(home,'package.json')).version,suite:hash(cases),results,pass})
   console.log(x.model,results.map(v=>v.pass))
   ensure(pass,'批次未通过')
   return
 }
 for(const [i,c] of cases.entries()){
   const dest=path.join(dir,String(i+1));fs.mkdirSync(dest)
   try{
     const x=await infer(c.request,dest,driver)
     const pass=Object.entries(c.expected).every(([k,v])=>x.intent[k]===v)
     results.push({...x,pass,expected:c.expected})
     console.log(i+1,x.model,pass)
   }catch(e){results.push({pass:false,error:e.message});console.log(e.message);break}
 }
 const pass=results.length===cases.length&&results.every(x=>x.pass)&&new Set(results.map(x=>x.model)).size===1
 write(path.join(dir,'benchmark.json'),{suite:hash(cases),rules,version:read(path.join(home,'package.json')).version,results,pass})
 ensure(pass,'模型测试未通过')
}
