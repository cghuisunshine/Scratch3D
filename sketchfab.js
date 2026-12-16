// Only contact Sketchfab when the visitor chooses to open a model.
const edwardId='fc463b4b7b9549aa92d9ec57206e729a'
const edwardURL='https://sketchfab.com/3d-models/edward-the-blue-engine-'+edwardId
function sketchfabID(value){
 let url
 try{url=new URL(value)}catch{return null}
 if(url.protocol!=='https:'||!['sketchfab.com','www.sketchfab.com'].includes(url.host))return null
 return url.pathname.match(/^\/(?:3d-models|models)\/(?:[^/]+-)?([a-f0-9]{32})(?:\/embed)?\/?$/i)?.[1].toLowerCase()
}

// Independent, hand-fitted solids, normalized to the same units as GLB imports.
function edwardPreset(version){
 const geometry=unpackSolid(edwardMeshes[version])
 const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
 for(const v of geometry.vertices)for(let i=0;i<3;i++){
  min[i]=Math.min(min[i],v[i]);max[i]=Math.max(max[i],v[i])
 }
 const scale=100/(max[0]-min[0])
 geometry.dims=max.map((v,i)=>(v-min[i])*scale)
 for(const v of geometry.vertices)for(let i=0;i<3;i++)v[i]=(v[i]-(i===2?min[i]:(min[i]+max[i])/2))*scale
 geometry.colors=[[23,124,191],[38,49,64],[192,43,42],[255,193,41],[161,173,182],[253,252,247],[196,205,212],[23,26,32],[218,210,190]]
 geometry.issues=['Fixed wheels. Check supports under the chassis and roof.'+(version==='full'?' Enlarge the train to preserve details.':'')]
 return geometry
}
function selectEdward(version){
 const item={name:version==='full'?'Edward with tender and coach':'Edward the Blue Engine',
  source:edwardURL,preset:version,glb:edwardPreset(version)}
 $('modal').close()
 select(item)
 $('view').scrollIntoView({block:'nearest'})
}
$('edwardVersion').onchange=()=>selectEdward($('edwardVersion').value)

