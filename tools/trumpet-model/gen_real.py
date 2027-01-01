# training rows from real players: excerpts retuned, mixed with a sampled rhythm section, heard through the phone
import sys,os,json,numpy as np,lib,features,urmp
from phone import phone
from tfrecord import *
which,seed,mult=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]);S=lib.sets(sys.argv[4].split(','))
def allp():
    for f in 'vt':
        for d in records('urmp/'+f):
            e=example(d);g=lambda k:[bytes(v) for _,v in fields(e[k][1])];names=[n.decode() for n in g('inst_names')];test=f=='t' and len(names)<=3 and names.count('tpt')<2
            if test!=(which=='test'): continue
            tr=[]
            for n,q in zip(names,g('instrument_sequences')):
                if n!='tpt': continue
                for k,v in fields(q):
                    if k==8: m=dict(fields(v));s=struct.unpack('<d',m[3])[0] if 3 in m else 0.;tr.append((s,struct.unpack('<d',m[4])[0]-s,m[1]))
            yield names,tr,urmp.wav(g('audio')[0])
rng=np.random.default_rng(seed);X=[];Y=[];T=10
for names,tr,a in allp():
    for _ in range(int(np.ceil(len(a)/22050/T*mult*(1.6 if tr else .7)))):
        s0=rng.uniform(0,max(.1,len(a)/22050-T));x=a[int(s0*22050):int((s0+T)*22050)];r=2**(rng.uniform(-5,5)/12);sh=12*np.log2(r);sh=round(sh)+rng.uniform(-.4,.4);r=2**(sh/12)
        n=int(len(x)/r);x=np.interp(np.arange(n)*r,np.arange(len(x)),x);t=[((s-s0)/r,d/r,p+round(sh)) for s,d,p in tr]
        if rng.random()<.6:
            b,_,_=lib.clip(rng,S,T=int(np.ceil(n/22050)),mode=dict(tr=0,lead=rng.random()<.25,comp=rng.random()<.8,bass=rng.random()<.8,dr=rng.random()<.7,lo=-10,hi=0));b=b[:n];x=x/np.sqrt(np.mean(x**2)+1e-9)+b/np.sqrt(np.mean(b**2)+1e-9)*10**(rng.uniform(-12,3)/20)
        x=(x/np.abs(x).max()*.9).astype(np.float32)
        if rng.random()<.75: x=phone(x,rng)
        F,O=lib.bp(x);f,I,P=features.feats(x,F,O);y=lib.labels(t,I,P);k=rng.random(len(y))<.25;X.append(f[k].astype(np.float16));Y.append(y[k])
np.savez(f'real{which}_{seed}.npz',X=np.concatenate(X),Y=np.concatenate(Y));print(len(X),np.concatenate(Y).mean())
