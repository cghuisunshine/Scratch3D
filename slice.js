// Fixed profile for simple, flat, solid PLA reliefs.
function slice(m){
 check(m.w<200&&m.h<200&&m.depth<15,'Use a smaller model or export STL.')
 check(m.layers.length<=3&&!m.issues.length,'Resolve model warnings or use a full slicer for this shape.')
 let g=['; PenForm experimental | Ender-3 V3 SE | PLA 1.75 | nozzle 0.4','G21','G90','M83','M140 S60','M104 S150','M190 S60','G28','M420 S1','M109 S205','M107','G92 E0','G1 Z2 F600','G1 X5 Y10 F3600','G1 Z0.2 F600','G1 Y95 E4 F900','G1 E-0.7 F1500','G1 Z0.65 F600']
 let x=5,y=95,fil=4,seconds=0,preview=[],retracted=true,F=v=>v.toFixed(3)
 let z=0,k=0
 for(let layer of m.layers){
 let n=Math.round((layer.end-layer.z)/.2),dz=(layer.end-layer.z)/n
 check(n>0&&dz>=.12&&dz<=.25,'Use a layer thickness in steps of 0.2 mm.')
 let rings=[off(layer.paths,-.21),off(layer.paths,-.615)],inside=off(layer.paths,-.98)
 check(rings[0].length,'Increase line width.')
 for(let i=1;i<=n;i++){
 z=layer.z+i*dz;k++;let speed=k===1?18:38
 g.push(';LAYER:'+k);if(k===3)g.push('M106 S255')
 let moves=[];preview.push(moves)
 function line(a,b,travel){
 check(g.length<650000,'Too many moves. Use a smaller model.')
 let X=a+110,Y=b+110,l=Math.hypot(X-x,Y-y)
 check(X>=8&&Y>=8&&X<=212&&Y<=212,'Outside build area.')
 if(travel){
 let lift=l>2||!moves.length
 if(lift&&!retracted){g.push('G1 E-0.7 F1500');seconds+=.1;retracted=true}
 if(lift)g.push('G1 Z'+F(z+.4)+' F600')
 g.push('G0 X'+F(X)+' Y'+F(Y)+' F4800')
 if(lift)g.push('G1 Z'+F(z)+' F600')
 if(retracted){g.push('G1 E0.7 F1500');retracted=false}
 seconds+=l/80
 }else{
 let e=l*dz*(.44-dz*(1-Math.PI/4))/(Math.PI*.875**2)
 g.push('G1 X'+F(X)+' Y'+F(Y)+' E'+e.toFixed(5)+' F'+speed*60)
 fil+=e;seconds+=l/speed;moves.push([x-110,y-110,a,b])
 }
 x=X;y=Y
 }
 for(let group of rings)for(let path of group){
 for(let j=0;j<=path.length;j++){let q=path[j%path.length];line(q.X/S,q.Y/S,!j)}
 }
 let swap=k%2,rows=new Map()
 for(let path of inside)for(let j=0;j<path.length;j++){
 let a=path[j],b=path[(j+1)%path.length],u=swap?'Y':'X',v=swap?'X':'Y'
 if(a[v]>b[v])[a,b]=[b,a]
 for(let row=Math.ceil(a[v]/400);row*400<b[v];row++){
 let pos=a[u]+(b[u]-a[u])*(row*400-a[v])/(b[v]-a[v])
 if(!rows.has(row))rows.set(row,[])
 rows.get(row).push(pos/S)
 }}
 let tracks=[],prev=[]
 for(let row of [...rows.keys()].sort((a,b)=>a-b)){
 let now=[];let pts=rows.get(row).sort((a,b)=>a-b);if(row%2)pts.reverse()
 for(let j=0;j+1<pts.length;j+=2){
 if(Math.abs(pts[j]-pts[j+1])<.12)continue
 let a=pts[j],b=pts[j+1],y0=row*.4
 let match=prev.findIndex(v=>Math.abs(v.end-a)<1.6&&v.row===row-1)
 let track=match<0?[]:prev.splice(match,1)[0].track
 if(!track.length)tracks.push(track)
 track.push([a,b,y0]);now.push({track,end:b,row})
 }
 prev=now
 }
 for(let track of tracks)for(let [a,b,c] of track){
 line(swap?c:a,swap?a:c,true);line(swap?c:b,swap?b:c,false)
 }
 }}
 g.push('G1 E-1 F1500','G1 Z'+F(z+6)+' F600','M104 S0','M140 S0','M107','G1 X10 Y210 F3600','M84','')
 return {g:g.join('\n'),preview,fil,seconds}
}
