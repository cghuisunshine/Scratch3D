"""Rebuild the offline worker from a clean GridSpace/grid-apps checkout.
Use d138275bbe9d4e4030d8cb8b2dcf66607da9295a and pass its path as argv[1].
Only maintainers rebuilding the vendor file need npm.
"""
from pathlib import Path
import re, shutil, subprocess, sys, tempfile

root = Path(sys.argv[1])
with tempfile.TemporaryDirectory() as tmp:
    work = Path(tmp)
    src = work / 'src'
    shutil.copytree(root/'src', src, symlinks=True)
    modules = work / 'node_modules'
    subprocess.run(['npm','install','--prefix',tmp,'--no-audit','--no-fund',
                    'esbuild@0.25.5','three@0.182.0','three-mesh-bvh@0.7.8','earcut@3.0.1'],check=True)
    three = (root/'bin/webpack-three-bundle.js').read_text()
    (src/'ext/three.js').write_text(three.replace('../node_modules','../../node_modules')
        .replace('import * as THREE','import * as Lib') + '\nconst THREE = {...Lib};\n')
    # The fixed device uses simple placeholders. Exclude programmable macros.
    p = src/'kiri/core/print.js'
    text = p.read_text()
    a = text.index('    async createSafeEval()')
    b = text.index('\n    }',text.index('    constReplace(',a))+6
    p.write_text(text[:a]+r"""    async createSafeEval() {}
    disposeSafeEval() {}
    constReplace(str, consts, start, pad, short) {
        return str.replace(/[{](\w+)[}]/g, (_,key)=>consts[key]);
    }"""+text[b:])
    (src/'ext/quickjs.js').write_text('export const getQuickJS=()=>{throw Error("Scripts disabled")}\n')
    for file, dep in [('moto/space.js','tween'),('kiri/mode/fdm/work/post.js','jspoly')]:
        path = src/file
        path.write_text(re.sub('^import .*ext/'+dep+'.js.*\n','',path.read_text(),flags=re.M))
    run = src/'kiri/run'
    text = re.sub(r'^import .*?(JSZip|RasterPath|work/x_|mode/(?!fdm)|load/png).*$', '',
                  (run/'worker.js').read_text(),flags=re.M)
    text = re.sub(r'let drivers = \{[^}]+\}', 'let drivers = {FDM}',text)
    text = re.sub(r'^    concurrent = Math.round.*', '    concurrent = 1,',text,flags=re.M)
    (run/'pen.js').write_text(text+"""
import { conf } from '../app/conf/defaults.js';
self.penKiri={conf,FDM,newWidget,worker};
""")
    subprocess.run(['node_modules/.bin/esbuild','src/kiri/run/pen.js','--bundle','--minify',
                    '--outfile=engine.js'],cwd=tmp,check=True)
    # JSPoly is already bundled for a classic worker. Preserve its global context.
    Path('kiri-fdm.js').write_text('// Kiri:Moto 4.7.0 · see licenses.txt and build-kiri.py\nfunction kiriFDM(){\n'
        +(src/'ext/jspoly.js').read_text()+(work/'engine.js').read_text()+'\n}\n')
