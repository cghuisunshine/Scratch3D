// The editor and print workspace share triangles, but never mutate each other's geometry.
function printSTL(buffer){
 const view=new DataView(buffer),count=buffer.byteLength>=84?view.getUint32(80,true):0
 if(count&&84+50*count===buffer.byteLength){
  check(count<=250000,'Choose an STL with at most 250,000 triangles.')
  const data=new Float32Array(count*9)
  for(let i=0;i<count;i++)for(let j=0;j<9;j++)data[9*i+j]=view.getFloat32(96+50*i+4*j,true)
  return data
 }
 const text=new TextDecoder().decode(buffer).trim()
 check(/^solid\b/i.test(text)&&/\bendsolid\b/i.test(text),'Invalid or truncated STL file.')
 const values=[]
 let state=0
 for(let row of text.split(/[\r\n]+/)){
  const line=row.trim().toLowerCase()
  if(!line||!state&&/^(end)?solid\b/.test(line))continue
  if(!state&&/^facet normal\s/.test(line))state=1
  else if(state===1&&/^outer\s+loop$/.test(line))state=2
  else if(state>=2&&state<=4&&/^vertex\s/.test(line)){
   const v=line.split(/\s+/).slice(1).map(Number)
   check(v.length===3&&values.length<2250000,'Invalid STL vertex or more than 250,000 triangles.')
   values.push(...v);state++
  }else if(state===5&&line==='endloop')state=6
  else if(state===6&&line==='endfacet')state=0
  else throw Error('Malformed ASCII STL. Export a closed triangle mesh.')
 }
 check(!state&&values.length,'STL has missing triangles.')
 return new Float32Array(values)
}
function printCube(){
 const v=[]
 for(let i=0;i<3;i++)for(let sign of [-1,1]){
  for(let [u,w] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
   const p=[];p[i]=sign*10;p[(i+1)%3]=u*sign*10;p[(i+2)%3]=w*10;v.push(...p)
  }
 }
 return new Float32Array(v)
}
function printBounds(v){
 const min=[Infinity,Infinity,Infinity],max=min.map(n=>-n)
 for(let i=0;i<v.length;i++){
  check(Number.isFinite(v[i]),'Invalid vertex coordinates.')
  const a=i%3;min[a]=Math.min(min[a],v[i]);max[a]=Math.max(max[a],v[i])
 }
 return {min,size:max.map((n,i)=>n-min[i])}
}
function checkPrintMesh(v){
 const ids=new Map(),edges=new Map()
 let volume=0
 for(let i=0;i<v.length;i+=9){
  const face=[]
  for(let j=i;j<i+9;j+=3){
   const key=v[j]+','+v[j+1]+','+v[j+2]
   if(!ids.has(key))ids.set(key,ids.size)
   face.push(ids.get(key))
  }
  const [a,b,c,d,e,f,g,h,k]=v.subarray(i,i+9)
  const nx=(e-b)*(k-c)-(f-c)*(h-b),ny=(f-c)*(g-a)-(d-a)*(k-c),nz=(d-a)*(h-b)-(e-b)*(g-a)
  check(nx||ny||nz,'Collapsed triangle. Repair the mesh before slicing.')
  volume+=nx*a+ny*b+nz*c
  for(let j=0;j<3;j++){
   const from=face[j],to=face[(j+1)%3],key=Math.min(from,to)*1000000+Math.max(from,to)
   const direction=from<to?1:-1
   if(edges.has(key)){
    check(edges.get(key)===-direction,'Overlapping edges or reversed faces. Repair the mesh before slicing.')
    edges.set(key,0)
   }else edges.set(key,direction)
  }
 }
 for(const edge of edges.values())check(!edge,'Open mesh. Close holes or add a backing plate before slicing.')
 check(Math.abs(volume)>1e-6,'This mesh has no solid volume.')
 if(volume<0)for(let i=0;i<v.length;i+=9)for(let j=i;j<i+3;j++)
  [v[j],v[j+3]]=[v[j+3],v[j]]
}

