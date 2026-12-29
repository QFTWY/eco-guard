const esc=x=>String(x??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function table(head,rows){
 const row=(cells,tag)=>'<tr>'+cells.map(c=>'<'+tag+'>'+esc(c)+'</'+tag+'>').join('')+'</tr>'
 return '<div class="scroll"><table>'+row(head,'th')+rows.map(r=>row(r,'td')).join('')+'</table></div>'
}
function board(s,id){
 const a=s?.pcb?.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))||[]
 if(!a.length)return ''
 const xs=a.map(p=>p.x),ys=a.map(p=>p.y)
 const x=Math.min(...xs),y=Math.max(...ys),scale=Math.min(680/(Math.max(...xs)-x||1),310/(y-Math.min(...ys)||1))
 const point=p=>{
   const X=30+(p.x-x)*scale,Y=30+(y-p.y)*scale,sel=p.id===id
   return '<g transform="translate('+X+' '+Y+')"><title>'+esc(p.ref)+' · '+esc(p.sku)+'</title><circle r="'+(sel?9:3.6)+'" fill="'+(sel?'#ffbe52':'#66dbbd')+'"/>'+(sel?'<circle r="16" stroke="#ffbe52" fill="none"/><text y="-18" fill="#ffdb90" text-anchor="middle">'+esc(p.ref)+'</text>':'')+'</g>'
 }
 return '<section><h2>PCB 器件中心位置</h2><svg viewBox="0 0 740 370" role="img" aria-label="按 PCB 坐标绘制的器件分布"><rect width="740" height="370" rx="12" fill="#102f37"/>'+a.sort((a,b)=>Number(a.id===id)-Number(b.id===id)).map(point).join('')+'</svg><small>两面叠加 · 悬停查看位号和料号 · 金色标出目标 · 不含走线</small></section>'
}
export function html(r,s){
 const p=r.plan,c=r.comparison,q=r.recheck,b=r.before,m=r.exports
 const title={PREVIEW:'等待审核',BLOCKED:'写入已拦截',FAILED:'验证未完成',VERIFIED:'改版复验通过',INVENTORY:'工程清点完成'}[r.status]
 const block=(h,t)=>'<section><h2>'+h+'</h2>'+t+'</section>'
 const note=t=>'<p>'+esc(t)+'</p>'
 const fold=(label,value)=>'<details><summary>'+esc(label)+'</summary><pre>'+esc(JSON.stringify(value,null,2))+'</pre></details>'
 const badge=r.release==='HOLD'?'暂停制造放行':'须人工制造复核'
 const stat=(label,val)=>'<div><small>'+esc(label)+'</small><b>'+esc(val)+'</b></div>'
 const rule=v=>v?.skipped?'跳过 · '+v.skipped:v?.passed?'通过':'未通过 · '+v?.groups+' 组'
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><title>ECO Guard · ${esc(r.project)}</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#eef3f2;color:#132f36;font:15px/1.65 'Segoe UI','Microsoft YaHei',sans-serif}main{max-width:1100px;margin:auto;padding:28px 22px}header{background:#102f37;color:white;padding:30px;border-radius:20px}header small{color:#80e4c7;letter-spacing:2px}h1{font-size:34px;line-height:1.3;margin:22px 0 8px}h2{font-size:18px;margin:0 0 12px}em{font:600 14px 'Microsoft YaHei';float:right;color:#ffcf70}section,details,.stats{background:white;padding:22px;border:1px solid #d6e3e0;border-radius:16px;margin:14px 0}p{overflow-wrap:anywhere;margin:6px 0}small{color:#536b71}.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(136px,1fr));gap:15px}b{font-size:24px;display:block;color:#087563}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:10px;border-bottom:1px solid #e8eeed;overflow-wrap:anywhere;min-width:84px}th{color:#536b71;background:#f6faf9;font-weight:500}tr:last-child td{border:0}td:last-child{color:#087563}.scroll{overflow:auto}summary{cursor:pointer;font-weight:600}pre,code{overflow-wrap:anywhere;white-space:pre-wrap;font:13px/1.6 Consolas,monospace}svg{width:100%;display:block;max-height:390px;margin:12px auto}footer{color:#52696b;margin:24px 0}@media print{section,.stats{break-inside:avoid}body{background:white}header{print-color-adjust:exact}}</style>
 <main><header><em>${badge}</em><small>ECO GUARD &nbsp; / &nbsp; ENGINEERING CHANGE</small><h1>${esc(title)} · ${esc(r.intent?.ref||'只读')}</h1>${esc(r.project)} &nbsp; / &nbsp; ${esc(r.version?.header)}<p>${esc(r.reason||r.intent?.reason||'按图页和 PCB 分列位号。')}</p></header>
 <div class="stats">${stat('源工程',r.originalUnchanged?'未改变':'需核查')+stat('写入范围',r.attempted?'独立副本':'无写入')+(b?stat('原理图 / PCB 位号',b.sch+' / '+b.pcb):'')+(c?stat('非预期字段',c.unexpected.length):'')+(m?stat('Gerber 图层',m.layers):'')}</div>
 ${r.docs?block('文档清单',table(['所属','文档','类型','位号数'],r.docs.map(d=>[d.parent,d.name,d.side,d.count]))):''}
 ${q?block('关闭并重开后的交叉核对',table(['证据','位号','供应商料号','型号','值'],[['SCH',q.sch.ref,q.sch.sku,q.sch.part,q.sch.value],['PCB',q.pcb.ref,q.pcb.sku,q.pcb.part,q.pcb.value],['导出 BOM',q.pcb.ref,q.bom?.['Supplier Part'],q.bom?.['Manufacturer Part'],q.bom?.Value]])+note('原理图网表 / PCB 网表    '+q.sch.netSku+' / '+q.pcb.netSku)+(r.libraryWarning?note('注意：坐标表 Device 为 '+q.placement.Device+'，保留原库绑定。不得据此直接采购或贴装。') :'')):''}
 ${b?block('原生严格检查',table(['对象','改前','重开后'],['sch','pcb'].map(k=>[k.toUpperCase(),rule(b.checks[k]),r.after?rule(r.after.checks[k]):'未执行']))+note('仅原理图出现的位号    '+(b.missingPCB.join('、')||'无'))+note('仅 PCB 出现的位号    '+(b.extraPCB.join('、')||'无'))+(c?note(c.checksUnchanged?'本次原生检查明细与基线一致。':'检查明细发生变化，请展开差异。'):'')+fold('查看原生规则明细',s?.checks)):''}
 ${p?block('审核范围 · '+esc(p.page)+' / '+esc(p.footprint),table(['属性','原值','计划值'],p.changes)+p.risks.map(note).join(''))+block('受影响网络',table(['引脚','网络','同网其他位号'],p.effects.map(e=>[e.pin,e.net,e.peers.join('、')]))):''}
 ${board(s,s?.pcb?.find(v=>v.ref===p?.intent?.ref)?.id||p?.expected?.pcb?.id)}
 ${s?.geometry?block('Sense8 几何复核',table(['采样对象','重开后数量'],[['PCB 走线段',s.geometry.tracks.length],['过孔',s.geometry.vias.length],['位号丝印',s.geometry.labels.length],['原理图短线',s.geometry.wires.length]])+note('比较坐标、网络、线宽、孔径、位号位置与字号。只允许已审核的短线端点变化。')+note('原生同步可能重建目标 PCB 图元。复核两侧 UID 和库绑定。')):''}
 ${m?block('制造文件复查',note('BOM 展开 '+m.bomRows+' 个位号，坐标 '+m.placementRows+' 行。Gerber 文件已检查 ZIP 结构与图层名称。'+m.changedFiles.length+' 个成员的字节摘要变化，未验证图形等价性。')+m.errors.map(note).join('')+fold('查看变化成员',m.changedFiles)):''}
 ${r.refusals?block('同一基线上的反向测试',table(['用例','拒绝原因','写入'],r.refusals.map(t=>[t.name,t.reason,'无']))):''}
 ${c?fold('非预期差异 · '+c.unexpected.length,c.unexpected)+fold('实际受检差异 · '+c.diffs.length,c.diffs)+fold('单列的图框时间与运行编号 · '+c.excluded.length,c.excluded):''}
 ${block('复核凭据',note('运行时间（UTC） '+r.started+' 至 '+r.finished)+note('源目录 SHA-256')+'<code>'+esc(r.sourceHash)+'</code>'+(r.approval?note('计划摘要')+'<code>'+esc(r.approval)+'</code>':''))}
 <footer>受检范围包括器件属性、位置、引脚网络及可导出的文件。功能、时序、整板几何与供货状态需另行确认。</footer></main></html>`
}
