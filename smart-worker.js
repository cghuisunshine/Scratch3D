// Serialized as a Blob so workers also run when index.html is opened via file://.
function smartWorker(){
 const progress=message=>postMessage({message})
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))

 // Connected regions of similar colour. A second pass ignoring colour recovers
 // silhouettes even when outlines, gradients or internal markings split a part.
 function regions(layer,solid){
  const {pixels,w,h}=layer,seen=new Uint8Array(w*h),queue=new Int32Array(w*h),out=[]
  for(let i=0;i<seen.length;i++){
   if(seen[i]||!pixels[i*4+3])continue
   let end=1,left=w,right=0,top=h,bottom=0
   const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2]
   function push(j){
    if(seen[j]||!pixels[4*j+3])return
    if(!solid&&Math.abs(pixels[j*4]-r)+Math.abs(pixels[j*4+1]-g)+Math.abs(pixels[j*4+2]-b)>68)return
    seen[j]=1;queue[end++]=j
   }
   seen[i]=1;queue[0]=i
   for(let k=0;k<end;k++){
    const j=queue[k],x=j%w,y=(j/w)|0
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
    if(x)push(j-1)
    if(x<w-1)push(j+1)
    if(y)push(j-w)
    if(y<h-1)push(j+w)
   }
   if(end<18||right-left<2||bottom-top<2)continue
   const rgb=[0,0,0]
   for(let j=0;j<end;j++)for(let c=0;c<3;c++)rgb[c]+=pixels[4*queue[j]+c]
   out.push({left,top,width:right-left+1,height:bottom-top+1,ids:queue.slice(0,end),rgb:rgb.map(v=>Math.round(v/end))})
  }
  return out.sort((a,b)=>b.ids.length-a.ids.length)
 }

 // A side elevation with three aligned drivers, a broad raised cab and a
 // narrower stack at the other end supplies enough landmarks for a locomotive.
 // Derive the locations from the image, independently of sprite names and IDs.
 function locomotive(layer,body,disks,details,scale){
  if(disks.length<3||body.width<1.25*body.height)return null
  const {w,h,pixels}=layer,runs=[]
  const top=Math.round(h/2-(body.z+body.height/2)/scale)
  const row=clamp(top+Math.round(.15*body.height/scale),0,h-1)
  for(let x=0;x<w;x++){
   if(!pixels[(row*w+x)*4+3])continue
   const start=x
   while(x+1<w&&pixels[(row*w+x+1)*4+3])x++
   runs.push({x:((x+start+1)/2-w/2)*scale,width:(x-start+1)*scale})
  }
  runs.sort((a,b)=>b.width-a.width)
  const cab=runs[0],stack=runs.find(p=>Math.abs(p.x-cab.x)>.31*body.width&&p.width<.2*body.width)
  if(!stack||cab.width<.13*body.width||stack.width<.03*body.width)return null
  const dir=Math.sign(stack.x-cab.x),axis=disks.reduce((n,p)=>n+p.z,0)/disks.length
  const L=body.width,H=body.height,D=.34*L,base=axis+.15*H,roof=body.z+H*.47
  const color=details.find(p=>Math.max(...p.rgb)-Math.min(...p.rgb)>65)?.rgb||body.rgb
  const dark=[41,46,61],trim=details.find(p=>p.rgb[0]>p.rgb[2]*1.5)?.rgb||dark
  const face=details.find(p=>Math.abs(p.x-stack.x)<.13*L&&p.rgb.every(v=>v>150))
  const boilerZ=face?.z??base+.29*H,diameter=clamp((face?.height||H*.32)*1.22,H*.31,H*.43)
  const cabW=clamp(cab.width,.18*L,.33*L),cabX=body.x-dir*(L*.44-cabW/2)
  const end=body.x+dir*L*.407,start=cabX+dir*cabW*.3
  const make=(name,kind,x,z,width,height,depth,rgb)=>({...body,name,kind,x,z,width,height,depth,rgb})
  const result=[
   make('Running board','box',body.x,base-.025*H,L,.092*H,D*1.09,trim),
   make('Cab','box',cabX,(base+roof)/2,cabW,roof-base,D,color),
   make('Roof','rounded',cabX,roof,cabW*1.12,.065*H,D*1.09,dark),
   make('Boiler','barrel',(start+end)/2,boilerZ,Math.abs(end-start),diameter,diameter,color),
   make('Boiler support','box',end-dir*.106*L,(base+boilerZ)/2,.18*L,boilerZ-base,.8*diameter,dark),
   make('Smokebox','barrel',end-dir*.095*L,boilerZ,.195*L,diameter*1.04,diameter*1.04,dark),
   make('Tank','rounded',(start+stack.x)/2-dir*L*.05,base+.178*H,Math.abs(stack.x-start)-.08*L,.38*H,D*.95,color),
   make('Chimney','post',stack.x,(roof+boilerZ)/2,stack.width,roof-boilerZ,stack.width,dark),
   make('Chimney cap','post',stack.x,roof,stack.width*1.35,H*.069,stack.width*1.35,dark)
  ]
  if(boilerZ<=base||boilerZ>=roof||result.some(p=>Math.min(p.width,p.height,p.depth)<1))return null
  if(face)result.push(make('Front','ellipsoid',end,boilerZ,.09*L,diameter*.9,diameter*.9,face.rgb))
  return result
 }

 function analyze(layers){
  const scale=100/Math.max(layers[0].w,layers[0].h),parts=[]
  for(const layer of layers){
   const {w,h,name}=layer,groups=regions(layer,false),silhouettes=regions(layer,true)
   const wheels=/wheel|tyre|tire|车轮/i.test(name)
   if(!silhouettes.length)continue
   const minimum=Math.max(22,silhouettes[0].ids.length*.022)
   function classify(region,base=false){
    const {left,top,width,height,rgb,ids}=region
    const mask=new Uint8Array(width*height)
    let ellipse=0,triangle=0,upper=0,lower=0
    for(const id of ids)mask[(((id/w)|0)-top)*width+id%w-left]=1
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
     const dx=(2*x+1)/width-1,dy=(y+.5)/height,v=mask[y*width+x]
     ellipse+=v!==Number(dx*dx+(dy*2-1)**2<=1)
     triangle+=v!==Number(Math.abs(dx)<=dy)
     if(dy<.2)upper+=v
     if(dy>.8)lower+=v
    }
    const area=width*height,fill=ids.length/area
    let kind='profile'
    if(ellipse/area<.105)kind='ellipsoid'
    else if(triangle/area<.125&&lower>upper*2)kind='wedge'
    else if(fill>.97)kind='box'
    else if(fill>.84)kind='rounded'
    if(/boiler|barrel|锅炉/i.test(name)&&width>height*1.2)kind='barrel'
    if(/chimney|stack|烟囱/i.test(name)&&height>width)kind='post'
    const a=width*scale,c=height*scale
    const d=kind==='ellipsoid'?Math.min(a,c):kind==='barrel'?c:kind==='post'?a:clamp(Math.sqrt(a*c)*.62,6,47)
    return {name,kind,rgb,width:a,height:c,depth:d,x:(left+width/2-w/2)*scale,
     y:0,z:(h/2-top-height/2)*scale,angle:0,pair:false,mask,mw:width,mh:height,base}
   }
   const main=classify(silhouettes[0])
   const details=groups.filter(g=>g.ids.length>=minimum).slice(0,12).map(g=>classify(g))
   // Detect partially covered disks by measuring the bottom arcs of the mask.
   const arcs=[]
   const bottom=new Int16Array(w).fill(-1)
   for(let i=0;i<w*h;i++)if(layer.pixels[i*4+3])bottom[i%w]=(i/w)|0
   const floor=Math.max(...bottom)
   for(let x=0;x<w;x++){
    if(bottom[x]<floor-1)continue
    const start=x
    while(x+1<w&&bottom[x+1]>=floor-1)x++
    const mid=Math.round((start+x)/2)
    let radius=0,best=Infinity
    for(let r=6;r<=Math.min(mid,w-mid-1,Math.max(w,h)*.23);r++){
     if(x-start>r*1.6)continue
     let err=0
     for(const f of [-.95,-.75,-.5,.5,.75,.95]){
      const dy=floor-bottom[mid+Math.round(f*r)]
      err+=Math.abs(dy-r*(1-Math.sqrt(1-f*f)))
     }
     if(err<r*.56&&err/r<best){radius=r;best=err/r}
    }
    if(radius)arcs.push({mid,radius})
   }
   const aligned=arcs.filter(a=>arcs.some(b=>a!==b&&Math.abs(a.radius-b.radius)<a.radius*.35&&Math.abs(a.mid-b.mid)>a.radius*1.5))
   const circles=details.filter(p=>p.kind==='ellipsoid'&&Math.abs(p.width/p.height-1)<.23)
   const rims=circles.filter(a=>wheels||circles.some(b=>a!==b&&Math.abs(a.z-b.z)<a.height*.18&&Math.abs(a.width-b.width)<a.width*.28&&a.z<main.z-main.height*.15))
   const disks=[]
   for(const {mid,radius} of aligned){
    const x=(mid+.5-w/2)*scale,z=(h/2-floor+radius)*scale
    const sample=4*(mid+(floor-Math.round(radius*.72))*w)
    const color=Array.from(layer.pixels.slice(sample,sample+3))
    disks.push({...main,x,z,width:2*radius*scale,height:2*radius*scale,rgb:color})
   }
   for(const p of rims)if(!disks.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<q.width*.55))disks.push(p)
   if(!disks.length&&wheels&&main.kind==='ellipsoid')disks.push(main)
   for(const p of disks.slice(0,6)){
    const rim=rims.find(q=>Math.hypot(p.x-q.x,p.z-q.z)<p.width*.48)
    if(rim&&rim.width>p.width*.75)Object.assign(p,{x:rim.x,z:rim.z,width:rim.width,height:rim.width,rgb:rim.rgb})
    if(parts.some(q=>q.kind==='wheel'&&Math.hypot(p.x-q.x,p.z-q.z)<p.width*.55))continue
    parts.push({...p,kind:'wheel',name:name+' · Wheel',pair:true,depth:clamp(p.width*.29,4,12)})
   }
   if(wheels&&disks.length)continue
   const train=locomotive(layer,main,disks,details,scale)
   if(train){parts.push(...train);continue}

   const pieces=details.filter(p=>!(p.kind==='profile'&&p.width>main.width*.94&&p.height>main.height*.94&&groups[0].ids.length<silhouettes[0].ids.length*.6)&&!disks.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<q.width*.58&&p.width<=q.width*1.3))
   if(!pieces.length&&!disks.length)parts.push({...main,rgb:details[0]?.rgb||main.rgb})
   else if(pieces.length===1&&!disks.length&&silhouettes.length===1&&main.kind!=='profile'){
    parts.push({...main,rgb:pieces[0].rgb})
   }else{
    if(main.kind==='profile'&&!disks.length&&pieces.length&&groups[0].ids.length<silhouettes[0].ids.length*.92){
     parts.push({...main,kind:'profile',base:true,depth:Math.min(main.depth*.55,15),rgb:pieces[0].rgb})
    }
    for(const p of pieces){
     if(disks.length&&p.kind==='profile'&&p.height>main.height*.85&&p.width>main.width*.85){
      // A single-colour body may include the wheels in its lower outline.
      const cut=Math.max(...disks.map(q=>q.z))
      const top=p.z+p.height/2
      if(top>cut){p.z=(top+cut)/2;p.height=top-cut;p.kind='rounded'}
     }
     if(p.kind==='profile'&&p.height>p.width*3&&p.width<main.width*.1)p.kind='post'
     parts.push(p)
    }
   }
  }
  if(!parts.length)throw Error('No solid artwork found. Choose a larger costume or change the opacity threshold.')
  const wheels=parts.filter(p=>p.kind==='wheel')
  const body=parts.filter(p=>p.kind!=='wheel').sort((a,b)=>b.width*b.height-a.width*a.height)[0]
  if(wheels.length&&body){
   const span=clamp(Math.max(...parts.filter(p=>p.kind!=='wheel').map(p=>p.depth)),14,40)
   for(const wheel of wheels)wheel.y=span/2-.35
   const left=Math.min(...wheels.map(p=>p.x)),right=Math.max(...wheels.map(p=>p.x))
   if(right>left){
    const z=wheels.reduce((s,p)=>s+p.z,0)/wheels.length
    const height=Math.max(5,wheels[0].height*.5)
    parts.push({...body,name:'Chassis',kind:'box',x:(left+right)/2,z:z+height*.37,width:right-left+height,depth:span,height,rgb:[49,55,66]})
   }
  }
  // Give the largest components priority on highly detailed drawings.
  return parts.sort((a,b)=>b.width*b.height-a.width*a.height).slice(0,32).map(p=>{
   for(const k of ['width','height','depth','x','y','z'])p[k]=Math.round(p[k]*10)/10
   return p
  })
 }

 // Chamfer distance to the outline. The cross-section bulges in the middle
 // and tapers back to the original contour on both sides.
 function profile(p){
  const {mw:w,mh:h,mask}=p,d=new Float32Array(w*h)
  for(let i=0;i<d.length;i++)if(mask[i])d[i]=i<w||i>=w*(h-1)||i%w===0||i%w===w-1?1:1e4
  for(const s of [1,-1])for(let i=s===1?0:d.length-1;i>=0&&i<d.length;i+=s){
   if(d[i]>1)d[i]=Math.min(d[i],d[i-s]+1,d[i-s*w]+1,d[i-s*w-s]+1.414,d[i-s*w+s]+1.414)
  }
  let max=1
  for(const v of d)max=Math.max(max,v)
  return (x,y,z)=>{
   if(Math.abs(x)>=1||Math.abs(z)>=1)return -1
   const distance=d[Math.floor((1-z)*.5*h)*w+Math.floor((x+1)*.5*w)]/max
   return distance?Math.min(distance,1-(1-distance)**2-y*y):-.2
  }
 }
 function field(p){
  switch(p.kind){
   case 'box':return (x,y,z)=>1-Math.max(Math.abs(x),Math.abs(y),Math.abs(z))
   case 'rounded':return (x,y,z)=>1-x**8-y**8-z**8
   case 'ellipsoid':return (x,y,z)=>1-x*x-y*y-z*z
   case 'wedge':return (x,y,z)=>Math.min(1+z,1-z-2*Math.abs(x),1-Math.abs(y))
   case 'pyramid':return (x,y,z)=>Math.min(1+z,1-z-2*Math.max(Math.abs(x),Math.abs(y)))
   case 'barrel':return (x,y,z)=>Math.min(1-Math.abs(x),1-y*y-z*z)
   case 'post':return (x,y,z)=>Math.min(1-Math.abs(z),1-x*x-y*y)
   case 'wheel':return (x,y,z)=>Math.max(Math.min(1-x*x-z*z,.74-Math.abs(y)),Math.min(.12-x*x-z*z,1-Math.abs(y)))
   case 'disk':return (x,y,z)=>Math.min(1-Math.abs(y),1-x*x-z*z)
   default:return profile(p)
  }
 }

 function build(parts,res){
  const low=[Infinity,Infinity,Infinity],high=low.map(n=>-n),shapes=[]
  for(const [id,p] of parts.entries()){
   const a=p.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),sample=field(p)
   const half=[(Math.abs(c)*p.width+Math.abs(s)*p.height)/2,p.depth/2,(Math.abs(s)*p.width+Math.abs(c)*p.height)/2]
   for(const y of p.pair&&p.y?[p.y,-p.y]:[p.y]){
    const center=[p.x,y,p.z]
    const min=center.map((v,i)=>v-half[i]),max=center.map((v,i)=>v+half[i])
    if(!p.cut)for(let i=0;i<3;i++){low[i]=Math.min(min[i],low[i]);high[i]=Math.max(max[i],high[i])}
    shapes.push({id,min,max,cut:!!p.cut,sample:(u,v,w)=>{
     const x=u-p.x,z=w-p.z
     return sample(2*(x*c+z*s)/p.width,2*(v-y)/p.depth,2*(z*c-x*s)/p.height)
    }})
   }
  }
  const span=high.map((v,i)=>v-low[i]),step=Math.max(...span)/res
  const [nx,ny,nz]=span.map(v=>Math.ceil(v/step)+5),slab=nx*ny
  const origin=low.map(v=>v-2.37*step)
  const values=new Float32Array(slab*nz).fill(-2),tags=new Uint8Array(values.length)
  // Subtract openings after all positive volumes have been combined.
  shapes.sort((a,b)=>Number(a.cut)-Number(b.cut))
  const limits=[nx-1,ny-1,nz-1]
  for(const {id,min,max,cut,sample} of shapes){
   const [x0,y0,z0]=min.map((v,i)=>Math.max(0,Math.floor((v-origin[i])/step)))
   const [x1,y1,z1]=max.map((v,i)=>Math.min(limits[i],Math.ceil((v-origin[i])/step)))
   for(let z=z0;z<=z1;z++)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=x+y*nx+z*slab
    let v=sample(origin[0]+x*step,origin[1]+y*step,origin[2]+z*step)
    if(cut){if(-v<values[i]){values[i]=-v;tags[i]=id}}
    else if(v>values[i]){values[i]=v;tags[i]=id}
   }
  }
  // Six tetrahedra around the same body diagonal per cell. Sharing interpolated
  // edge vertices prevents cracks even where different primitives meet.
  const vertices=[],faces=[],paint=[],cache=new Map(),material=[]
  const pos=i=>[i%nx,Math.floor(i/nx)%ny,Math.floor(i/slab)]
  function edge(a,b){
   const key=Math.min(a,b)*values.length+Math.max(a,b)
   if(cache.has(key))return cache.get(key)
   const t=clamp(values[a]/(values[a]-values[b]),.015,.985)
   const u=pos(a),v=pos(b),id=vertices.length
   vertices.push(u.map((n,k)=>n+(v[k]-n)*t))
   material.push(tags[a]);cache.set(key,id)
   return id
  }
  function triangle(i,j,k,inside){
   const a=vertices[i],b=vertices[j],c=vertices[k]
   const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
   const dot=(y*w-z*v)*(inside[0]-a[0])+(z*u-x*w)*(inside[1]-a[1])+(x*v-y*u)*(inside[2]-a[2])
   faces.push(dot>0?[i,k,j]:[i,j,k])
   paint.push(material[j]===material[k]?material[j]:material[i])
   if(faces.length>250000)throw Error('limit')
  }
  const corners=[0,1,nx,nx+1,slab,slab+1,slab+nx,slab+nx+1]
  const ring=[1,3,2,6,4,5,1]
  for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
   const i=x+y*nx+z*slab
   let count=0
   for(const offset of corners)if(values[i+offset]>0)count++
   if(!count||count===8)continue
   for(let n=0;n<6;n++){
    const ins=[],outs=[]
    for(const offset of [0,corners[ring[n]],corners[ring[n+1]],corners[7]]){
     const j=i+offset
     ;(values[j]>0?ins:outs).push(j)
    }
    if(!ins.length||!outs.length)continue
    const [a,b,c]=ins,[d,e,f]=outs,ref=pos(a)
    const ad=edge(a,d)
    if(ins.length===1)triangle(ad,edge(a,e),edge(a,f),ref)
    else if(outs.length===1)triangle(ad,edge(b,d),edge(c,d),ref)
    else{
     const ae=edge(a,e),bd=edge(b,d),be=edge(b,e)
     triangle(ad,ae,be,ref);triangle(ad,be,bd,ref)
    }
   }
  }
  if(!faces.length)throw Error('No volume found. Increase part dimensions or choose Relief.')
  progress('Checking mesh…')
  // Validate each directed edge, connected shells and signed volume.
  const edges=new Set(),parents=vertices.map((_,i)=>i)
  function root(i){
   while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}
   return i
  }
  // Alternate contraction and expansion to tame grid artifacts while
  // preserving the volume and keeping shared vertices identical.
  const delta=new Float64Array(vertices.length*3),degree=new Uint32Array(vertices.length)
  for(const weight of [.53,-.54,.53,-.54]){
   delta.fill(0);degree.fill(0)
   for(const face of faces)for(let j=0;j<3;j++){
    const a=face[j],b=face[(j+1)%3]
    degree[a]++
    for(let k=0;k<3;k++)delta[3*a+k]+=vertices[b][k]-vertices[a][k]
   }
   for(let i=0;i<vertices.length;i++)for(let k=0;k<3;k++)vertices[i][k]+=weight*delta[i*3+k]/degree[i]
  }
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
  for(const point of vertices)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],point[i]);hi[i]=Math.max(hi[i],point[i])}
  const factor=100/Math.max(...hi.map((v,i)=>v-lo[i]))
  for(const point of vertices)for(let i=0;i<3;i++)point[i]=Math.fround((point[i]-(i===2?lo[i]:(lo[i]+hi[i])/2))*factor)
  const normals=[],N=vertices.length
  let volume=0
  for(const face of faces){
   for(let i=0;i<3;i++){
    const a=face[i],b=face[(i+1)%3],key=a*N+b
    if(edges.has(key))throw Error('Overlapping mesh edges. Adjust component spacing.')
    edges.add(key);parents[root(a)]=root(b)
   }
   const [a,b,c]=face.map(i=>vertices[i])
   const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
   const normal=[y*w-z*v,z*u-x*w,x*v-y*u],length=Math.hypot(...normal)
   if(!length)throw Error('Degenerate surface. Adjust component size.')
   volume+=(a[0]*normal[0]+a[1]*normal[1]+a[2]*normal[2])/6
   normals.push(normal.map(v=>v/length))
  }
  for(const key of edges)if(!edges.has((key%N)*N+Math.floor(key/N)))throw Error('Open mesh. Adjust the components.')
  if(!(volume>0))throw Error('Invalid volume. Adjust the components.')
  const shells=new Set(parents.map(root)).size,issues=[]
  if(shells>1)issues.push(shells+' separate surfaces. Check for loose pieces or cavities before printing.')
  if(new Set(paint).size<parts.length)issues.push('Some parts are hidden or too small. Check their dimensions and positions.')
  if(res<60)issues.push('Fine details simplified to stay below 250,000 triangles.')
  return {vertices,faces,normals,paint,issues,volume,dims:hi.map((v,i)=>(v-lo[i])*factor)}
 }
 onmessage=({data})=>{
  try{
   progress(data.ai?'Preparing detailed components…':'Recognizing components…')
   const parts=data.parts||analyze(data.layers)
   let mesh
   for(const res of data.ai?[108,92,76,64,50,38,28]:[64,50,38,28]){
    progress('Building 3D surface…')
    try{mesh=build(parts,res);break}catch(e){if(e.message!=='limit')throw e}
   }
   if(!mesh)throw Error('Too many surfaces. Remove some layers or choose Relief.')
   // Compact storage for class imports and worker transfer.
   const positions=Float32Array.from(mesh.vertices.flat()),indices=Uint32Array.from(mesh.faces.flat())
   const normals=Float32Array.from(mesh.normals.flat()),paint=Uint8Array.from(mesh.paint)
   const {issues,volume,dims}=mesh
   postMessage({parts,positions,indices,normals,paint,issues,volume,dims},[positions.buffer,indices.buffer,normals.buffer,paint.buffer])
  }catch(e){postMessage({error:e.message})}
 }
}
