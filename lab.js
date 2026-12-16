function coupon(){
 // 30 × 20 mm outside, 26 × 16 mm opening, 2 mm tall.
 let outer=[pt(-15,-10),pt(15,-10),pt(15,10),pt(-15,10)]
 let inner=[pt(-13,-8),pt(-13,8),pt(13,8),pt(13,-8)]
 return mesh([{z:0,end:2,paths:[outer,inner]}])
}
const results=[
 ['Draw circle',360,4328],['Draw rectangle',4,152],['Draw square',4,152],['Draw triangle',3,164],['House · plate',388,4928],['Rangoli',864,7868],['Square loops',4,152],['Pattern 1',144,3740],['Pattern 2',24,308],['Square orbit · rebuilt',144,4176],['List hexagon · new',6,152]
]
function lab(){
 modal('Print checks','<div class="seg labtabs"><button id=part>Current model</button><button id=test>Test frame</button><button id=evidence>Test results</button></div><div id=panel></div>')
 function section(id){
 for(let key of ['part','test','evidence'])active($(key),id===key)
 let root=$('panel')
 if(id==='evidence'){
 root.innerHTML='<h3>9 downloaded projects · 2 exercises</h3><p>Every line endpoint matched Scratch VM 5.0.300 within 0.000001 Scratch step. Timed speech and waits were skipped. These tests used an 80 mm drawing, 2.4 mm lines and 4 mm thickness.</p><table><thead><tr><th>Project</th><th>Lines</th><th>Layers</th></tr></thead><tbody>'+results.map(([name,n])=>'<tr><td>'+name+'</td><td>'+n+'</td><td>'+(name.startsWith('House')?26:20)+'</td></tr>').join('')+'</tbody></table><p>All 11 exported files passed independent checks for closed surfaces, consistent face orientation and positive volume. House needed a backing plate. The Pen interpreter skips projects that rely on stamps. Choose a saved frame in Costume studio instead.</p><h3>Costume studio</h3><p>Ten STL exports from three train projects passed the same geometry checks with backing plates. Check the preview for missing parts or misaligned sprites.</p><p><b>Physical tests pending.</b> Run Test frame to record measurements for your printer.</p><p>Sources · <a href="https://kanini.ashanet.org/Media/lesson%20plans/Basics%20of%20Programming%20Lesson%20Plans/Lesson%20plans/Lesson%20plan%20-%2016/Lesson%20Plan%20-16.html" target="_blank" rel="noopener">Asha lesson 16</a> · <a href="https://github.com/charlzbenny/Scratch-Projects" target="_blank" rel="noopener">Scratch Projects</a> · <a href="https://cserg.cs.mtu.edu/publications/yarroch2014book-CCP.ScratchBookletV1.pdf#page=39" target="_blank" rel="noopener">Circle of Squares</a></p>'
 return
 }
 let frame=id==='test',m=frame?coupon():model
 if(!m){root.textContent='Resolve the model warning or choose Test frame.';return}
 let title=frame?'Calibration frame':current.name,nominal=[m.w,m.h,m.depth].map(v=>+v.toFixed(3))
 root.innerHTML='<h3 id=partTitle></h3><p>'+nominal.join(' × ')+' mm · '+m.tris.length.toLocaleString()+' triangles</p>'+
 (frame?'<svg class=frame viewBox="0 0 320 138" aria-label="Test frame with 30 by 20 mm outside dimensions"><path d="M88 20h144v96H88z M98 30v76h124V30z" fill="#7453df" fill-rule="evenodd"/><text x="160" y="73" text-anchor="middle" font-size="13">26 × 16 hole</text><text x="160" y="134" text-anchor="middle">30 mm</text><text x="240" y="73">20 mm</text></svg><p>2 mm walls and height. Slice the STL in Creality Print using your confirmed printer and material. Keep scale at 100%. After cooling, measure the outside dimensions with callipers.</p>':'<p>'+(current.preset?'Edward · PenForm print model':current.glb?'Imported GLB geometry':current.surface?describeArt(current):current.lines.length+' Pen segments · '+current.lines.blocks.length+' distinct executed block types')+'</p><details><summary>Show Scratch blocks</summary><small>'+(current.glb?'This model uses a 3D file.':current.surface?'This model uses costume artwork.':current.lines.blocks.join(', '))+'</small></details>')+
 (m.issues.length?'<div class=notice id=labwarn></div>':'<p class=good>Each mesh edge has two faces. Check the slicer preview before printing.</p>')+
 '<button class="primary full" id=partDownload>Download '+(frame?'test frame':'model')+' STL</button><hr><h3>Record a physical print</h3><p>Measurements stay in this tab until you download the report or close this form.</p><form id=record><label>Printer and material<input id=printerName placeholder="Model, filament, nozzle" required maxlength=120></label><div class=row>'+['Width','Depth','Height'].map((l,i)=>'<label>'+l+' (mm)<input id=m'+i+' type=number required min=0.01 max=500 step=0.001 placeholder="'+nominal[i]+'"></label>').join('')+'</div><label>Tolerance in mm<input type=number min=.01 max=5 step=.01 required value=.3 id=tol></label><small>Choose a tolerance for your lesson. The default is an example.</small><label>Visual check<select required id=finish><option value="">Choose outcome</option><option>Complete and intact</option><option>Missing or broken features</option><option>Warped or lifted</option></select></label><p id=delta aria-live=polite></p><button class=full>Save test report (.json)</button></form>'
 $('partTitle').textContent=title
 if(m.issues.length)$('labwarn').textContent=m.issues.join(' ')
 $('partDownload').disabled=m.issues.some(v=>v.includes('Mesh edges'));on('partDownload',()=>save(title+'.stl',stl(m)))
 function readings(){
 let measured=[0,1,2].map(i=>$('m'+i).valueAsNumber),errors=measured.map((v,i)=>+(v-nominal[i]).toFixed(3)),tol=$('tol').valueAsNumber
 let dims=errors.every(e=>Math.abs(e)<=tol)
 let complete=measured.every(Number.isFinite)&&Number.isFinite(tol)
 $('delta').textContent=complete?'Differences in mm · '+errors.join(' / ')+' · '+(dims?'Within tolerance':'Outside tolerance'):''
 return {date:new Date().toISOString(),source:'Manual measurement',printer:$('printerName').value,part:title,settings:frame?null:{mode:current.glb?'glb':current.surface?'costumes':$('mode').value,stroke:+$('stroke').value,engraved:!current.surface&&$('mode').value==='plate'&&$('stamp').checked},meshWarnings:m.issues,axes:['width','depth','height'],units:'mm',nominal,measured,errors,tolerance:tol,visual:$('finish').value,passed:dims&&$('finish').selectedIndex===1}
 }
 $('record').oninput=readings
 $('record').onsubmit=e=>{e.preventDefault();save('PenForm-print-check.json',JSON.stringify(readings(),null,2))}
 }
 for(let key of ['part','test','evidence'])on(key,()=>section(key))
 section('part')
}
on('lab',lab)
