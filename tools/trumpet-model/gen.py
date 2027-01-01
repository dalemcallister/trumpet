import sys,numpy as np,lib
name,which,seed,cnt=sys.argv[1],sys.argv[2].split(','),int(sys.argv[3]),int(sys.argv[4]);S=lib.sets(which);rng=np.random.default_rng(seed);X=[];Y=[]
for i in range(cnt):
    x,tr,_=lib.clip(rng,S);F,O=lib.bp(x);f,I,P=lib.feats(x,F,O);y=lib.labels(tr,I,P);k=rng.random(len(y))<.3;X.append(f[k].astype(np.float16));Y.append(y[k])
np.savez(f'{name}_{seed}.npz',X=np.concatenate(X),Y=np.concatenate(Y));print(name,seed,len(np.concatenate(Y)),np.concatenate(Y).mean())
