const $=s=>document.getElementById(s),on=(id,fn)=>$(id).onclick=fn,active=(el,v)=>el.classList.toggle('active',!!v)
let icons={book:'M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21',lock:'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17',upload:'M12 16V3M6 9L12 3L18 9M3 15V21H21V15',download:'M12 3V16M6 10L12 16L18 10M3 16V21H21V16',cube:'M12 2L22 7V17L12 22L2 17V7ZM2 7L12 12L22 7M12 12V22',pen:'M4 15L16 3L21 8L9 20L3 21ZM13 6L18 11',plus:'M4 12H20M12 4V20',minus:'M4 12H20',fit:'M9 4H4V9M15 4H20V9M4 15V20H9M15 20H20V15',rotate:'M4 9A9 9 0 1 1 5 18M4 3V9H10',printer:'M6 9V3H18V9M6 17H3V9H21V17H18M6 14H18V22H6ZM17 12H18',x:'M5 5L19 19M19 5L5 19'}
function icon(i){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i))
let names=['Orbit bloom','Star loop','Snow crystal','Square twist','Square orbit','List hexagon'],palette=['#7952ed','#159f98','#f27b4a','#4586ee','#e85b9d','#44485b'],colour=palette[0],angle=.19,tilt=.83,zoom=1,is3=true,model,current,imports=[],last=0
let demos=names.map((name,id)=>({name,id,lines:trace(read(sample(id)))}))
function shade(hex,f){return 'rgb('+hex.slice(1).match(/../g).map(a=>Math.round(parseInt(a,16)*f)).join(',')+')'}
function draw(canvas,m,c,mini=false){
 let W=canvas.clientWidth,H=canvas.clientHeight,D=mini?3:m.train&&is3?2:Math.min(2,devicePixelRatio)
 if(!W||!H)return
 canvas.width=W*D;canvas.height=H*D
 let ctx=canvas.getContext('2d');ctx.scale(D,D);ctx.translate(W/2,H/2)
 let flatView=!mini&&!is3,A=mini?0:flatView?0:angle,T=mini?1.57:flatView?Math.PI/2:tilt,t=Math.sin(T),s=Math.cos(T),r=Math.cos(A),q=Math.sin(A),u=Math.min(W*(mini?.94:.76),H*(mini?.94:1.01))/(Math.max(m.w,m.h)+m.depth*.55)*(mini?1:zoom)
 function apply(z){ctx.transform(r*u,q*t*u,q*u,-r*t*u,0,(m.depth/2-z)*s*u)}
 if((m.train||m.geometry)&&!flatView)return drawSolid(ctx,W,H,D,m.geometry)
 if(!mini){
 ctx.save();apply(0);let step=10
 while(step*u<19)step*=2
 while(step*u>58)step/=2
 let n=Math.ceil((W+H)/(step*u*t))
 ctx.beginPath()
 for(let j=-n;j<=n;j++){ctx.moveTo(-n*step,j*step);ctx.lineTo(n*step,j*step);ctx.moveTo(j*step,-n*step);ctx.lineTo(j*step,n*step)}
 ctx.lineWidth=.8/u;ctx.strokeStyle='#dcdbe9';ctx.stroke();ctx.restore()
 }
 if(flatView&&current.surface){
 let im=current.surface.preview,k=Math.min(W*.86/im.width,H*.76/im.height)*zoom
 ctx.drawImage(im,-im.width*k/2,-im.height*k/2,im.width*k,im.height*k);return
 }
 if(flatView){
 let l=current.lines,xs=l.flatMap(e=>[e[0],e[2]]),ys=l.flatMap(e=>[e[1],e[3]]),x=(Math.max(...xs)+Math.min(...xs))/2,y=(Math.max(...ys)+Math.min(...ys))/2
 let k=Math.min(W*.72,H*.72)*zoom/Math.max(Math.max(...xs)-x,Math.max(...ys)-y)/2
 ctx.strokeStyle=c;ctx.lineWidth=2.5;ctx.lineCap='round';ctx.beginPath()
 for(let [a,b,d,e] of l){ctx.moveTo((a-x)*k,(y-b)*k);ctx.lineTo((d-x)*k,(y-e)*k)}
 ctx.stroke();return
 }
 for(let lay of m.layers){
 let path=new Path2D()
 for(let ring of lay.paths){ring.forEach(({X,Y},i)=>path[i?'lineTo':'moveTo'](X/S,Y/S));path.closePath()}
 if(!mini){
 ctx.save();apply(lay.z);ctx.shadowColor='#31205355';ctx.shadowOffsetY=9*D;ctx.shadowOffsetX=3*D;ctx.shadowBlur=16*D;ctx.fillStyle=shade(c,.62);ctx.fill(path,'evenodd');ctx.restore()
 let steps=Math.min(140,Math.ceil((lay.end-lay.z)*s*u*1.8))
 ctx.save();apply(lay.z)
 for(let i=0;i<steps;i++){
 ctx.fillStyle=shade(c,.57+.18*i/steps+(i%3===0?.025:0));ctx.fill(path,'evenodd')
 ctx.translate(-q*(lay.end-lay.z)*s/t/steps,r*(lay.end-lay.z)*s/t/steps)
 }ctx.restore()
 }
 ctx.save();let g=ctx.createLinearGradient(-W*.22,-H*.34,W*.28,H*.37)
 g.addColorStop(0,shade(c,1.21));g.addColorStop(.55,c);g.addColorStop(1,shade(c,.88))
 apply(lay.end);ctx.fillStyle=g;ctx.fill(path,'evenodd')
 if(!mini){ctx.lineWidth=1.35/u;ctx.strokeStyle='#ffffff66';ctx.stroke(path)}
 ctx.restore()
 }
}
function paint(){if(model)draw($('view'),model,colour)}
function clampTilt(value){
 return isSolid(current)?Math.min(Math.PI/2,Math.max(-Math.PI/2,value)):Math.min(1.57,Math.max(.22,value))
}
function resetView(){angle=current.train||current.preset==='engine' ? .78 : isSolid(current) ? .52 : .19;tilt=isSolid(current) ? .31 : .83;zoom=1;paint()}
function view(v){is3=v;active($('three'),v);active($('two'),!v);$('hint').innerHTML=icon('rotate')+(v?'Drag to rotate · Scroll to zoom':current?.surface?'Costume artwork':'Original Pen paths');resetView()}
on('three',()=>view(true));on('two',()=>view(false));on('home',resetView)
function scale(f){zoom=Math.max(.35,Math.min(4,zoom*f));paint()}
on('plus',()=>scale(1.2));on('minus',()=>scale(1/1.2))
let canvas=$('view'),drag
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,angle,tilt]}
canvas.onlostpointercapture=()=>drag=null
canvas.onpointermove=e=>{if(drag&&is3){angle=drag[2]+(e.clientX-drag[0])*.009;tilt=clampTilt(drag[3]+(e.clientY-drag[1])*.009);paint()}}
canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.0015))}
canvas.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();angle+=e.key==='ArrowLeft'?-.15:e.key==='ArrowRight'?.15:0;tilt=clampTilt(tilt+(e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0));paint()}}
new ResizeObserver(paint).observe(canvas)
let controls=[['size','Longest side',20,180,1,80],['stroke','Line width',1,8,.2,2.4],['height','Thickness',.6,10,.2,4]]
for(let [key,label,min,max,step,def] of controls){
 let div=document.createElement('div')
 div.innerHTML='<div class="split label"><label style="margin:0" for="'+key+'">'+label+'</label><div class=num><input type=number aria-label="'+label+' in millimetres">mm</div></div><input type=range id="'+key+'">'
 let [n,r]=div.querySelectorAll('input')
 for(let a of [n,r])Object.assign(a,{min,max,step,value:def})
 n.onchange=()=>{r.value=n.value;n.value=r.value;update()}
 r.oninput=()=>{n.value=r.value;update()}
 $('sliders').append(div)
}
function choose(c){colour=c;[...$('colors').children].forEach((b,i)=>active(b,palette[i]===c));paint()}
palette.forEach((c,i)=>{let b=document.createElement('button');b.style.setProperty('--c',c);b.className='swatch';b.title=['Violet','Teal','Orange','Blue','Pink','Graphite'][i];b.onclick=()=>choose(c);$('colors').append(b)})
function make(item){
 if(item.glb){
 const mesh=glbModel(item.glb,+$('size').value)
 if(item.preset)mesh.credit='PenForm Edward adaptation | Sea Land Air / james_ae86 | Sketchfab | CC BY 4.0'
 return mesh
 }
 if(item.train)return makeTrain(+$('size').value)
 if(isSmart(item))return smartModel(item.surface.smart,+$('size').value)
 if(item.surface)return makeSurface(item.surface,+$('size').value,+$('height').value,item.plate)
 check(item.lines,item.artOnlyError||'Open Costume studio to select artwork.')
 return build(item.lines,...controls.map(([k])=>+$(k).value),$('mode').value,$('stamp').checked?item.name.slice(0,16):'')}
