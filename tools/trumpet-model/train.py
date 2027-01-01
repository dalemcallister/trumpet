import numpy as np,glob,pickle,sys
from sklearn.neural_network import MLPClassifier
from sklearn.metrics import roc_auc_score,average_precision_score
L=lambda p:[np.concatenate(a) for a in zip(*[(d['X'].astype(np.float32),d['Y']) for d in map(np.load,sorted(glob.glob(p)))])]
X,Y=L('tr_*.npz');Xt,Yt=L('te_*.npz');print(X.shape,Y.mean())
m=MLPClassifier((int(sys.argv[2]),24),alpha=float(sys.argv[3]),batch_size=512,learning_rate_init=1e-3,max_iter=int(sys.argv[1]),early_stopping=False).fit(X,Y)
for n,a,b in (('train',X,Y),('unseen',Xt,Yt)):
    p=m.predict_proba(a)[:,1];print(n,'auc',roc_auc_score(b,p),'ap',average_precision_score(b,p),'acc',((p>.5)==b).mean(),'rec',(p[b]>.5).mean(),'prec',b[p>.5].mean())
pickle.dump(m,open('m.pkl','wb'))
