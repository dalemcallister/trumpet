import pickle,json,sys
m=pickle.load(open('m.pkl','rb'));json.dump([{'weights':[[round(float(v),4) for v in r] for r in w],'bias':[round(float(v),4) for v in b]} for w,b in zip(m.coefs_,m.intercepts_)],open('model.json','w'),separators=(',',':'))
