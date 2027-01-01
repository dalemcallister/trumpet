import numpy as np,glob,pickle,sys,json
from sklearn.neural_network import MLPClassifier
# args: out iters cols(old|new|all) urmp-repeat globs...
out,it,cols,rep=sys.argv[1],int(sys.argv[2]),sys.argv[3],int(sys.argv[4]);X=[];Y=[]
for g in sys.argv[5:]:
    for p in sorted(glob.glob(g)):
        d=np.load(p);r=rep if p.startswith('real') else 1
        X+=[d['X'].astype(np.float32)]*r;Y+=[d['Y']]*r
X=np.concatenate(X);Y=np.concatenate(Y)
old=[k for b in range(5) for k in range(b*32,b*32+17)]+[160];new=[k for b in range(5) for k in range(b*32+15,b*32+32)]+[160]
if cols!='all': X=X[:,old if cols=='old' else new]
print(X.shape,Y.mean());m=MLPClassifier((64,24),alpha=1e-2,batch_size=512,learning_rate_init=1e-3,max_iter=it).fit(X,Y);print(out,m.loss_)
json.dump([{'weights':[[round(float(v),4) for v in r] for r in w],'bias':[round(float(v),4) for v in b]} for w,b in zip(m.coefs_,m.intercepts_)],open(out,'w'),separators=(',',':'))
