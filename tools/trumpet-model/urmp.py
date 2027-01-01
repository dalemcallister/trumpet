# real players (URMP), test only: as recorded; through the phone; with a sampled rhythm section, through the phone
import sys,os,json,io,numpy as np
from tfrecord import *; import lib; from phone import phone
from scipy.io import wavfile; from scipy.signal import resample_poly
def wav(b):
    i=b.find(b'data')+8;n=(len(b)-i)//3*3;r=struct.unpack('<I',b[24:28])[0];w=struct.unpack('<H',b[34:36])[0]
    if w==24: a=np.frombuffer(b[i:i+n],np.uint8).reshape(-1,3).astype(np.int32);a=((a[:,0]<<8|a[:,1]<<16|a[:,2]<<24)>>8)/2**23
    else: a=np.frombuffer(b[i:len(b)-(len(b)-i)%2],np.int16)/2**15
    from math import gcd; g=gcd(r,22050);return resample_poly(a,22050//g,r//g)
def pieces():
    for d in records('urmp/t'):
        e=example(d);g=lambda k:[bytes(v) for _,v in fields(e[k][1])];names=[n.decode() for n in g('inst_names')]
        if names.count('tpt')>1 or len(names)>3: continue
        seq=[]
        for q in g('instrument_sequences'):
            ns=[]
            for k,v in fields(q):
                if k==8: m=dict(fields(v));s=struct.unpack('<d',m[3])[0] if 3 in m else 0.;ns.append((s,struct.unpack('<d',m[4])[0]-s,m[1]))
            seq.append(ns)
        yield g('id')[0].decode(),names,seq,wav(g('audio')[0])
if __name__=='__main__':
    S=lib.sets(['gu']);out=[];k=0;os.makedirs('e_ur',exist_ok=True);T=12
    for id,names,seq,a in pieces():
        tr=seq[names.index('tpt')] if 'tpt' in names else []
        st=(tr or seq[0]);starts=[st[len(st)//6][0]-.3,st[len(st)*3//5][0]-.3] if tr else [st[len(st)//3][0]]
        for s0 in starts:
            s0=max(0,s0);x=a[int(s0*22050):int((s0+T)*22050)];n=len(x);t=[[float(s-s0),float(d),int(p)] for s,d,p in tr if s>=s0 and s+d/2<s0+n/22050];rng=np.random.default_rng(k)
            r,_,_=lib.clip(rng,S,T=T,mode=dict(tr=0,lead=0,comp=1,bass=1,dr=1,lo=-6,hi=0));r=r[:n];band=x/np.sqrt(np.mean(x**2))+r/np.sqrt(np.mean(r**2))*.7
            for tag,y in (('1 plain',x/np.abs(x).max()*.9),('2 phone',phone(x,rng,.7)),('3 phone+rhythm',phone(band,rng,.7))):
                y=y.astype(np.float32);F,O=lib.bp(y);y.tofile(f'e_ur/{k}.x');F.astype(np.float32).tofile(f'e_ur/{k}.F');O.astype(np.float32).tofile(f'e_ur/{k}.O');k+=1
                out.append(dict(n=tag+(' tpt' if tr else ' none'),id=id,tr=t,rows=len(F)))
    json.dump(out,open('e_ur/d.json','w'));print(k,{o['id'] for o in out})
