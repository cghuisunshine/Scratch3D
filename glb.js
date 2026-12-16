// Static GLB 2.0 meshes. Read embedded data only, without fetching external resources.
function readGLB(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const uint=offset=>view.getUint32(offset,true)
 check(bytes.length>=28&&uint(0)===0x46546c67&&uint(4)===2&&uint(8)===bytes.length,'Choose a binary glTF 2.0 (.glb) file.')
 const end=20+uint(12)
 check(uint(16)===0x4e4f534a&&end+8<=bytes.length&&uint(end+4)===0x004e4942&&end+8+uint(end)<=bytes.length,'Missing embedded GLB geometry.')
 const doc=JSON.parse(strFromU8(bytes.subarray(20,end)))
 const bin=new DataView(bytes.buffer,bytes.byteOffset+end+8,uint(end))
 check(doc.asset?.version==='2.0'&&!doc.buffers?.[0]?.uri,'Use a self-contained GLB 2.0 file.')
 function reader(index,position){
  const a=doc.accessors?.[index],b=doc.bufferViews?.[a?.bufferView]
  check(a&&b&&b.buffer===0&&!a.sparse&&!b.extensions?.EXT_meshopt_compression,'Use an uncompressed GLB with embedded buffers.')
  const size=({5121:1,5123:2,5125:4,5126:4})[a.componentType]
  check(position?a.type==='VEC3'&&a.componentType===5126:a.type==='SCALAR'&&size&&a.componentType!==5126,'Unsupported GLB vertex or index format.')
  const width=position?12:size,stride=b.byteStride??width,base=b.byteOffset??0,offset=a.byteOffset??0
  check([stride,base,offset,b.byteLength,a.count].every(n=>Number.isSafeInteger(n)&&n>=0)&&stride>=width&&
    base+b.byteLength<=bin.byteLength&&offset+(a.count-1)*stride+width<=b.byteLength,'Invalid GLB buffer bounds.')
  const read=i=>{
   const p=base+offset+i*stride
   if(position)return [bin.getFloat32(p,true),bin.getFloat32(p+4,true),bin.getFloat32(p+8,true)]
   return size===4?bin.getUint32(p,true):size===2?bin.getUint16(p,true):bin.getUint8(p)
  }
  return {read,count:a.count}
 }
 const vertices=[],faces=[],paint=[],colors=[],seen=new Set()
 let textured=false,triangles=0
 function visit(index,parent,depth){
  const node=doc.nodes?.[index]
  check(node&&depth<128&&!seen.has(index),'Invalid GLB scene hierarchy.')
  seen.add(index)
  check(node.skin==null&&!node.extensions?.EXT_mesh_gpu_instancing,'Export a static mesh without skinning or GPU instancing.')
  let m
  if(node.matrix)m=new DOMMatrix(node.matrix)
  else{
   const [x,y,z,w]=node.rotation||[0,0,0,1]
   const rotation=new DOMMatrix([
    1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,
    2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,
    2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,0,0,0,1])
   m=new DOMMatrix().translate(...(node.translation||[0,0,0])).multiply(rotation).scale(...(node.scale||[1,1,1]))
  }
  m=parent.multiply(m)
  const flip=m.m11*(m.m22*m.m33-m.m23*m.m32)-m.m12*(m.m21*m.m33-m.m23*m.m31)+m.m13*(m.m21*m.m32-m.m22*m.m31)<0
  if(node.mesh!=null)for(const primitive of doc.meshes[node.mesh].primitives){
   check((primitive.mode??4)===4&&!primitive.extensions?.KHR_draco_mesh_compression,'Export an uncompressed GLB with triangle meshes.')
   const positions=reader(primitive.attributes.POSITION,true)
   const indices=primitive.indices==null?null:reader(primitive.indices,false)
   const count=indices?.count??positions.count
   triangles+=count/3
   check(count%3===0&&triangles<=250000,'Use a triangulated GLB with up to 250,000 faces.')
   const material=doc.materials?.[primitive.material]?.pbrMetallicRoughness
   if(material?.baseColorTexture)textured=true
   const color=material?.baseColorFactor||[.24,.48,.85]
   colors.push(color.slice(0,3).map(v=>Math.round(255*Math.pow(v,1/2.2))))
   const mapped=new Map()
   function vertex(i){
    const id=indices?indices.read(i):i
    if(mapped.has(id))return mapped.get(id)
    check(id<positions.count,'GLB index outside vertex buffer.')
    const [x,y,z]=positions.read(id),p=m.transformPoint({x,y,z})
    // Convert glTF Y-up to the Z-up printer coordinate system.
    check([p.x,p.y,p.z].every(Number.isFinite),'Invalid GLB coordinates.')
    mapped.set(id,vertices.length)
    return vertices.push([p.x,-p.z,p.y])-1
   }
   for(let i=0;i<count;i+=3){
    faces.push([vertex(i),vertex(i+(flip?2:1)),vertex(i+(flip?1:2))])
    paint.push(colors.length-1)
   }
  }
  for(const child of node.children||[])visit(child,m,depth+1)
 }
 for(const root of doc.scenes?.[doc.scene??0]?.nodes||[])visit(root,new DOMMatrix(),0)
 check(faces.length,'No triangles in the active GLB scene.')
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(n=>-n)
 for(const v of vertices)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],v[i]);hi[i]=Math.max(hi[i],v[i])}
 const spans=hi.map((v,i)=>v-lo[i]),k=100/Math.max(...spans)
 check(Number.isFinite(k)&&Number.isFinite(1/k),'Invalid model size.')
 const dims=spans.map(n=>n*k)
 const ids=new Map(),edges=new Map(),parents=[]
 const weld=vertices.map(v=>{
  for(let j=0;j<3;j++)v[j]=(v[j]-lo[j])*k-(j===2?0:dims[j]/2)
  const key=v.map(x=>Math.round(x*1e5)).join()
  if(!ids.has(key)){parents.push(ids.size);ids.set(key,ids.size)}
  return ids.get(key)
 })
 function root(i){
  while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}
  return i
 }
 let degenerate=false,volume=0
 const normals=faces.map(face=>{
  const [a,b,c]=face.map(i=>vertices[i])
  volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6
  for(let j=0;j<3;j++){
   const u=weld[face[j]],v=weld[face[(j+1)%3]]
   const key=Math.min(u,v)*ids.size+Math.max(u,v)
   const prior=edges.get(key)
   const sign=u<v?1:-1
   edges.set(key,prior===undefined?sign:prior===-sign?0:2)
   parents[root(u)]=root(v)
  }
  const n=normal([a,b,c])
  if(!n.some(Boolean))degenerate=true
  return n
 })
 const issues=[],shells=new Set(parents.map(root)).size
 if(degenerate||volume<=0||Array.from(edges.values()).some(n=>n!==0))issues.push('Open, inverted or overlapping faces detected. Repair the mesh in your slicer before printing.')
 if(shells>1)issues.push(shells+' separate mesh components. Check for loose parts.')
 if(textured)issues.push('Preview uses base colours only. Textures are omitted.')
 if(!issues.length)issues.push('Check supports and intersections in your slicer before printing.')
 return {vertices,faces,normals,paint,colors,dims,issues}
}

function glbModel(g,size){
 const k=size/100,points=g.vertices.map(v=>v.map(x=>x*k))
 const [w,h,depth]=g.dims.map(x=>x*k)
 return {w,h,depth,geometry:g,tris:g.faces.map(f=>f.map(i=>points[i])),issues:g.issues}
}
