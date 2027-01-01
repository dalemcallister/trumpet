import sys,numpy as np,lib,features
from phone import phone
name,which,seed,cnt=sys.argv[1],sys.argv[2].split(','),int(sys.argv[3]),int(sys.argv[4]);S=lib.sets(which);rng=np.random.default_rng(seed);X=[];Y=[]
for i in range(cnt):
    x,tr,_=lib.clip(rng,S);r=2**(rng.uniform(-.4,.4)/12) if rng.random()<.7 else 1
    n=int(len(x)/r);x=np.interp(np.arange(n)*r,np.arange(len(x)),x).astype(np.float32);tr=[(s/r,d/r,p) for s,d,p in tr]
    if rng.random()<.75: x=phone(x,rng)
    F,O=lib.bp(x);f,I,P=features.feats(x,F,O);y=lib.labels(tr,I,P);k=rng.random(len(y))<.2;X.append(f[k].astype(np.float16));Y.append(y[k])
np.savez(f'{name}_{seed}.npz',X=np.concatenate(X),Y=np.concatenate(Y))
