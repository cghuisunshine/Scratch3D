const artDefaults=()=>({alpha:100,dark:155,white:false,relief:true})
function singleArt(name,bytes){
 let format=name.toLowerCase().endsWith('.png')?'png':'svg',id='single.'+format
 return {targets:[{name,currentCostume:0,costumes:[{name,md5ext:id,dataFormat:format}]}],assets:{[id]:bytes}}
}
function describeArt(item){
 if(isSmart(item))return (item.surface.smart.ai?'Smart 3D with AI · ':'Smart 3D · ')+item.surface.smart.parts.length+' estimated components'
 if(item.train)return '3D preset · Six fixed wheels · Hollow cab'
 return item.surface.sources.join(' + ')+' · '+(item.surface.options.relief?'Tonal relief':'Silhouette')+(model?.simplified?' · fine details simplified':'')
}
function surfaceMode(surface){
 if(!surface)return null
 if(surface.smart)return surface.smart.ai?'ai':'smart'
 return surface.options.relief?'relief':'sil'
}
function syncConversion(item){
 const menu=$('trainMode')
 $('trainSettings').hidden=!item.art
 if(!item.art)return
 $('conversionLabel').textContent=item.hasTrain?'Thomas model':'Conversion'
 const mode=item.train?'solid':surfaceMode(item.surface)||(item.lines?'pen':'')
 menu.replaceChildren()
 if(!mode)menu.add(new Option('Choose conversion','',false,true))
 if(item.hasTrain)menu.add(new Option('Freestanding train','solid'))
 if(item.lines)menu.add(new Option('Pen drawing','pen'))
 menu.add(new Option('Smart 3D','smart'))
 menu.add(new Option('Smart 3D with AI','ai'))
 menu.add(new Option('Costume relief','relief'))
 menu.add(new Option('Flat silhouette','sil'))
 menu.value=mode
}
function syncMode(){
 const mesh=!!current.glb
 let art=!!current.surface||!!current.train||mesh
 $('edwardSettings').hidden=!current.preset
 if(current.preset)$('edwardVersion').value=current.preset
 $('meshCredit').hidden=!current.source
 $('meshLink').href=current.source||''
 $('meshAuthor').hidden=!current.source||current.source!==edwardURL
 $('two').hidden=mesh
 $('artBar').hidden=!current.art
 $('usePen').hidden=!current.lines||!art
 $('artInfo').textContent=mesh?'Imported GLB':art?describeArt(current):current.lines?'Pen paths':'Choose artwork'
 $('penShape').hidden=art
 $('stroke').parentElement.hidden=art
 syncConversion(current)
 syncSmart()
 if(mesh)$('colorLabel').hidden=$('colors').hidden=true
 $('trainNote').hidden=!current.train
 $('artOpen').hidden=!current.art||!!current.train
 $('height').parentElement.hidden=isSolid(current)
 $('backing').hidden=!art||isSolid(current)
 $('colorLabel').textContent=current.train?'Body colour':'Preview colour'
 $('slice').hidden=art
 $('slice').style.display=art?'none':''
 if(art)$('plateArt').checked=!!current.plate
 $('two').lastChild.textContent=art?'Artwork':'2D drawing'
}
function initialParts(item){
 if(item.hasTrain)return trainParts(item.art)
 if(item.lines)return [newPart(item.art,item.penIndex)]
 return suggestLayers(item.art)
}
function usePen(){
 current.lastArt=current.surface
 current.surface=null
 current.train=false
 select(current)
}
async function chooseConversion(mode,refresh=false){
 const item=current
 if(!mode)return
 if(mode==='pen')return usePen()
 const previous=item.surface||item.lastArt
 const previousMode=surfaceMode(previous)
 $('trainMode').disabled=true
 try{
 let next=previous
 if(mode==='solid'){
 if(!next)next=await prepareArt(item.art,initialParts(item),artDefaults())
 }else if(refresh||mode!==previousMode){
 if(!refresh&&item.versions?.[mode])next=item.versions[mode]
 else if(mode==='ai'&&previous)next=await aiReconstruct(previous)
 else{
 const parts=previous?.parts||initialParts(item)
 const options={...(previous?.options||artDefaults()),smart:mode==='smart'||mode==='ai',ai:mode==='ai',relief:mode!=='sil'}
 const surface=await prepareArt(item.art,parts,options)
 if(current!==item)return
 next=mode==='ai'?await aiReconstruct(surface):mode==='smart'?await reconstruct(surface):surface
 }
 }
 if(current!==item)return
 if(!next){syncConversion(item);return}
 if(previous&&previous!==next&&previousMode!==mode){
 item.versions??={}
 item.versions[previousMode]=previous
 }
 item.surface=next;item.lastArt=null;item.train=mode==='solid'
 select(item)
 }catch(e){
 if(item===current){
 syncConversion(item)
 notice('warning',e.message+(model?' Previous model retained.':' Open Costume studio to select artwork.'))
 }
 }finally{$('trainMode').disabled=false}
}
$('trainMode').onchange=()=>chooseConversion($('trainMode').value)
on('aiRefine',()=>chooseConversion('ai',true))
on('compareMode',()=>chooseConversion(current.surface.smart.ai?'smart':'ai'))
// Give imported Pen projects a selectable costume made from their actual
// strokes. Scratch often uses a blank or tiny sprite to draw the entire scene.
function addPenArtwork(item){
 const xs=item.lines.flatMap(l=>[l[0],l[2]]),ys=item.lines.flatMap(l=>[l[1],l[3]])
 const left=Math.min(...xs),top=Math.max(...ys)
 const w=Math.max(...xs)-left,h=top-Math.min(...ys),k=800/(Math.max(w,h)||1)
 const path=item.lines.map(([x,y,u,v])=>'M'+(x-left)*k+' '+(top-y)*k+'L'+(u-left)*k+' '+(top-v)*k).join('')
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+(w*k+32)+'" height="'+(h*k+32)+'"><path transform="translate(16 16)" fill="none" stroke="#6243dc" stroke-width="22" stroke-linecap="round" d="'+path+'"/></svg>'
 const art=item.art??={targets:[],assets:{}}
 const key='penform-drawing.svg'
 art.assets[key]=strToU8(svg)
 item.penIndex=art.targets.length
 art.targets.push({name:'Pen drawing',currentCostume:0,costumes:[{name:'Traced strokes',md5ext:key,dataFormat:'svg'}]})
}
async function importItem(f,source){
 let bytes=new Uint8Array(await f.arrayBuffer()),item={name:f.name.replace(/\.(sb3|svg|png)$/i,'')}
 if(/\.glb$/i.test(f.name))return {name:f.name.slice(0,-4),glb:readGLB(bytes),source}
 if(/\.(png|svg)$/i.test(f.name))item.art=singleArt(f.name,bytes)
 else{
 let p=read(bytes)
 try{item.lines=trace(p)}catch(e){item.penError=e.message}
 try{item.art=artwork(p,bytes)}catch(e){if(!item.lines)throw e}
 }
 if(item.lines)addPenArtwork(item)
 else{
 // Match both V2 assets, so unrelated projects named Thomas keep their own artwork.
 const parts=trainParts(item.art)
 if(parts){item.hasTrain=true;item.plate=true}
 try{
 const selected=parts||suggestLayers(item.art)
 const surface=await prepareArt(item.art,selected,{...artDefaults(),smart:true})
 item.surface=await reconstruct(surface)
 }catch(e){
 item.artOnlyError=e.message+' Open Costume studio to choose layers or Relief.'
 }
 }
 return item
}
function showArt(){
 let item=current,art=item.art
 if(!art)return
 let prior=item.surface||item.lastArt
 let parts=prior?prior.parts.map(p=>({...p})):[newPart(art)],options={...(prior?.options||{...artDefaults(),smart:true})}
 let index=0,revision=0,ready=null,timer
 $('modal').classList.add('editor')
 $('modal').addEventListener('close',()=>{clearTimeout(timer);revision++;$('modal').classList.remove('editor')},{once:true})
 modal('Costume studio',`
 <p>This uses saved artwork and skips animation and scripts. Choose a costume or combine sprites. Drag the selected layer to position it.</p>
 <div class="studio">
 <div><div class="artboard"><canvas id=board width=720 height=480 aria-label="Costume arrangement"></canvas></div>
 <div class="split readout"><small id=sourceType role=status></small><button class=link id=restorePart>Reset position</button></div>
 <div id=artProblem class=notice hidden></div>
 <div class=layers id=layerList></div>
 <div class=split><button id=addPart>+ Add layer</button><button id=deletePart class=link>Remove selected</button></div></div>
 <div class=fields>
 <label for=sprite>Sprite</label><select id=sprite></select>
 <label for=costume>Costume</label><div class=row><button id=prevFrame aria-label="Previous costume">‹</button><select id=costume></select><button id=nextFrame aria-label="Next costume">›</button></div>
 <div class=pair><label>X offset<input type=number id=posx min=-2000 max=2000></label><label>Y offset<input type=number id=posy min=-2000 max=2000></label></div>
 <div class=pair><label>Scale (%)<input id=scalePart type=number min=1 max=1000></label><label>Turn (°)<input id=turnPart type=number min=-360 max=360></label></div>
 <div id=levelBox><label for=levelPart>Layer height</label><select id=levelPart><option value=1>1 · Base</option><option value=2>2 · Middle</option><option value=3>3 · High</option><option value=4>4 · Top</option></select>
 <small>Higher levels sit above lower ones. Layers at the same height merge.</small></div>
 <hr><label for=method>Conversion</label><select id=method><option value=smart>Smart 3D</option><option value=ai>Smart 3D with AI</option><option value=tone>Relief from dark areas</option><option value=sil>Flat silhouette</option></select>
 <small id=estimateNote>Build to estimate shapes and depth. Rebuilding from layers replaces component edits.</small>
 <div id=tones><label for=darkness>Detail threshold</label><input id=darkness type=range min=70 max=245></div>
 <label class=check><input type=checkbox id=white>Remove white background</label>
 <div id=opacityBox><label for=opacity>Opacity threshold</label><input id=opacity type=range min=1 max=254></div>
 <button class="primary full" id=applyArt disabled>Build 3D model</button></div></div>`)
 let board=$('board'),ctx=board.getContext('2d'),ratio=1,dragging
 let fields={posx:'x',posy:'y',scalePart:'scale',turnPart:'angle',levelPart:'level'}
 art.targets.forEach((t,i)=>$('sprite').add(new Option((t.isStage?'Backdrop · ':'')+t.name,i)))
 function buttons(){
 $('layerList').replaceChildren()
 parts.forEach((p,i)=>{
 let b=document.createElement('button');b.textContent=(i+1)+' · '+art.targets[p.i].name+' / '+(p.frame+1)
 active(b,i===index);b.onclick=()=>{index=i;fieldsSync();paintBoard()};$('layerList').append(b)
 })
 $('deletePart').disabled=parts.length===1;$('addPart').disabled=parts.length>=8
 }
 function fieldsSync(){
 let p=parts[index],t=art.targets[p.i]
 $('sprite').value=p.i;$('costume').replaceChildren()
 t.costumes.forEach((c,i)=>$('costume').add(new Option((i+1)+' · '+c.name+' ('+c.dataFormat.toUpperCase()+')',i)))
 $('costume').value=p.frame;$('prevFrame').disabled=!p.frame;$('nextFrame').disabled=p.frame>=t.costumes.length-1
 for(let [id,key] of Object.entries(fields))$(id).value=p[key]
 $('method').value=options.ai?'ai':options.smart?'smart':options.relief?'tone':'sil'
 $('applyArt').textContent=options.ai?'Review AI request':'Build 3D model'
 $('estimateNote').textContent=options.ai?'Review the image before sending. Estimates can be edited locally.':'Build to estimate shapes and depth. Rebuilding from layers replaces component edits.'
 $('levelBox').hidden=!!options.smart;$('estimateNote').hidden=!options.smart
 $('tones').hidden=options.smart||!options.relief
 $('white').checked=options.white;$('opacity').value=options.alpha;$('darkness').value=options.dark
 buttons()
 }
 function paintBoard(dx=0,dy=0){
 ctx.clearRect(0,0,720,480)
 if(!ready)return
 let img=ready.preview
 ratio=Math.min(660/img.width,420/img.height)
 let left=(720-img.width*ratio)/2,top=(480-img.height*ratio)/2
 ctx.drawImage(img,left,top,img.width*ratio,img.height*ratio)
 let place=ready.placements[index]
 if(!place)return
 let {mat:[a,b,c,d,x,y],w,h}=place
 ctx.save();ctx.translate(left+dx,top+dy);ctx.scale(ratio,ratio);ctx.strokeStyle='#6243dc';ctx.lineWidth=2/ratio;ctx.setLineDash([7/ratio,6/ratio])
 ctx.beginPath();for(let [u,v] of [[0,0],[w,0],[w,h],[0,h]])ctx.lineTo(a*u+c*v+x,b*u+d*v+y)
 ctx.closePath();ctx.stroke();ctx.restore()
 }
 function schedule(){
 let v=++revision;clearTimeout(timer);ready=null
 $('applyArt').disabled=true;notice('artProblem','');$('sourceType').textContent='Reading artwork…'
 timer=setTimeout(async()=>{
 try{
 let next=await prepareArt(art,parts.map(p=>({...p})),{...options})
 if(v!==revision)return
 ready=next;paintBoard()
 $('sourceType').textContent=next.sources.join(' + ');$('opacityBox').hidden=!options.smart&&!next.sources.some(a=>a.includes('traced'))&&!options.relief
 $('applyArt').disabled=false
 }catch(e){if(v===revision){paintBoard();notice('artProblem',e.message);$('sourceType').textContent='Choose another frame'}}
 },75)
 }
 $('sprite').onchange=()=>{parts[index]=newPart(art,+$('sprite').value,parts[index].level);fieldsSync();schedule()}
 function changeFrame(i){parts[index].frame=i;fieldsSync();schedule()}
 $('costume').onchange=()=>changeFrame(+$('costume').value)
 on('prevFrame',()=>changeFrame(parts[index].frame-1));on('nextFrame',()=>changeFrame(parts[index].frame+1))
 for(let [id,key] of Object.entries(fields))$(id).onchange=()=>{
 let v=+$(id).value
 if(id!=='levelPart')v=Math.max(+$(id).min,Math.min(+$(id).max,v))
 parts[index][key]=v;$(id).value=v;schedule()
 }
 on('restorePart',()=>{Object.assign(parts[index],{x:0,y:0,scale:100,angle:0});fieldsSync();schedule()})
 on('addPart',()=>{let i=art.targets.findIndex((t,j)=>!t.isStage&&!parts.some(p=>p.i===j));parts.push(newPart(art,i===-1?parts[index].i:i,Math.min(4,parts.length+1)));index=parts.length-1;fieldsSync();schedule()})
 on('deletePart',()=>{parts.splice(index,1);index=Math.max(0,index-1);fieldsSync();schedule()})
 $('method').onchange=()=>{options.ai=$('method').value==='ai';options.smart=options.ai||$('method').value==='smart';options.relief=$('method').value!=='sil';fieldsSync();schedule()}
 $('white').onchange=()=>{options.white=$('white').checked;schedule()}
 $('opacity').oninput=()=>{options.alpha=+$('opacity').value;schedule()}
 $('darkness').oninput=()=>{options.dark=+$('darkness').value;schedule()}
 board.onpointerdown=e=>{if(!ready)return;board.setPointerCapture(e.pointerId);dragging=[e.clientX,e.clientY]}
 board.onpointermove=e=>{if(!dragging||!ready)return;let k=720/board.clientWidth;paintBoard((e.clientX-dragging[0])*k,(e.clientY-dragging[1])*k)}
 board.onpointercancel=()=>{dragging=null;paintBoard()}
 board.onpointerup=e=>{
 if(!dragging||!ready)return
 let k=720/board.clientWidth/ratio/ready.scale,p=parts[index]
 p.x=Math.round((p.x+(e.clientX-dragging[0])*k)*10)/10;p.y=Math.round((p.y-(e.clientY-dragging[1])*k)*10)/10
 dragging=null;fieldsSync();schedule()
 }
 on('applyArt',async()=>{
 if(!ready)return
 try{
 const next=options.ai?await aiReconstruct(ready):options.smart?await reconstruct(ready):ready
 if(!next||current!==item)return
 item.versions=null;item.lastArt=null;item.surface=next
 }
 catch(e){notice('artProblem',e.message);return}
 item.train=false;item.artOnlyError=null
 $('modal').close();select(item)
 })
 fieldsSync();schedule()
}
on('artOpen',showArt)
on('usePen',usePen)
$('plateArt').onchange=()=>{current.plate=$('plateArt').checked;update()}
function artExample(){
 let art={targets:[],assets:{}}
 function shape(name,drawings){
 let costumes=drawings.map(([label,d],i)=>{
 let key=name+i+'.svg'
 art.assets[key]=strToU8('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="180" viewBox="0 0 300 180">'+d+'</svg>')
 return {name:label,dataFormat:'svg',md5ext:key,rotationCenterX:150,rotationCenterY:90}
 })
 art.targets.push({name,costumes,currentCostume:0})
 }
 const shell='<path fill="#ef975b" d="M23 125V84Q23 69 40 69H130V29H239L265 74V125Z"/><path fill="#342e5b" d="M12 119H276V135H12ZM121 22H240V33H121ZM56 70V49H46V36H90V49H80V70Z"/>'
 const glass='<path fill="#264660" d="M143 43H181V76H143ZM192 43H233L250 76H192Z"/>'
 shape('Cab',[['Twin windows',shell+glass],['Wide window',shell+'<path fill="#264660" d="M143 43H233L250 76H143Z"/>']])
 const wheel=(x,y,r,c)=>'<path fill="'+c+'" d="M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+(2*r)+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0"/>'
 shape('Wheels',[['Three axles',[55,120,218].map(x=>wheel(x,134,24,'#3b315c')+wheel(x,134,14,'#ffdf90')).join('')],['Two axles',[64,218].map(x=>wheel(x,134,28,'#273245')+wheel(x,134,15,'#ffdf90')).join('')]])
 shape('Trim',[['Stripes','<path fill="#a6383d" d="M23 87H265V97H23ZM23 102H265V110H23Z"/>']])
 return art
}
on('demoArt',async()=>{
 let art=artExample(),item={name:'Yard locomotive',art}
 try{
 item.surface=await prepareArt(art,[newPart(art),newPart(art,1,2)],artDefaults())
 select(item);showArt()
 }catch(e){notice('error',e.message)}
})
const thomasButton=document.createElement('button')
thomasButton.id='thomas'
thomasButton.innerHTML='<canvas width=180 height=180></canvas><div>Thomas<small>3D train</small></div>'
$('samples').append(thomasButton)
function trainParts(art){
 const keys=['f4a919e4ec2434fb836c371e1ee8425b.svg','f5ece0983c8e2eb22652cf3acf5205ac.svg']
 const indices=keys.map(key=>art.targets.findIndex(t=>t.costumes.some(c=>assetKey(c)===key)))
 if(indices.includes(-1))return null
 return indices.map((i,j)=>({...newPart(art,i,j+1),frame:art.targets[i].costumes.findIndex(c=>assetKey(c)===keys[j])}))
}
async function thomasExample(){
 const bytes=Uint8Array.from(atob(thomasCostumes),c=>c.charCodeAt(0))
 const art=artwork(read(bytes),bytes)
 const parts=trainParts(art)
 check(parts,'Thomas V2 and Wheels V2 are missing from the sample.')
 const surface=await prepareArt(art,parts,artDefaults())
 return {id:'thomas',name:'Thomas',hasTrain:true,train:true,color:'#2585cf',art,surface,plate:true}
}
const thomasSample=thomasExample()
thomasButton.onclick=async()=>{
 thomasButton.disabled=true
 try{select({...await thomasSample});$('view').scrollIntoView({block:'nearest'})}
 catch(e){notice('error',e.message)}
 finally{thomasButton.disabled=false}
}
select(demos[0])
thomasSample.then(({surface:{preview}})=>{
 const k=176/Math.max(preview.width,preview.height),w=preview.width*k,h=preview.height*k
 thomasButton.firstChild.getContext('2d').drawImage(preview,90-w/2,90-h/2,w,h)
}).catch(e=>notice('error',e.message))
