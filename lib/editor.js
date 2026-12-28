const {action,ref,to,kind,expected,donor}=__CLI__.args
const assert=(v,msg)=>{if(!v)throw new Error(msg)}
assert(await eda.dmt_Project.waitForReady(undefined,60000),'工程树未就绪')
const project=await eda.dmt_Project.getCurrentProjectInfo()
assert(project?.uuid,'未读到当前工程')
const schs=await eda.dmt_Schematic.getAllSchematicsInfo()
const pages=await eda.dmt_Schematic.getAllSchematicPagesInfo()
const pcbs=await eda.dmt_Pcb.getAllPcbsInfo()
if(action==='inventory'){
  const docs=[]
  for(const page of [...pages,...pcbs]){
    const sch=pages.includes(page)
    await focus(page)
    const rows=await (sch?eda.sch_PrimitiveComponent:eda.pcb_PrimitiveComponent).getAll()
    const refs=rows.map(c=>c.getState_Designator()).filter(Boolean)
    docs.push({name:page.name,id:page.uuid,side:sch?'sch':'pcb',parent:sch?schs.find(s=>s.uuid===page.parentSchematicUuid)?.name:page.parentBoardName,refs,count:refs.length})
  }
  return {action,data:docs}
}
assert(schs?.length===1&&pages?.length>0&&pcbs?.length===1,'仅支持单原理图工程（可多页）及单 PCB 写入。多板请用 inventory')
async function focus(doc){
  const tab=await eda.dmt_EditorControl.openDocument(doc.uuid)
  assert(tab,'不能打开文档 '+doc.name)
  await eda.dmt_EditorControl.activateDocument(tab)
  const active=await eda.dmt_SelectControl.getCurrentDocumentInfo()
  assert(active?.uuid===doc.uuid,'当前文档与预期不符')
}
const identity=(page)=>({projectId:project.uuid,schematicName:schs[0].name,pageName:page.name})
async function source(page,id){
  const r=await eda.sch_SourcePrimitiveComponent.get({...identity(page),primitiveId:id})
  assert(r?.ok&&r.value?.primitiveId===id,'Source API 未找到器件')
  return r.value
}
function extract(c,page,sch){
  return {id:c.getState_PrimitiveId(),uid:c.getState_UniqueId(),ref:c.getState_Designator(),
    page:page.uuid,name:c.getState_Name(),part:c.getState_ManufacturerId(),maker:c.getState_Manufacturer(),
    supplier:c.getState_Supplier(),sku:c.getState_SupplierId(),fp:c.getState_Footprint()?.uuid,
    package:c.getState_Footprint()?.name,device:c.getState_Component()?.uuid,
    x:c.getState_X(),y:c.getState_Y(),rotation:c.getState_Rotation(),bom:c.getState_AddIntoBom(),
    ...(sch?{mirror:c.getState_Mirror(),pcb:c.getState_AddIntoPcb()}:{layer:c.getState_Layer(),lock:c.getState_PrimitiveLock()}),
    props:c.getState_OtherProperty()||{}}
}
async function encode(f) {
  assert(f?.size>0,'导出文件为空')
  const bytes=new Uint8Array(await f.arrayBuffer())
  let s=''
  for(let i=0;i<bytes.length;i+=16384) s+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(s)
}
async function snapshot(){
  const sch=[],pcb=[],sources=[],documents=[],checks={},netlists={}
  for(const page of [...pages,...pcbs]){
    const isSch=page!==pcbs[0],side=isSch?'sch':'pcb'
    await focus(page)
    const list=await (isSch?eda.sch_PrimitiveComponent:eda.pcb_PrimitiveComponent).getAll()
    const rows=list.map(c=>extract(c,page,isSch))
    ;(isSch?sch:pcb).push(...rows)
    if(isSch){
      for(const c of rows.filter(c=>c.ref===ref||c.ref===donor)){
        const s=await source(page,c.id)
        assert(s.designator===c.ref,'Source 位号与画布不一致')
        sources.push(s)
      }
    }
    documents.push({side,name:page.name,id:page.uuid})
    if(isSch&&page!==pages[0]) continue
    const net=await (isSch?eda.sch_Netlist:eda.pcb_Net).getNetlist('JLCEDA')
    netlists[side]=JSON.parse(net)
    assert(netlists[side]?.components,'网表为空或格式不符')
    if(!isSch&&!rows.length){ checks.pcb={passed:false,skipped:'EMPTY_PCB',details:[]};continue }
    const drc=isSch?eda.sch_Drc:eda.pcb_Drc
    const passed=await drc.check(true,false,false)
    const details=await drc.check(true,false,true)
    assert(typeof passed==='boolean'&&Array.isArray(details),'原生检查结果无效')
    checks[side]={passed,details}
  }
  return {sch,pcb,documents,checks,netlists,sources}
}
async function alter(){
  assert(['rename','material'].includes(kind)&&expected?.sch&&expected?.pcb,'非法改版动作')
  for(const side of ['sch','pcb']){
    const isSch=side==='sch',e=expected[side]
    const page=(isSch?pages:pcbs).find(p=>p.uuid===e.page)
    assert(page,'找不到目标图页')
    await focus(page)
    const api=isSch?eda.sch_PrimitiveComponent:eda.pcb_PrimitiveComponent
    const rows=await api.getAll()
    const found=rows.filter(c=>c.getState_Designator()===ref)
    assert(found.length===1,'目标缺失或存在歧义')
    const c=found[0]
    assert(c.getState_PrimitiveId()===e.id&&c.getState_UniqueId()===e.uid&&c.getState_SupplierId()===e.sku&&c.getState_Footprint()?.uuid===e.fp,'目标已变化')
    if(isSch) assert((await source(page,e.id)).designator===ref,'Source 目标变化')
    if(kind==='rename'){
      assert(/^[A-Z]{1,8}[1-9][0-9]{0,5}$/.test(to)&&!rows.some(v=>v.getState_Designator()===to),'位号无效或冲突')
      assert(await api.modify(e.id,{designator:to}),'位号更新失败')
    }else{
      const peer=rows.filter(v=>v.getState_Designator()===donor)
      assert(peer.length===1&&peer[0].getState_SupplierId()===to&&peer[0].getState_Footprint()?.uuid===e.fp,'参考物料变化')
      const p=peer[0],from=p.getState_OtherProperty(),otherProperty={}
      for(const key of ['Value','LCSC Part Name','Description','Datasheet','JLCPCB Part Class']) {
        assert(typeof from[key]==='string','参考物料缺少 '+key)
        otherProperty[key]=from[key]
      }
      // 4.1.128 clears the PCB supplier code when the manufacturer part changes.
      const manufacturerId=p.getState_ManufacturerId()
      assert(await api.modify(e.id,{manufacturerId,otherProperty}),'制造商料号更新失败')
      assert(await api.modify(e.id,{supplierId:to}),'供应商料号更新失败')
      const current=(await api.getAll()).find(v=>v.getState_PrimitiveId()===e.id)
      assert(current?.getState_SupplierId()===to&&current.getState_ManufacturerId()===manufacturerId&&current.getState_OtherProperty()?.Value===from.Value,'写后即时回读不一致')
    }
    const saved=await (isSch?eda.sch_Document:eda.pcb_Document).save()
    assert(saved===true,'文档保存失败')
    if(isSch){
      const result=await eda.sch_SourceDocument.waitForPersistReady({projectId:project.uuid,timeoutMs:60000})
      assert(result?.ok&&result.value?.timeout!==true,'原理图尚未落盘')
      assert((await eda.sch_Document.waitForAllDocsConsistent({timeoutMs:60000})).ok,'原理图未同步')
    }
  }
  return {written:true}
}
async function exportFiles(){
  await focus(pcbs[0])
  const m=eda.pcb_ManufactureData
  return {bom:await encode(await m.getBomFile('BOM','csv')),
    placement:await encode(await m.getPickAndPlaceFile('PnP','csv')),
    gerber:await encode(await m.getGerberFile('Gerber'))}
}
// Avoid broken multibyte sequences on Windows when CLI stdout crosses a pipe chunk.
if(action==='scan')return {action,data:JSON.stringify(await snapshot()).replace(/[^\x00-\x7f]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))}
if(action==='apply')return {action,data:await alter()}
if(action==='export')return {action,data:await exportFiles()}
throw Error('未知操作')
