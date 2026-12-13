# Rebuild site/index.html and sw.js without re-processing photos (images already in the repo's img/ folder)
import json,os,re,sys
sys.path.insert(0,'.')
VER=sys.argv[1]
D=json.load(open('data3.json'));ids=json.load(open('ids.json'))
src=open('build3.py').read()
# reuse static() and page() from build3 without the image processing
ns={'json':json,'os':os,'D':D,'ids':ids,'svg':{}}
import html as H;ns['H']=H;ns['e']=H.escape
exec(src[src.index('def static('):src.index("head='<link")],ns)
CUST={i for i in ids if os.path.exists(f'myimg/{i}.jpg')}
head='<link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icon-192.png"><link rel="icon" href="icon-192.png">'
os.makedirs('site',exist_ok=True)
open('site/index.html','w').write(ns['page'](head,ns['static'](lambda i:f'img/{i}_{0 if i in CUST else 1}.jpg'),{i:([f'img/{i}_0.jpg'] if i in CUST else [f'img/{i}_0.jpg',f'img/{i}_1.jpg']) for i in ids}))
files=['./','index.html','manifest.json','icon-192.png','icon-512.png','lib/exercises.json']+[f'img/{i}_{j}.jpg' for i in ids for j in ((0,) if i in CUST else (0,1))]
sw=src[src.index('open(\'site/sw.js\''):src.index('print(os.path')]
exec(sw.replace("fitness-v39",VER),{'json':json,'files':files})
print(os.path.getsize('site/index.html')//1024,'KB')
