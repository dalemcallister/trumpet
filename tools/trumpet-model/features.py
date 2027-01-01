# lib.feats plus the same tone levels measured against the recording's own average colour
import numpy as np,lib
SR=22050
P=np.arange(52,85);f0=440*2**((P-69)/12)*2048/SR
def tones(L):
    A=np.full((len(L),33,15),-7.,np.float32)
    for j,f in enumerate(f0):
        for k in range(15):
            c=f*(k+1) if k<10 else f*(k-10+1.5);w=max(1,c*.02) if k<10 else 1;a=int(np.floor(c-w+.5));b=int(np.floor(c+w+.5))+1
            if a<1025: A[:,j,k]=L[:,a:b].max(1)
    return A
def colour(L):
    m=L.mean(0);c=np.concatenate([[0],np.cumsum(m)]);i=np.arange(1025);r=np.maximum(4,np.floor(i*.3)).astype(int)
    a=np.maximum(0,i-r);b=np.minimum(1025,i+r+1);return ((c[b]-c[a])/(b-a)).astype(np.float32)
def feats(x,F,O):
    n=len(F);pad=np.concatenate([np.zeros(1024),x,np.zeros(4096)]);S=np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(pad,2048)[::256][:n]*lib.W))
    L=np.log(S+1e-3).astype(np.float32);A=tones(L);B=tones(L-colour(L))
    I,J=np.where(F[:,31:64]>.15);X=[]
    ra=A[I,J,:10].max(1)[:,None]
    for d in (-24,-8,0,8,24):
        q=I+d;ok=(q>=0)&(q<n);q=np.clip(q,0,n-1)
        a=np.clip(A[q,J]-ra,-7,3);a[~ok]=-7
        b=np.clip(B[q,J],-4,6);b[~ok]=-4
        X+=[a/3,(F[q,J+31]*ok)[:,None],(O[q,J+31]*ok)[:,None],b/3]
    X.append(((P[J]-68)/12)[:,None]);return np.concatenate(X,1).astype(np.float32),I,J+52
