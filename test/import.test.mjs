import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import {home,read} from '../lib/io.mjs'
import {batches} from '../lib/matrix.mjs'
import {batchPrompt} from '../lib/model.mjs'

const cli=(...args)=>spawnSync(process.execPath,[path.join(home,'eco.mjs'),...args],{encoding:'utf8'})
test('公开提示词与原测试相同，不含标准答案',()=>{
 const result=cli('prompt')
 assert.equal(result.status,0)
 assert.equal(result.stdout.trim(),batchPrompt())
 assert.equal(batchPrompt(),read(path.join(home,'evidence/workbuddy.json')).prompt)
 assert.ok(!batchPrompt().includes('expected'))
})
for(const mode of ['plain','fenced','rejected','invalid']){
 test('手动导入只输出合格预览输入 · '+mode,t=>{
   const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eco-import-'))
   t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
   const item=batches(true).find(r=>r.model==='Step-5'&&r.round===(mode==='rejected'?1:2))
   const src=path.join(dir,'response.txt')
   const json=JSON.stringify(item.output)
   const raw=mode==='fenced'?'```json\n'+json+'\n```':mode==='invalid'?json+' extra':json
   fs.writeFileSync(src,raw)
   const result=cli('import','--provider',item.provider,'--response',src,'--out',dir)
   const good=mode==='plain'||mode==='fenced'
   assert.equal(result.status,good?0:1)
   const run=path.join(dir,fs.readdirSync(dir).find(x=>x.startsWith('import-')))
   assert.equal(fs.readFileSync(path.join(run,'answer.txt'),'utf8'),raw)
   assert.equal(fs.existsSync(path.join(run,'case1.json')),good)
   if(good)assert.deepEqual(read(path.join(run,'case1.json')),item.output.case1)
   if(mode!=='invalid')assert.equal(read(path.join(run,'score.json')).strict,mode==='plain')
   assert.ok(!fs.existsSync(path.join(run,'report.json')))
 })
}