function notice(id,s){$(id).hidden=!s;$(id).textContent=s}
function update(){
 $('engrave').hidden=!!current.glb||!!current.surface||$('mode').value!=='plate'
 try{model=make(current);$('dims').textContent=[model.w,model.h,model.depth].map(n=>+n.toFixed(1)).join(' × ')+' mm';notice('warning',model.issues.join(' ').replace('Choose Backing plate','Add a backing plate'));if(current.surface)$('artInfo').textContent=describeArt(current);paint()}
 catch(e){model=null;canvas.width=canvas.width;$('dims').textContent='';notice('warning',e.message)}
 $('export').disabled=!model||!!(current.surface&&model.issues.some(v=>v.includes('Mesh edges')))
}
$('stamp').onchange=$('mode').onchange=update
on('reset',()=>{if(!current.train)current.plate=$('plateArt').checked=false;$('stamp').checked=false;for(let [k,,,,v] of controls){$(k).value=v;$(k).oninput()}$('mode').value='line';choose(current.train?palette[3]:palette[0]);view(true);update()})
function select(item){
 model=null;current=item;syncMode();$('sourceName').textContent=item.train?'Thomas V2 · Freestanding train':item.surface?item.surface.parts.map(p=>item.art.targets[p.i].name+' · '+(p.frame+1)).join(' + '):item.lines?'Pen drawing':'Select a costume';$('title').textContent=item.name;$('tag').textContent=item.preset?'Sample':item.glb?'GLB':item.id==null?'Scratch':'Sample'
 if(item.id!=null)last=item.id
 if(item.train)choose(palette[3])
 else if(item.id!=null)choose(item.color||palette[last])
 ;[...$('samples').children].forEach((el,i)=>active(el,item.preset?el.id==='edward':item.id===(el.id||i)))
 ;[...$('queue').children].forEach((el,i)=>active(el,imports[i]===item))
 view(true);update()
}
demos.forEach((item,i)=>{
 let b=document.createElement('button');b.innerHTML='<canvas></canvas><div>'+item.name+'<small>'+['12 petals','5 points','6 branches','9 squares','My Blocks','Repeat until'][i]+'</small></div>';b.onclick=()=>select(item);$('samples').append(b)
 draw(b.firstChild,build(item.lines,80,2.6,3,'line'),palette[i],true)
})
function save(name,bytes){let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
on('source',()=>{
 if(last==='thomas'){
 let link=document.createElement('a')
 link.href=link.download='Thomas.sb3'
 link.click()
 }else save(names[last]+'.sb3',sample(last))
})
on('export',()=>save(current.name+'.stl',stl(model)))
function modal(title,html){$('heading').textContent=title;$('content').innerHTML=html;$('modal').showModal()}
on('close',()=>$('modal').close())
$('modal').addEventListener('keydown',e=>{if(e.target.classList.contains('drop')&&e.key==='Enter')$('file').click()})
on('upload',()=>{
 modal('Import a project','<p>In Scratch, use <b>File › Save to your computer</b>. Pen drawings convert automatically. Smart 3D estimates shapes from saved costumes. Use Costume studio to adjust the selected sprites or choose Relief. Open one STL for printing, import a static GLB or paste a Sketchfab link below.</p><label for=file class=drop tabindex=0>'+icon('upload')+'Choose .sb3, .glb, .svg, .png or one .stl file<br><small>or drop files here · up to 30 projects</small></label><p>Files are processed in this tab. A new import replaces the current class list.</p><hr><form id=modelLink><label for=sketchURL>Sketchfab model URL</label><div class=row><input type=url required id=sketchURL placeholder="https://sketchfab.com/3d-models/…"><button class=primary>Open</button></div><div class=notice hidden id=linkProblem></div></form>')
 $('modelLink').onsubmit=e=>{e.preventDefault();openSketchfab($('sketchURL').value)}
})
function load(files,source){
 $('modal').close()
 if(!files.length)return
 if(files.length===1&&/\.stl$/i.test(files[0].name))return openPrint(files[0])
 if(files.some(f=>/\.stl$/i.test(f.name)))return notice('error','Open one STL at a time in Prepare Print.')
 if(files.reduce((n,f)=>n+f.size,0)>96000000)return notice('error','Choose files totalling less than 96 MB.')
 if(files.length>30)return notice('error','Choose up to 30 files at once.')
 let failed=[],ok=[];notice('error','Reading projects…')
 ;(async()=>{for(let f of files){
 try{check(f.size<32000000,'Maximum 32 MB per file.');ok.push(await importItem(f,source))}
 catch(e){failed.push(f.name+' — '+e.message)}
 }
 if(ok.length){imports=ok;$('queue').replaceChildren();for(let item of imports){let b=document.createElement('button');b.textContent=item.name;b.onclick=()=>select(item);$('queue').append(b)}select(ok[0]);if(ok.length===1&&!ok[0].glb&&!ok[0].lines&&!ok[0].surface&&!ok[0].artOnlyError?.includes("cancelled"))showArt()}
 notice('error',failed.join('\n')||(!ok.length?'No files imported.':''))})()
}
$('file').onchange=e=>{load([...e.target.files]);e.target.value=''}
document.ondragover=e=>{e.preventDefault();document.body.classList.add('drag')}
document.ondragleave=()=>document.body.classList.remove('drag')
document.ondrop=e=>{e.preventDefault();document.body.classList.remove('drag');load([...e.dataTransfer.files])}
on('help',()=>{
 modal('Teacher guide',$('teacherGuide').innerHTML)
 $('modal').scrollTop=0
 on('guidePrint',()=>{
  $('modal').close()
  openPrint()
 })
})
on('batch',()=>{
 let list=imports.length?imports:demos
 modal('Class exports','<p>'+list.length+(imports.length?' imported projects':' sample projects')+' · All models use the current settings. Files are numbered in import order.</p><button class="full primary" id=zip>Download individual STLs as ZIP</button><button class=full id=pack>Arrange on 200 × 200 mm plates</button><p>Arranged plates are exported as STL files in a ZIP with a placement list. Review each plate in your slicer.</p><div id=report hidden class=notice></div>')
 function batch(pack){
 try{
 let files={},pages=[],x=0,y=0,row=0,tri=[],report=[],total=0
 function flush(){if(tri.length){pages.push(stl({tris:tri}));tri=[]}x=y=row=0}
 for(let [i,item] of list.entries()){
 let m=make(item);check(!m.issues.some(v=>v.includes('Mesh edges')),item.name+' needs a mesh check.');total+=m.tris.length;check(total<600000,'Try fewer projects at once.')
 let name=(i+1)+'-'+item.name.replace(/[^a-zA-Z0-9_-]/g,'_')
 if(!pack)files[name+'.stl']=stl(m)
 else{
 if(x+m.w>200){x=0;y+=row+6;row=0}
 if(y+m.h>200)flush()
 let b=m.train||m.geometry?{left:-m.w*S/2,top:-m.h*S/2}:C.Clipper.GetBounds(m.layers.flatMap(l=>l.paths))
 for(let t of m.tris)tri.push(t.map(([a,d,z])=>[a+x-b.left/S,d+y-b.top/S,z]))
 report.push('Plate '+(pages.length+1)+' · '+item.name+' · lower left ('+x.toFixed(1)+', '+y.toFixed(1)+') mm')
 x+=m.w+6;row=Math.max(row,m.h)
 }
 if(m.issues.length)report.push(item.name+' — '+m.issues.join(' '))
 }
 flush();pages.forEach((p,i)=>files['Plate-'+(i+1)+'.stl']=p)
 if(report.length)files['Notes.txt']=strToU8(report.join('\n'))
 save('PenForm-'+(pack?'plates':'models')+'.zip',zipSync(files))
 notice('report','Prepared '+(pack?pages.length+(pages.length===1?' plate':' plates'):list.length+(list.length===1?' model':' models'))+'. Check each model before printing.')
 }catch(e){notice('report',e.message)}
 }
 on('zip',()=>batch(false));on('pack',()=>batch(true))
})
