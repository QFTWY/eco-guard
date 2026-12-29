import {read,home,ensure,hash} from './io.mjs'
import {cases,rules,batchPrompt} from './model.mjs'
import {validate} from './policy.mjs'
import path from 'node:path'
export function parseResponse(text){
 const answer=text.replace(/^\uFEFF/,'').trim()
 const block=answer.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
 const output=JSON.parse(block?block[1]:answer)
 const tests=gradeBatch(output)
 return {output,score:{format:block?'JSON fenced':'JSON',tests,passed:tests.filter(Boolean).length,strict:!block&&tests.every(Boolean)}}
}
export function gradeText(text){
 return parseResponse(text).score
}
export function gradeBatch(values){
 const ids=cases.map((_,i)=>'case'+(i+1))
 ensure(hash(Object.keys(values).sort())===hash(ids),'CASE_KEYS')
 return cases.map((c,i)=>{
   const intent=validate(values[ids[i]])
   return Object.entries(c.expected).every(([k,v])=>intent[k]===v)
 })
}
export function supplement(){
 const data=read(path.join(home,'evidence/supplement.json'))
 const base=read(path.join(home,'evidence/workbuddy.json'))
 ensure(data.version===base.version&&data.suite===hash(cases)&&data.promptHash===hash(base.prompt),'SUPPLEMENT_MISMATCH')
 ensure(new Set(data.records.map(r=>r.provider)).size===data.records.length,'DUPLICATE_PROVIDER')
 return data.records
}
export function batches(extra=false){
 const e=name=>read(path.join(home,'evidence',name+'.json'))
 const wb=e('workbuddy'),open=e('model-batch')
 ensure(wb.version===open.version&&open.suite===hash(cases)&&open.suite===wb.suite,'SUITE_VERSION')
 ensure(hash(open.requests)===hash(Object.fromEntries(cases.map((v,i)=>['case'+(i+1),v.request]))),'REQUEST_MISMATCH')
 ensure(open.rules===rules&&wb.prompt===batchPrompt(),'PROMPT_MISMATCH')
 const rows=[...wb.records,{provider:open.provider,model:open.model,output:JSON.parse(open.raw)}]
 ensure(new Set(rows.map(r=>r.provider)).size===rows.length,'DUPLICATE_PROVIDER')
 return [...rows.map(r=>({...r,round:1})),...(extra?supplement().map(r=>({...r,round:2})):[])]
}
export function matrix(extra=false){
 return batches(extra).map(({provider,model,credits,output,fenced,format,round})=>{
   const tests=gradeBatch(output)
   return {provider,model,...(extra?{round}:{}),credits:credits??null,format:format??(fenced?'JSON fenced':'JSON'),passed:tests.filter(Boolean).length,failed:tests.flatMap((v,i)=>v?[]:[i+1])}
 })
}
