# usage: blender -b -P test_build.py -- module name1 name2 ...   (renders a test sheet to scratchpad)
import sys, os, importlib
sys.path.insert(0, os.path.dirname(__file__))
from lib import *
import sheet
argv = sys.argv[sys.argv.index('--') + 1:]
mod = importlib.import_module(argv[0])
names = argv[1:] or list(mod.BUILDERS)
reset()
objs = []
for n in names:
    o = mod.BUILDERS[n]()
    objs.append(o)
    print('BUILT', o.name, sheet.tris_of(o))
out = '/private/tmp/claude-501/s/471600148310/scratchpad/test'
files = sheet.render_each(objs, out, res=420, azim=float(os.environ.get('AZ', -35)), elev=float(os.environ.get('EL', 16)), label_fn=lambda o: '%s  %d tris' % (o.name, sheet.tris_of(o)))
sheet.tile(files, out + '/sheet_%s.png' % argv[0], cols=min(4, len(files)), res=420)
bpy.ops.wm.save_as_mainfile(filepath=out + '/test_%s.blend' % argv[0])
