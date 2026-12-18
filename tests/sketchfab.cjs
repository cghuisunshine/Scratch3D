const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')

// A mirrored, non-uniformly scaled tetrahedron exercises transforms and winding.
function fixture(){
 const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],
  nodes:[{children:[1],translation:[4,-8,6]},{scale:[-1,2,4],mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],
  accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:4},{bufferView:1,componentType:5121,type:'SCALAR',count:12}],
  buffers:[{byteLength:60}],bufferViews:[{buffer:0,byteLength:48},{buffer:0,byteOffset:48,byteLength:12}]}
 const json=JSON.stringify(doc),text=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4))
 const bin=Buffer.concat([Buffer.from(new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1]).buffer),Buffer.from([0,2,1,0,1,3,0,3,2,1,2,3])])
 const ints=(...values)=>Buffer.from(new Uint32Array(values).buffer)
 return Buffer.concat([ints(0x46546c67,2,text.length+bin.length+28,text.length,0x4e4f534a),text,ints(bin.length,0x004e4942),bin])
}
async function test(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const p=await browser.newPage()
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.context().setOffline(true)
  await p.goto(pathToFileURL('index.html').href)
  await p.click('#edward')
  await p.click('#printEdward')
  for(const version of ['engine','full']){
   await p.selectOption('#edwardVersion',version)
   assert(await p.evaluate(()=>model.tris.length>13000))
   assert(await p.isVisible('#meshAuthor'))
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('#export')])
   if(process.env.PENFORM_CAPTURE){
    await d.saveAs('/private/tmp/Edward-'+version+'.stl')
    await p.locator('#view').screenshot({path:'/private/tmp/Edward-'+version+'.png'})
   }
  }
  await p.click('#upload')
  await p.fill('#sketchURL','https://example.org/models/fc463b4b7b9549aa92d9ec57206e729a')
  await p.click('#modelLink button')
  assert(await p.isVisible('#linkProblem'))
  await p.fill('#sketchURL',await p.evaluate(()=>edwardURL))
  await p.click('#modelLink button')
  assert.equal(await p.textContent('#heading'),'Edward the Blue Engine')
  const file={name:'Example.glb',mimeType:'model/gltf-binary',buffer:fixture()}
  await p.setInputFiles('#meshFile',file)
  await p.waitForFunction(()=>!!current.glb)
  assert.equal(await p.textContent('#dims'),'20 × 80 × 40 mm')
  assert(await p.isVisible('#meshCredit'))
  assert(await p.isHidden('#two'))
  await p.click('#slice')
  assert.equal(await p.textContent('#printError'),'')
  assert(await p.isEnabled('#runPrint'))
  await p.click('#closePrint')
  assert(!/inverted/.test(await p.textContent('#warning')))
  await p.fill('input[aria-label="Longest side in millimetres"]','120')
  await p.keyboard.press('Tab')
  assert.equal(await p.textContent('#dims'),'30 × 120 × 60 mm')
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#export')])
  assert.equal((await fs.readFile(await download.path())).readUInt32LE(80),4)
  await p.click('#lab')
  assert.equal(await p.textContent('#partTitle'),'Example')
  await p.click('#close')
  await p.click('#batch')
  await p.click('#pack')
  assert.match(await p.textContent('#report'),/Prepared 1 plate/)
  await p.click('#close')
  await p.click('#thomas')
  await p.waitForFunction(()=>model.train)
  assert(await p.isVisible('#two'))
  assert(await p.isHidden('#meshCredit'))
  await p.setInputFiles('#file',{...file,buffer:Buffer.alloc(10)})
  await p.waitForSelector('#error')
  assert.match(await p.textContent('#error'),/binary glTF/)
  assert.deepEqual(errors,[])
  console.log('Sketchfab URL, attribution, GLB transforms, STL, plate, controls and bad input passed.')
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
