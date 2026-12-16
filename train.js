// Pre-unioned geometry so the preview and STL share exactly the same surface.
let trainData
function unpackSolid(data){
  const files=unzipSync(Uint8Array.from(atob(data),c=>c.charCodeAt(0)))
  const points=new Float32Array(files.positions.buffer,files.positions.byteOffset)
  const indices=new Uint16Array(files.indices.buffer,files.indices.byteOffset)
  const vertices=[],faces=[]
  for(let i=0;i<points.length;i+=3)vertices.push([points[i],points[i+1],points[i+2]])
  for(let i=0;i<indices.length;i+=3)faces.push([indices[i],indices[i+1],indices[i+2]])
  const normals=faces.map(face=>normal(face.map(i=>vertices[i])))
  return {vertices,faces,normals,paint:files.paint}
}
function makeTrain(length){
 trainData??=unpackSolid(trainMesh)
 const {vertices,faces}=trainData,k=length/100
 const scaled=vertices.map(v=>v.map(x=>x*k))
 return {train:true,w:length,h:40.6*k,depth:58.3*k,tris:faces.map(face=>face.map(i=>scaled[i])),
  issues:['Fixed wheels. Check supports under the chassis, roof and buffers in your slicer.']}
}

// Orthographic projection and per-pixel depth testing work offline without WebGL.
function drawSolid(ctx,W,H,D,geometry){
 const {vertices,faces,normals,paint}=geometry||trainData
 const [length,width,height]=geometry?.dims||[100,40.6,58.3]
 const highlight=geometry&&$('partEditor').open?+$('component').value:-1
 const w=ctx.canvas.width,h=ctx.canvas.height
 const ca=Math.cos(angle),sa=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt)
 const span=Math.hypot(length,width)
 const scale=geometry?Math.min(.87*W/span,.79*H/(span*Math.abs(st)+height*ct))*D*zoom:Math.min(W/124,H/105)*D*zoom
 const project=([x,y,z])=>{
  const back=y*ca-x*sa
  return [w/2+scale*(x*ca+y*sa),h/2-scale*(back*st+(z-height/2)*ct),-back*ct+(z-height/2)*st]
 }
 const screen=vertices.map(project)
 ctx.save()
 ctx.setTransform(1,0,0,1,0,0)
 if(tilt>0){
  const shadow=project([0,0,0])
  ctx.translate(shadow[0],shadow[1])
  ctx.transform(ca,sa*st,sa,-ca*st,0,0)
  ctx.fillStyle='#29245035'
  ctx.filter='blur('+5*D+'px)'
  ctx.beginPath()
  ctx.ellipse(0,0,.46*length*scale,.5*width*scale,0,0,2*Math.PI)
  ctx.fill()
 }
 ctx.restore()
 const frame=ctx.getImageData(0,0,w,h),pixels=frame.data
 const depth=new Float32Array(w*h).fill(-Infinity)
 const colors=geometry?.colors||[colour,'#273041','#e33835','#ffc431','#a3b3c7','#f9faff','#ced4db','#151823']
  .map(hex=>hex.slice(1).match(/../g).map(s=>parseInt(s,16)))
 for(let i=0;i<faces.length;i++){
  const [nx,ny,nz]=normals[i],side=nx*ca+ny*sa,back=ny*ca-nx*sa
  const front=-back*ct+nz*st
  if(front<=0)continue
  const up=back*st+nz*ct
  const light=.55+.54*Math.max(0,.62*front+.71*up-.33*side)+.12*nz
  const rgb=paint[i]===highlight?[255,171,39]:colors[paint[i]]
  const floor=geometry?28:0
  const r=Math.max(floor,rgb[0])*light,g=Math.max(floor,rgb[1])*light,b=Math.max(floor,rgb[2])*light
  const face=faces[i],a=screen[face[0]],v=screen[face[1]],u=screen[face[2]]
  const x0=Math.max(0,Math.ceil(Math.min(a[0],v[0],u[0]))),x1=Math.min(w-1,Math.max(a[0],v[0],u[0]))
  const y0=Math.max(0,Math.ceil(Math.min(a[1],v[1],u[1]))),y1=Math.min(h-1,Math.max(a[1],v[1],u[1]))
  const vx=v[0]-a[0],vy=v[1]-a[1],ux=u[0]-a[0],uy=u[1]-a[1]
  const det=vx*uy-vy*ux
  if(Math.abs(det)<1e-9)continue
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const s=((x-a[0])*uy-(y-a[1])*ux)/det
   const t=((y-a[1])*vx-(x-a[0])*vy)/det
   if(s< -1e-8||t< -1e-8||s+t>1.00000001)continue
   const z=a[2]+s*(v[2]-a[2])+t*(u[2]-a[2]),p=y*w+x
   if(z<=depth[p])continue
   depth[p]=z
   pixels[p*4]=r;pixels[p*4+1]=g;pixels[p*4+2]=b;pixels[p*4+3]=255
  }
 }
 ctx.putImageData(frame,0,0)
}
