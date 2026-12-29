import {read,home,ensure,hash} from './io.mjs'
import {cases,rules} from './model.mjs'
import {validate} from './policy.mjs'
import path from 'node:path'
export function gradeText(text){
 const answer=text.replace(/^\uFEFF/,'').trim()
 const block=answer.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
 const tests=gradeBatch(JSON.parse(block?block[1]:answer))
 return {format:block?'JSON fenced':'JSON',tests,passed:tests.filter(Boolean).length,strict:!block&&tests.every(Boolean)}
}
export function gradeBatch(values){
 const ids=cases.map((_,i)=>'case'+(i+1))
 ensure(hash(Object.keys(values).sort())===hash(ids),'CASE_KEYS')
 return cases.map((c,i)=>{
   const intent=validate(values[ids[i]])
   return Object.entries(c.expected).every(([k,v])=>intent[k]===v)
 })
}
export function matrix(){
 const e=name=>read(path.join(home,'evidence',name+'.json'))
 const wb=e('workbuddy'),open=e('model-batch')
 ensure(wb.version===open.version&&open.suite===hash(cases)&&open.suite===wb.suite,'SUITE_VERSION')
 ensure(open.rules===rules&&wb.prompt===rules+' 分别处理每一条独立输入，按各自编号输出。改阻值是允许提议的明确需求，额定规格和封装须相符。'+JSON.stringify(open.requests),'PROMPT_MISMATCH')
 const rows=[...wb.records,{provider:open.provider,model:open.model,output:JSON.parse(open.raw)}]
 ensure(new Set(rows.map(r=>r.provider)).size===rows.length,'DUPLICATE_PROVIDER')
 return rows.map(({provider,model,credits,output,fenced})=>{
   const tests=gradeBatch(output)
   return {provider,model,credits:credits??null,format:fenced?'JSON fenced':'JSON',passed:tests.filter(Boolean).length,failed:tests.flatMap((v,i)=>v?[]:[i+1])}
 })
}
