const shapeNames={box:'Box',rounded:'Rounded box',ellipsoid:'Sphere / ellipsoid',disk:'Cylinder · front',barrel:'Cylinder · horizontal',post:'Cylinder · upright',wheel:'Wheel with hub',wedge:'Wedge',pyramid:'Pyramid',profile:'Rounded outline'}
const smartFields={width:'Width',height:'Height',depth:'Depth',angle:'Turn (°)',x:'X · right',y:'Y · back',z:'Z · up'}
const isSmart=item=>!item.train&&!!item.surface?.smart
const isSolid=item=>!!item.glb||item.train||isSmart(item)

function suggestLayers(art){
 const candidates=art.targets.map((t,i)=>({t,i})).filter(({t})=>!t.isStage&&!/thumbnail|backdrop|background|title screen|缩略图|背景/i.test(t.name))
 const visible=candidates.filter(({t})=>t.visible!==false)
 const selected=(visible.length?visible:candidates.slice(0,1)).sort((a,b)=>(a.t.layerOrder||0)-(b.t.layerOrder||0))
 const anchor=selected.find(({t})=>/body|car|train|cab|torso|house|robot/i.test(t.name))||selected[0]
 if(!anchor)throw Error('Choose a sprite in Costume studio. Backdrops and thumbnails are skipped.')
 const nearby=selected.filter(({t})=>t===anchor.t||Math.hypot((t.x||0)-(anchor.t.x||0),(t.y||0)-(anchor.t.y||0))<=150)
 if(nearby.indexOf(anchor)>=8)nearby[7]=anchor
 return nearby.slice(0,8).map(({i})=>newPart(art,i))
}

function runSmart(data){
 const dialog=$('building')
 if(dialog.open)return Promise.reject(new Error('Another build is in progress.'))
 return new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(new Blob(['('+smartWorker.toString()+')()'],{type:'text/javascript'}))
  let worker
  try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
  function done(result,error){
   worker.terminate();dialog.close();dialog.oncancel=null;$('stopBuild').onclick=null
   if(error)reject(new Error(error))
   else resolve(result)
  }
  $('buildStatus').textContent='Reading layers…'
  dialog.showModal()
  dialog.oncancel=e=>{e.preventDefault();done(null,'Build cancelled.')}
  on('stopBuild',()=>done(null,'Build cancelled.'))
  worker.onerror=e=>done(null,e.message||'Worker unavailable. Try Relief.')
  worker.onmessage=({data})=>{
   if(data.message)$('buildStatus').textContent=data.message
   else done(data,data.error)
  }
  worker.postMessage(data)
 })
}
async function reconstruct(surface){
 const smart=await runSmart({layers:surface.layers})
 smart.defaults=smart.parts.map(p=>({...p}))
 return {...surface,smart}
}

function smartModel(smart,size){
 const {positions,indices,dims,issues,volume}=smart,k=size/100
 const vertices=[],faces=[],normals=[],tris=[]
 for(let i=0;i<positions.length;i+=3)vertices.push([positions[i],positions[i+1],positions[i+2]])
 const scaled=vertices.map(v=>v.map(x=>x*k))
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2]
  faces.push([a,b,c]);tris.push([scaled[a],scaled[b],scaled[c]])
  normals.push([smart.normals[i],smart.normals[i+1],smart.normals[i+2]])
 }
 const [w,h,depth]=dims.map(v=>v*k)
 return {w,h,depth,volume:volume*k**3,tris,issues,geometry:{vertices,faces,normals,paint:smart.paint,dims,colors:smart.parts.map(p=>p.rgb)}}
}

for(const [value,label] of Object.entries(shapeNames))$('geometry').add(new Option(label,value))
for(const [key,title] of Object.entries(smartFields)){
 const label=document.createElement('label'),input=document.createElement('input')
 input.id='part-'+key;input.type='number';input.step='.1';input.required=true
 input.min=key==='angle'?-360:key.length===1?-150:1
 input.max=key==='angle'?360:150
 label.textContent=title;label.append(input);$('partFields').append(label)
}
function syncSmart(){
 const enabled=isSmart(current)
 $('smartPanel').hidden=!enabled
 $('colorLabel').hidden=$('colors').hidden=enabled
 $('partEditor').open=false
 if(!enabled)return
 const {parts,ai}=current.surface.smart
 $('geometry').querySelector('[value=profile]').disabled=!!ai
 $('cutControl').hidden=!ai
 $('compareMode').hidden=current.hasTrain||(!ai&&!current.versions?.ai)
 $('compareMode').textContent=ai?'View offline Smart 3D':'View previous AI model'
 $('aiRefine').textContent=ai?'Generate again with AI':'Refine with AI'
 $('component').replaceChildren(...parts.map((p,i)=>new Option((i+1)+' · '+p.name+' / '+shapeNames[p.kind],i)))
 $('componentCount').textContent='Edit components ('+parts.length+')'
 fillComponent()
}
function fillComponent(){
 const p=current.surface.smart.parts[+$('component').value]
 $('geometry').value=p.kind
 $('mirror').checked=p.pair
 $('cut').checked=!!p.cut
 for(const key of Object.keys(smartFields))$('part-'+key).value=p[key]
 paint()
}
$('partEditor').ontoggle=()=>paint()
$('component').onchange=fillComponent
async function editComponent(reset){
 const item=current,old=item.surface.smart,id=+$('component').value
 const parts=old.parts.slice(),p={...parts[id]}
 p.kind=$('geometry').value;p.pair=$('mirror').checked;p.cut=!!old.ai&&$('cut').checked
 for(const key of Object.keys(smartFields)){
  const field=$('part-'+key)
  if(!reset&&!field.reportValidity())return
  p[key]=+field.value
 }
 parts[id]=reset?{...old.defaults[id]}:p
 try{
  check(parts.some(p=>!p.cut),'Keep at least one solid component.')
 const smart=await runSmart({parts,ai:old.ai})
 smart.ai=old.ai
  smart.defaults=old.defaults
  item.surface={...item.surface,smart}
  if(item!==current)return
  $('component').selectedOptions[0].textContent=(id+1)+' · '+parts[id].name+' / '+shapeNames[parts[id].kind]
  update();fillComponent()
 }catch(e){notice('warning',e.message+' Previous model retained.')}
}
on('applyComponent',()=>editComponent(false))
on('resetComponent',()=>editComponent(true))