const openPrint=(()=>{
 const desk=$('printDesk'),view=$('plateView'),run=$('runPrint'),layer=$('layer')
 let source,placed,bounds,filename,worker,job=0,result,timer,watch,engine,rotation,pitch,magnify,drag
 const value=id=>$(id).valueAsNumber
 function stop(){
  clearInterval(timer);timer=null;$('playLayers').textContent='Play'
 }
 function invalidate(){
  job++;worker?.terminate();worker=null;clearTimeout(watch);stop()
  result=null;$('reviewLayers').hidden=$('printReady').hidden=$('printProgress').hidden=true
  $('confirm').checked=false;$('gc').disabled=true
  run.textContent='Slice model';run.classList.add('primary')
  $('plateHint').textContent='Drag to orbit · Scroll to zoom · 10 mm grid'
  notice('printError','')
 }
 function place(){
  if(!source)return
  invalidate();run.disabled=true;placed=null
  try{
   for(const el of desk.querySelectorAll('input[type=number]'))
    check(el.value&&el.validity.valid,el.parentNode.textContent.trim()+' must be between '+el.min+' and '+el.max+'.')
   const scale=value('pScale')/100,{min,size}=bounds
   const [w,h,z]=size.map(n=>n*scale),x=value('pX'),y=value('pY')
   $('printDims').textContent=[w,h,z].map(n=>+n.toFixed(2)).join(' × ')+' mm'
   const shift=[-min[0]-size[0]/2,-min[1]-size[1]/2,-min[2]]
   placed=source.map((n,i)=>(n+shift[i%3])*scale)
   check(w>0&&h>0&&z>=+$('pLayer').value,'Increase the thickness or use a smaller layer height.')
   check(w/2+Math.abs(x)<=110&&h/2+Math.abs(y)<=110&&z<=250,'Outside the 220 × 220 × 250 mm build volume. Centre or scale down.')
   const gap=$('pAdhesion').value==='none' ? .25 : 3
   check(x-w/2>=-104+gap&&x+w/2<=110-gap&&h/2+Math.abs(y)<=110-gap,'Leave space for the purge line and adhesion. Move or scale down the model.')
   run.disabled=false
  }catch(e){notice('printError',e.message)}
  drawPlate()
 }
 function resetView(){rotation=.32;pitch=.76;magnify=1;drawPlate()}
 function use(name,vertices,warnings=[]){
  invalidate();source=null;placed=null;run.disabled=true
  $('printName').textContent=name;$('printDims').textContent=''
  filename=name.replace(/[^A-Za-z0-9_-]/g,'').slice(0,16)||'model'
  notice('printWarning',warnings.join(' '))
  try{
   check(vertices.length&&vertices.length<=2250000,'Choose a model with 1 to 250,000 triangles.')
   bounds=printBounds(vertices)
   checkPrintMesh(vertices)
   source=vertices
   $('pX').value=$('pY').value=0;$('pScale').value=100
   place()
  }catch(e){notice('printError',e.message)}
  resetView()
 }
 function activeModel(){
  if(!model)return
  const vertices=new Float32Array(model.tris.length*9)
  let i=0
  for(const tri of model.tris)for(const p of tri){vertices.set(p,i);i+=3}
  use(current.name,vertices,model.issues)
 }
 function cube(){use('20 mm cube',printCube())}
 async function importFile(file){
  invalidate();source=null;placed=null;run.disabled=true
  const id=job
  $('printName').textContent=file.name;$('printDims').textContent=''
  notice('printWarning','');drawPlate()
  try{
   check(file.size<=32000000,'Choose an STL under 32 MB.')
   const buffer=await file.arrayBuffer()
   if(id===job)use(file.name.replace(/\.stl$/i,''),printSTL(buffer))
  }catch(e){if(id===job)notice('printError',e.message)}
 }
 function turn(a){
  if(!source)return
  const b=(a+1)%3,c=(a+2)%3
  for(let i=0;i<source.length;i+=3){
   const t=source[i+b];source[i+b]=-source[i+c];source[i+c]=t
  }
  bounds=printBounds(source);place()
 }
 function drawPlate(){
  if(!desk.open)return
  const w=view.clientWidth,h=view.clientHeight,d=Math.min(devicePixelRatio,2)
  view.width=w*d;view.height=h*d
  const ctx=view.getContext('2d')
  ctx.scale(d,d);ctx.translate(w/2,h/2)
  if(!placed)return
  const dx=value('pX'),dy=value('pY')
  const [width,depth,height]=bounds.size.map(n=>n*value('pScale')/100)
  const a=result?0:rotation,t=result?Math.PI/2:pitch
  const ca=Math.cos(a),sa=Math.sin(a),st=Math.sin(t),ct=Math.cos(t)
  const span=220*(Math.abs(ca)+Math.abs(sa))
  const scale=result ? Math.min(w/(width+14),h/(depth+14))*magnify:
   .91*Math.min(w/span,h/(span*st+height*ct))*magnify
  ctx.scale(scale,scale)
  ctx.translate(result?-dx:0,result?dy:height*ct/2)
  ctx.save();ctx.transform(ca,sa*st,sa,-ca*st,0,0)
  ctx.fillStyle='white';ctx.fillRect(-110,-110,220,220)
  ctx.fillStyle='#ffebdc';ctx.fillRect(-110,-110,6,220)
  ctx.lineWidth=1/scale
  for(let n=-110;n<=110;n+=10){
   ctx.strokeStyle=n%50?'#e4e3ef':'#c7c5db'
   ctx.beginPath();ctx.moveTo(n,-110);ctx.lineTo(n,110);ctx.moveTo(-110,n);ctx.lineTo(110,n);ctx.stroke()
  }
  ctx.restore()
  if(result){
   const k=+layer.value,m=result.layers[k-1]
   $('layerText').textContent=k+' / '+result.layers.length+' · '+(k*+$('pLayer').value).toFixed(2)+' mm'
   for(const kind of [3,2,1,0]){
    ctx.strokeStyle=['#6243dc','#09877f','#dc651e','#9594ac'][kind]
    ctx.lineWidth=kind===3 ? .8/scale : Math.max(.4,1/scale)
    ctx.beginPath()
    for(let i=0;i<m.length;i+=5)if(m[i+4]===kind){
     ctx.moveTo(m[i]-110,110-m[i+1]);ctx.lineTo(m[i+2]-110,110-m[i+3])
    }
    ctx.stroke()
   }
   return
  }
  const faces=[]
  for(let i=0;i<placed.length;i+=9){
   const f=[];let distance=0
   for(let j=i;j<i+9;j+=3){
    const x=placed[j]+dx,y=placed[j+1]+dy,z=placed[j+2],back=y*ca-x*sa
    f.push(x*ca+y*sa,-back*st-z*ct);distance+=z*st-back*ct
   }
   const [x,y,u,v,r,s]=f
   if((u-x)*(s-y)-(v-y)*(r-x)>=0)continue
   const [A,B,C,D,E,F,G,H,I]=placed.subarray(i,i+9)
   const nx=(E-B)*(I-C)-(F-C)*(H-B),ny=(F-C)*(G-A)-(D-A)*(I-C),nz=(D-A)*(H-B)-(E-B)*(G-A)
   f.push(distance,Math.round(54+16*(nz-.5*nx-.3*ny)/Math.hypot(nx,ny,nz)));faces.push(f)
  }
  faces.sort((a,b)=>a[6]-b[6]);ctx.lineWidth=.6/scale
  for(const [x,y,u,v,r,s,,light] of faces){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.lineTo(r,s);ctx.closePath()
   ctx.fillStyle=ctx.strokeStyle='hsl(252 68% '+light+'%)';ctx.fill();ctx.stroke()
  }
 }
 function loadEngine(){
  if(!engine)engine=new Promise((resolve,reject)=>{
   const s=document.createElement('script');s.src='kiri-fdm.js'
   s.onload=resolve;s.onerror=()=>{engine=null;reject(Error('Cannot load kiri-fdm.js. Keep all PenForm files together.'))}
   document.head.append(s)
  })
  return engine
 }
 async function sliceModel(){
  if(!$('printProgress').hidden){place();return}
  place()
  if(run.disabled)return
  const id=job
  function error(message){
   if(job!==id)return
   invalidate();notice('printError',message||'Slicing failed. Check the mesh or reduce its size.')
  }
  $('printProgress').hidden=false;$('printProgress').value=0;run.textContent='Cancel slicing'
  watch=setTimeout(()=>error('Slicing timed out. Reduce the model complexity and try again.'),180000)
  try{
   await loadEngine()
   if(job!==id)return
   const url=URL.createObjectURL(new Blob(['(',kiriFDM.toString(),').call(self);(',sliceWorker.toString(),')()'],{type:'text/javascript'}))
   try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
   worker.onerror=e=>error(e.message)
   worker.onmessage=({data})=>{
    if(job!==id)return
    if(data.error)return error(data.error)
    if(data.progress!=null){$('printProgress').value=data.progress;return}
    clearTimeout(watch);worker.terminate();worker=null
    result=data;layer.max=data.layers.length;layer.value=1
    $('printProgress').hidden=true;$('reviewLayers').hidden=$('printReady').hidden=false
    run.textContent='Back to placement';run.classList.remove('primary')
    const minutes=Math.ceil(data.seconds/60)
    $('printStats').textContent=data.layers.length+' layers · About '+(minutes>=60?Math.floor(minutes/60)+' h ':'')+minutes%60+' min · '+(data.fil/1000).toFixed(2)+' m PLA ('+(data.fil*.00298).toFixed(1)+' g) · Heating excluded'
    $('plateHint').textContent='Top view · Scroll to zoom · Purge line excluded'
    resetView()
   }
   worker.postMessage({vertices:placed,x:value('pX'),y:value('pY'),height:bounds.size[2]*value('pScale')/100,
    layer:+$('pLayer').value,infill:value('pFill'),bed:value('pBed'),nozzle:value('pNozzle'),
    support:$('pSupport').value==='Auto',adhesion:$('pAdhesion').value})
  }catch(e){error(e.message)}
 }
 on('useCube',cube);on('useModel',activeModel);on('centrePlate',()=>{$('pX').value=$('pY').value=0;place()})
 for(const [i,a] of ['X','Y','Z'].entries())on('turn'+a,()=>turn(i))
 for(const input of desk.querySelectorAll('input[type=number],select'))input.oninput=place
 on('runPrint',()=>result?place():sliceModel())
 on('useSTL',()=>$('stlFile').click())
 $('stlFile').onchange=e=>{if(e.target.files[0])importFile(e.target.files[0]);e.target.value=''}
 $('confirm').onchange=()=>$('gc').disabled=!$('confirm').checked
 on('gc',()=>{if(result&&$('confirm').checked)save(filename+'.gcode',result.g)})
 layer.oninput=()=>{stop();drawPlate()}
 on('playLayers',()=>{
  if(timer)return stop()
  if(+layer.value===+layer.max)layer.value=1
  $('playLayers').textContent='Pause'
  timer=setInterval(()=>{layer.stepUp();drawPlate();if(layer.value===layer.max)stop()},160)
 })
 on('fitPlate',resetView)
 view.onpointerdown=e=>{view.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,rotation,pitch]}
 view.onpointermove=e=>{
  if(!drag||result)return
  rotation=drag[2]+(e.clientX-drag[0])*.01;pitch=Math.max(.12,Math.min(Math.PI/2,drag[3]+(e.clientY-drag[1])*.01));drawPlate()
 }
 view.onlostpointercapture=()=>drag=null
 view.onwheel=e=>{e.preventDefault();magnify=Math.min(8,Math.max(.25,magnify*Math.exp(-e.deltaY*.001)));drawPlate()}
 new ResizeObserver(drawPlate).observe(view)
 on('closePrint',()=>desk.close())
 desk.onclose=()=>{invalidate();source=placed=null}
 desk.ondrop=e=>{e.stopPropagation();e.preventDefault();document.body.classList.remove('drag');if(e.dataTransfer.files[0])importFile(e.dataTransfer.files[0])}
 on('slice',()=>openPrint())
 return file=>{
  desk.showModal();$('useModel').disabled=!model
  if(file)importFile(file);else if(model)activeModel();else cube()
 }
})()
