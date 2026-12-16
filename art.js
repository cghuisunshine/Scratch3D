// Local-only costume extraction. Never insert imported SVG markup into the page.
function artwork(p,bytes){
 const targets=p.targets.filter(t=>t.costumes?.length).sort((a,b)=>Number(a.isStage)-Number(b.isStage))
 check(targets.length,'No costumes found.')
 const keys=new Set(targets.flatMap(t=>t.costumes.map(assetKey)))
 let size=0
 const assets=unzipSync(bytes,{filter:f=>{
 if(!keys.has(f.name)||!(/\.(svg|png)$/i.test(f.name)))return false
 size+=f.originalSize;check(size<64000000,'Costumes exceed 64 MB. Remove unused sprites.')
 return true}})
 return {targets,assets}
}
function assetKey(c){return c.md5ext||c.assetId+'.'+c.dataFormat}
function newPart(art,i=0,level=1){
 const t=art.targets[i]
 let frame=t.currentCostume||0,cs=t.costumes
 if(cs[frame]?.dataFormat==='png'&&art.assets[assetKey(cs[frame])]?.length<300){
 let largest=Math.max(...cs.map(c=>art.assets[assetKey(c)]?.length||0))
 if(largest>500)frame=cs.findIndex(c=>art.assets[assetKey(c)]?.length===largest)
 }
 return {i,frame,x:0,y:0,scale:100,angle:0,level}
}
function svgDoc(bytes){
 const text=strFromU8(bytes)
 check(!/<!DOCTYPE|<!ENTITY|<script|<foreignObject|<animate|@import|<set\s/i.test(text),'Use a static SVG without scripts or external content.')
 const doc=new DOMParser().parseFromString(text,'image/svg+xml')
 const root=doc.documentElement
 check(root.localName==='svg'&&!doc.getElementsByTagName('parsererror').length,'Invalid SVG.')
 const vb=(root.getAttribute('viewBox')||'').trim().split(/[ ,]+/).map(Number)
 let w=vb[2]||parseFloat(root.getAttribute('width')),h=vb[3]||parseFloat(root.getAttribute('height'))
 check(w>0&&h>0&&w<=10000&&h<=10000,'Missing or oversized SVG dimensions.')
 return {root,w,h,left:vb[0]||0,top:vb[1]||0}
}
// Flatten SVG curves with a tolerance relative to the source canvas.
function vectorShape(doc){
 const {root,w,h,left,top}=doc
 let paths=[],count=0,tolerance=Math.max(w,h)/2400
 function visit(el,transform,style){
 check(++count<5000,'Too many SVG elements.')
 let tag=el.localName
 if(['title','metadata','desc','defs','linearGradient','radialGradient'].includes(tag))return
 let get=k=>el.getAttribute(k)||''
 if(get('clip-path')||get('mask')||get('filter'))throw Error('Clipped graphic')
 if(get('display')==='none'||get('visibility')==='hidden'||get('opacity')==='0')return
 let attrs={...style}
 for(let key of ['fill','fill-opacity','stroke','stroke-opacity','stroke-width','fill-rule'])if(get(key))attrs[key]=get(key)
 for(let rule of get('style').split(';')){let [key,val]=rule.split(':');if(val)attrs[key.trim()]=val.trim()}
 let tr=(transform+' '+get('transform')).trim()
 if(tag==='svg'||tag==='g'){
 for(let i=0;i<el.childNodes.length;i++){let child=el.childNodes[i];if(child.nodeType===1)visit(child,tr,attrs)}
 return
 }
 let d=get('d')
 if(tag!=='path')throw Error('Rendered SVG elements')
 if(!d)return
 let fill=attrs.fill!=='none'&&attrs['fill-opacity']!=='0',stroke=attrs.stroke&&attrs.stroke!=='none'&&attrs['stroke-opacity']!=='0'&&Number(attrs['stroke-width']||1)>0
 if(!fill&&!stroke)return
 let path=Drawing.svgpath(d).abs().unshort().unarc().transform(tr)
 check(!path.err,'Invalid vector path.')
 let rings=[],ring,x=0,y=0
 const put=(a,b)=>{check(Number.isFinite(a+b)&&Math.abs(a)+Math.abs(b)<100000,'Bad SVG coordinates.');ring.push(pt(a-left,b-top));x=a;y=b}
 function curve(a,b,c,d,e,f,g,h,depth=0){
 if(depth>=10||Math.max(Math.hypot(3*c-2*a-g,3*d-2*b-h),Math.hypot(3*e-2*g-a,3*f-2*h-b))<tolerance*4){put(g,h);return}
 let u=(a+3*c+3*e+g)/8,v=(b+3*d+3*f+h)/8
 curve(a,b,(a+c)/2,(b+d)/2,(a+2*c+e)/4,(b+2*d+f)/4,u,v,depth+1)
 curve(u,v,(c+2*e+g)/4,(d+2*f+h)/4,(e+g)/2,(f+h)/2,g,h,depth+1)
 }
 path.iterate(seg=>{
 let [op,a,b,c,d,e,f]=seg
 switch(op){
 case 'M':ring=[];rings.push(ring);put(a,b);break
 case 'H':put(a,y);break
 case 'V':put(x,a);break
 case 'L':put(a,b);break
 case 'Q':curve(x,y,(x+2*a)/3,(y+2*b)/3,(c+2*a)/3,(d+2*b)/3,c,d);break
 case 'C':curve(x,y,a,b,c,d,e,f);break
 case 'Z':case 'z':ring.push(ring[0]);x=ring[0].X/S+left;y=ring[0].Y/S+top;break
 default:throw Error('Unsupported segment')
 }
 check(ring.length<24000,'Path limit')
 })
 if(fill){
 let cc=new C.Clipper(2),out=[]
 cc.AddPaths(rings,0,true);cc.Execute(1,out,attrs['fill-rule']==='evenodd'?0:1,1)
 paths.push(...out)
 }
 if(stroke){
 let axes=Drawing.svgpath('M0 0L1 0L0 1').transform(tr).abs().round(6).segments
 let [[,a,b],[,c,d],[,e,f]]=axes,scale=Math.sqrt(Math.abs((c-a)*(f-b)-(d-b)*(e-a)))
 paths.push(...off(rings,Number(attrs['stroke-width']||1)*scale/2,true))
 }
 check(paths.length<15000,'Vector too complex.')
 }
 visit(root,'',{})
 let out=flat(boolean(paths))
 check(out.length,'Empty SVG.')
 return out
}
function maskPaths(pixels,w,h,fn){
 let buffer=new Uint8Array(w*h)
 for(let i=0;i<buffer.length;i++)buffer[i]=fn(pixels,4*i)?1:0
 const shapes=Drawing.contours().size([w,h]).thresholds([.5])(buffer)[0].coordinates
 check(shapes.length<12000,'Too much image noise. Try another threshold.')
 let rings=[]
 for(let shape of shapes)for(let [i,pts] of shape.entries()){
 let ring=Drawing.simplify(pts.map(([x,y])=>({x,y})),.72,true).map(({x,y})=>pt(x,y))
 if(ring.length<3||Math.abs(C.Clipper.Area(ring))<S*S*2)continue
 if(C.Clipper.Orientation(ring)!==(i===0))ring.reverse()
 rings.push(ring)
 }
 return rings
}
function cleanArt(paths,minimum){
 let result=[]
 for(let poly of boolean(paths)){
 if(Math.abs(C.Clipper.Area(poly.outer))<minimum*minimum*S*S)continue
 for(let ring of [poly.outer,...poly.holes]){
 let clean=C.Clipper.CleanPolygon(ring,Math.max(2,minimum*S*.15))
 if(clean.length>=3&&Math.abs(C.Clipper.Area(clean))>=minimum*minimum*S*S)result.push(clean)
 }}
 return flat(boolean(result))
}
function makeSurface(art,size,height,plate,pass=0){
 let {bands}=art
 let bounds0=C.Clipper.GetBounds(bands[0].paths),cx=(bounds0.left+bounds0.right)/2,cy=(bounds0.top+bounds0.bottom)/2
 let k=size/Math.max(bounds0.right-bounds0.left,bounds0.bottom-bounds0.top)
 check(Number.isFinite(k)&&k>0,'No visible artwork. Choose another costume or adjust the threshold.')
 let layers=[],previous=null
 for(let band of bands){
 let paths=band.paths.map(r=>r.map(p=>pt((p.X-cx)*k,(cy-p.Y)*k)).reverse())
 paths=cleanArt(paths,.18+pass*.1)
 if(previous)paths=cleanArt(flat(boolean(paths,off(previous,-.26-.04*pass),0)),.23+pass*.08)
 if(!paths.length)continue
 let z=layers.at(-1)?.end||0
 let end=band.fraction*height
 if(end<=z)continue
 layers.push({paths,z,end});previous=paths
 }
 check(layers.length,'No printable outlines. Increase size or change costume.')
 layers.at(-1).end=height
 if(plate){
 let b=C.Clipper.GetBounds(layers[0].paths),W=Math.max(-b.left,b.right)/S+2,H=Math.max(-b.top,b.bottom)/S+2
 for(let l of layers){l.z+=1.2;l.end+=1.2}
 layers.unshift({z:0,end:1.2,paths:[[pt(-W,-H),pt(W,-H),pt(W,H),pt(-W,H)]]})
 }
 let m=mesh(layers)
 if(pass<3&&m.issues.some(v=>v.includes('Mesh edges')))return makeSurface(art,size,height,plate,pass+1)
 m.simplified=pass
 if(art.bands.length>1&&layers.length===(plate?2:1))m.issues.push('Only one height survived. Adjust the threshold or increase model size.')
 return m
}
async function imageFrom(bytes,format){
 let url=URL.createObjectURL(new Blob([bytes],{type:format==='svg'?'image/svg+xml':'image/png'}))
 try{let img=new Image();img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
}
function surfaceCanvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
async function prepareArt(art,parts,options,decode=imageFrom,canvas=surfaceCanvas){
 let entries=[],xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity
 for(let part of parts){
 let t=art.targets[part.i],c=t.costumes[part.frame],bytes=art.assets[assetKey(c)],fmt=c.dataFormat.toLowerCase()
 check(bytes,'Missing costume file. Choose another frame.')
 let doc=fmt==='svg'?svgDoc(bytes):null
 if(!doc){check(bytes.length>=24&&bytes[0]===137,'Unsupported bitmap.');let dv=new DataView(bytes.buffer,bytes.byteOffset);check(dv.getUint32(16)*dv.getUint32(20)<16000000,'Image is too large.')}
 let img=await decode(bytes,fmt,doc),w=doc?.w||img.width,h=doc?.h||img.height
 let a=(part.angle+(t.rotationStyle==='all around'?(t.direction??90)-90:0))*rad,f=(t.size??100)*part.scale/10000/(c.bitmapResolution||1)
 let mirror=t.rotationStyle==='left-right'&&t.direction<0?-1:1
 let A=f*Math.cos(a)*mirror,B=f*Math.sin(a)*mirror,D=f*Math.cos(a),E=-f*Math.sin(a)
 let x=(t.x||0)+part.x-A*(c.rotationCenterX??w/2)-E*(c.rotationCenterY??h/2),y=-(t.y||0)-part.y-B*(c.rotationCenterX??w/2)-D*(c.rotationCenterY??h/2)
 for(let i of [0,w])for(let j of [0,h]){
 let X=x+A*i+E*j,Y=y+B*i+D*j
 xmin=Math.min(xmin,X);xmax=Math.max(xmax,X);ymin=Math.min(ymin,Y);ymax=Math.max(ymax,Y)
 }
 entries.push({part,img,doc,w,h,A,B,D,E,x,y})
 }
 let scale=840/Math.max(xmax-xmin,ymax-ymin)
 check(Number.isFinite(scale)&&scale>0,'Invalid artwork scale.')
 let W=Math.ceil((xmax-xmin)*scale)+8,H=Math.ceil((ymax-ymin)*scale)+8
 let preview=canvas(W,H),ctx=preview.getContext('2d',{willReadFrequently:true}),sources=[],placements=[]
 let all=[],layers=[]
 for(let {part,img,doc,w,h,A,B,D,E,x,y} of entries){
 let mat=[A*scale,B*scale,E*scale,D*scale,(x-xmin)*scale+4,(y-ymin)*scale+4]
 placements.push({mat,w,h});let tmp=canvas(W,H),g=tmp.getContext('2d',{willReadFrequently:true})
 g.setTransform(...mat);g.imageSmoothingEnabled=true;g.drawImage(img,0,0,w,h);ctx.drawImage(tmp,0,0)
 if(options.smart){
 const ratio=256/Math.max(W,H),w=Math.round(W*ratio),h=Math.round(H*ratio)
 const small=canvas(w,h).getContext('2d')
 small.drawImage(tmp,0,0,w,h)
 const pixels=small.getImageData(0,0,w,h).data
 for(let i=0;i<pixels.length;i+=4){
 if(pixels[i+3]<options.alpha||options.white&&Math.min(pixels[i],pixels[i+1],pixels[i+2])>=245)pixels[i+3]=0
 }
 layers.push({name:art.targets[part.i].name,pixels,w,h})
 sources.push(doc?'SVG':'PNG')
 continue
 }
 let paths
 if(doc&&!options.white){
 try{
 let vector=vectorShape(doc)
 paths=vector.map(r=>r.map(p=>pt((mat[0]*p.X+mat[2]*p.Y)/S+mat[4],(mat[1]*p.X+mat[3]*p.Y)/S+mat[5])))
 if(A*D-E*B<0)paths.forEach(r=>r.reverse())
 sources.push('SVG paths')
 }catch{paths=null}
 }
 if(!paths){
 let pixels=g.getImageData(0,0,W,H).data
 paths=maskPaths(pixels,W,H,(p,i)=>p[i+3]>=options.alpha&&(!options.white||Math.min(p[i],p[i+1],p[i+2])<245))
 sources.push(doc?'SVG traced':'PNG traced')
 }
 check(paths.length,'Blank frame. Choose another costume or reduce the opacity threshold.')
 all.push({paths,level:part.level})
 }
 if(options.smart)return {layers,preview,sources,parts,options,placements,scale}
 let bands=[],levels=[...new Set(all.map(a=>a.level))].sort((a,b)=>a-b)
 let tones=[]
 if(options.relief){
 let pixels=ctx.getImageData(0,0,W,H).data
 for(let j=0;j<2;j++)tones.push(maskPaths(pixels,W,H,(p,i)=>p[i+3]>=options.alpha&&(.2126*p[i]+.7152*p[i+1]+.0722*p[i+2])<options.dark-j*68))
 }
 for(let [i,level] of levels.entries()){
 let shape=flat(boolean(all.filter(a=>a.level>=level).flatMap(a=>a.paths)))
 let higher=flat(boolean(all.filter(a=>a.level>level).flatMap(a=>a.paths)))
 let top=level/levels.at(-1),base=(levels[i-1]||0)/levels.at(-1)
 bands.push({paths:shape,fraction:options.relief?base+.65*(top-base):top})
 for(let [j,tone] of tones.entries()){
 let detail=flat(boolean(shape,tone,0))
 if(detail.length)bands.push({paths:flat(boolean(higher,detail)),fraction:base+(j===0?.825:1)*(top-base)})
 }
 }
 check(bands[0].paths.length,'Empty silhouette.')
 return {bands,preview,sources,parts,options,placements,scale}
}