function openSketchfab(value){
 const id=sketchfabID(value)
 if(!id){notice('linkProblem','Paste a Sketchfab 3D model URL.');return}
 const edward=id===edwardId
 const name=edward?'Edward the Blue Engine':'Sketchfab model'
 const source=edward?edwardURL:'https://sketchfab.com/models/'+id
 $('modal').classList.add('viewerDialog')
 modal(name,`
  <p><a href="${source}" target="_blank" rel="noopener noreferrer">Open on Sketchfab ↗</a>
  ${edward?' · Sea Land Air · Base model by james_ae86 · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>':''}</p>
  ${edward?'<div class="split edwardStart"><div><b>PenForm print model</b><small>Hand-built approximation · Works offline</small></div><button id=printEdward class=primary>Open 3D model</button></div>':''}
  <div id=viewerSlot></div>
  <small id=viewerStatus role=status>Loading the online viewer…</small>
  <div class=viewerChoices>
   <div><h3>Use the original mesh</h3><p>Sign in on Sketchfab and download the GLB. Import it here to resize and export STL.</p>
   <button class=primary id=chooseMesh>Import downloaded GLB</button></div>
   <div><h3>Use the current view</h3><p>Rotate to a side view. Smart 3D estimates a new shape from a single image.</p>
   ${edward?'<button class=link id=sideView disabled>Align side view</button>':''}<button id=captureModel disabled>Use view in Costume studio</button></div>
  </div>`)
 if(edward)on('printEdward',()=>selectEdward('engine'))
 const frame=document.createElement('iframe')
 frame.title=name+' · Sketchfab'
 frame.allowFullscreen=true
 // The viewer SDK runs in an opaque sandbox, separate from PenForm storage.
 frame.setAttribute('sandbox','allow-scripts allow-pointer-lock allow-same-origin')
 frame.src='data:text/html;charset=utf-8,'+encodeURIComponent(`<!doctype html><style>body{margin:0}iframe{border:0;width:100%;height:100%;position:absolute}</style>
 <iframe title="Interactive model" allowfullscreen></iframe>
 <script src="https://static.sketchfab.com/api/sketchfab-viewer-1.12.1.js"></script>
 <script>
 const frame=document.querySelector('iframe')
 const send=(type,image)=>parent.postMessage({type,image},'*')
 if(!window.Sketchfab)send('failed')
 else new Sketchfab('1.12.1',frame).init('${id}',{autostart:1,transparent:1,
  success(api){
   api.addEventListener('viewerready',()=>send('ready'))
   window.onmessage=e=>{
    if(e.source!==parent)return
    if(e.data==='side'){
     // Edward runs along the Y axis. Reset to a reproducible side elevation.
     const t=[2.83,8.07,.55],distance=Math.max(35,85*innerHeight/innerWidth)
     api.setCameraLookAt([t[0]-distance,t[1],t[2]],t,0)
    }
    if(e.data==='capture')api.getScreenShot(1800,Math.min(2400,Math.round(1800*innerHeight/innerWidth)),'image/png',(err,image)=>send(err?'error':'image',image))
   }
   api.start()
  },error(){send('failed')}
 })
 </script>`)
 $('viewerSlot').append(frame)
 const status=$('viewerStatus'),capture=$('captureModel')
 let pending=false,timer=setTimeout(fallback,30000)
 function fallback(){
  clearTimeout(timer)
  frame.removeAttribute('sandbox')
  frame.src='https://sketchfab.com/models/'+id+'/embed'
  status.textContent='Standard viewer only. Open the Sketchfab link above if the preview is blocked.'
  capture.disabled=true
 }
 async function receive(e){
  if(e.source!==frame.contentWindow||!frame.src.startsWith('data:'))return
  const {type,image}=e.data||{}
  if(type==='failed')return fallback()
  if(type==='ready'){
   clearTimeout(timer)
   if(edward){
    $('sideView').disabled=false
    on('sideView',()=>frame.contentWindow.postMessage('side','*'))
   }
   status.textContent='Drag to rotate · Scroll to zoom'
   capture.disabled=false
  }
  if(type==='error'){pending=false;clearTimeout(timer);status.textContent='Capture failed. Try another view.';capture.disabled=false}
  if(type!=='image'||!pending||typeof image!=='string'||!image.startsWith('data:image/png;base64,')||image.length>16000000)return
  try{
   pending=false
   const bytes=Uint8Array.from(atob(image.split(',')[1]),c=>c.charCodeAt(0))
   clearTimeout(timer)
   const art=singleArt(name+'.png',await trimView(bytes))
   const surface=await prepareArt(art,[newPart(art)],{...artDefaults(),smart:true})
   if(!frame.isConnected)return
   const item={name,art,lastArt:surface,artOnlyError:'Choose a conversion in Costume studio.',source}
   $('modal').addEventListener('close',()=>{select(item);showArt()},{once:true})
   $('modal').close()
  }catch(err){status.textContent=err.message;capture.disabled=false}
 }
 window.addEventListener('message',receive)
 on('captureModel',()=>{
  capture.disabled=true
  pending=true
  status.textContent='Capturing view…'
  timer=setTimeout(()=>{pending=false;status.textContent='No view received. Try again or import a GLB.';capture.disabled=false},12000)
  frame.contentWindow.postMessage('capture','*')
 })
 on('chooseMesh',()=>$('meshFile').click())
 $('meshFile').onchange=e=>{
  const file=e.target.files[0]
  if(file)load([file],source)
  e.target.value=''
 }
 $('modal').addEventListener('close',()=>{
  window.removeEventListener('message',receive)
  clearTimeout(timer);frame.remove();$('modal').classList.remove('viewerDialog')
  $('meshFile').onchange=null
 },{once:true})
}

// Crop empty transparent margins before the recognition pass downsamples the view.
async function trimView(bytes){
 const view=new DataView(bytes.buffer)
 check(bytes.length>24&&view.getUint32(0)===0x89504e47&&view.getUint32(16)*view.getUint32(20)<=6000000,'Invalid viewer image.')
 const img=await imageFrom(bytes,'png'),w=img.width,h=img.height
 const ctx=surfaceCanvas(w,h).getContext('2d',{willReadFrequently:true})
 ctx.drawImage(img,0,0)
 const pixels=ctx.getImageData(0,0,w,h).data
 let x0=w,y0=h,x1=0,y1=0
 for(let i=0;i<w*h;i++)if(pixels[i*4+3]>=100){
  const x=i%w,y=Math.floor(i/w)
  x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
 }
 check(x1>x0&&y1>y0,'No artwork visible. Rotate the view and try again.')
 const crop=surfaceCanvas(x1-x0+9,y1-y0+9)
 crop.getContext('2d').drawImage(img,4-x0,4-y0)
 const blob=await new Promise(resolve=>crop.toBlob(resolve))
 return new Uint8Array(await blob.arrayBuffer())
}

const edwardButton=document.createElement('button')
edwardButton.id='edward'
edwardButton.innerHTML='<span class="onlineCube">'+icon('cube')+'</span><div>Edward<small>Sketchfab ↗</small></div>'
edwardButton.onclick=()=>openSketchfab(edwardURL)
$('samples').append(edwardButton)
