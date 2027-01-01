import numpy as np,glob,os,re,subprocess,onnxruntime as ort,tinysoundfont as ts
from scipy.signal import fftconvolve,lfilter,butter
SR=22050;NM='node_modules/'
so=ort.SessionOptions();so.intra_op_num_threads=1
sess=ort.InferenceSession('basic-pitch/basic_pitch/saved_models/icassp_2022/nmp.onnx',so)
N,H=43844,36164
def bp(x):
    F=[];O=[]
    for s in range(0,len(x),H):
        w=np.zeros(N,np.float32);a=max(0,s-3840);seg=x[a:s-3840+N];w[a-(s-3840):a-(s-3840)+len(seg)]=seg
        out=dict(zip([o.name for o in sess.get_outputs()],sess.run(None,{sess.get_inputs()[0].name:w[None,:,None]})))
        f=out['StatefulPartitionedCall:1'][0];o=out['StatefulPartitionedCall:2'][0]
        k=min(len(f)-30,int(np.ceil(min(len(x)-s,H)/256)));F.append(f[15:15+k]);O.append(o[15:15+k])
    return np.concatenate(F),np.concatenate(O)
SEM={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def nm(f):
    m=re.match(r'([A-G])(b|s|#)?(-?\d)\.mp3$',os.path.basename(f))
    return None if not m else 12*(int(m[3])+1)+SEM[m[1]]+({'b':-1,'s':1,'#':1}.get(m[2],0))
_c={}
def load(f):
    if f not in _c:
        c='cache/'+f.replace('/','_')+'.npy'
        if not os.path.exists(c):
            os.makedirs('cache',exist_ok=True);r=subprocess.run(['ffmpeg','-v','quiet','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-t','6','-'],capture_output=True).stdout
            a=np.frombuffer(r,np.float32).copy();i=np.argmax(np.abs(a)>.02*max(1e-6,np.abs(a).max()));a=a[max(0,i-50):];np.save(c+str(os.getpid())+'.npy',a);os.replace(c+str(os.getpid())+'.npy',c)
        _c[f]=np.load(c)
    return _c[f]
class Bank:
    def __init__(s,d): s.m={nm(f):f for f in glob.glob(NM+d+'/*.mp3') if nm(f)}
    def note(s,p,dur,rng,vib):
        k=min(s.m,key=lambda q:(abs(q-p),rng.random()) );a=load(s.m[k]);n=int(dur*SR)
        r=2**((p-k)/12);t=np.arange(n)/SR;dp=vib*np.sin(2*np.pi*5.5*t)*np.clip((t-.15)*4,0,1)
        pos=np.cumsum(r*2**(dp/12));L=len(a)
        if L<400: return np.zeros(n)
        over=pos>=L-2
        y=np.interp(np.minimum(pos,L-2),np.arange(L),a);y[over]=0
        rel=min(n,int(.04*SR));y[-rel:]*=np.linspace(1,0,rel);return y/ (np.sqrt(np.mean(y[:int(.3*SR)]**2))+1e-6)
class SF:
    c={}
    def __init__(s,f,prog): s.f,s.p=f,prog
    def note(s,p,dur,rng,vib):
        if s.f not in SF.c: y=ts.Synth(samplerate=SR,gain=-6);SF.c[s.f]=(y,y.sfload(s.f))
        y,i=SF.c[s.f];y.sounds_off(0) if False else None
        y.program_select(0,i,0,s.p);y.noteon(0,int(p),int(rng.integers(70,120)));n=int(dur*SR);b=np.frombuffer(bytes(y.generate(n)),np.float32).reshape(-1,2).mean(1).copy();y.noteoff(0,int(p));y.generate(SR//2);y.sounds_off(0) if hasattr(y,'sounds_off') else None;y.generate(2048)
        rel=min(n,int(.04*SR));b[-rel:]*=np.linspace(1,0,rel);return b/(np.sqrt(np.mean(b[:int(.3*SR)]**2))+1e-6)
FL=lambda n:Bank('soundfont-for-samplers/FluidR3_GM/'+n+'-mp3');TJ=lambda n:Bank('tonejs-instrument-'+n+'-mp3')
SV=NM+'@coderline/alphatab/dist/soundfont/sonivox.sf2';GU=NM+'generaluser/GeneralUser.sf2'
def sets(which):
    d={'tr':[],'lead':[],'comp':[],'bass':[]}
    if 'fl' in which:
        d['tr']+=[FL('trumpet')]*3+[FL('muted_trumpet')];d['lead']+=[FL(x) for x in 'alto_sax tenor_sax soprano_sax clarinet flute oboe violin trombone voice_oohs choir_aahs synth_voice electric_guitar_clean electric_guitar_jazz overdriven_guitar harmonica french_horn lead_2_sawtooth cello'.split()]
        d['comp']+=[FL(x) for x in 'acoustic_grand_piano bright_acoustic_piano electric_piano_1 electric_guitar_jazz acoustic_guitar_steel drawbar_organ string_ensemble_1'.split()];d['bass']+=[FL('acoustic_bass'),FL('electric_bass_finger')]
    if 'tj' in which:
        d['tr']+=[TJ('trumpet')]*3;d['lead']+=[TJ(x) for x in 'saxophone saxophone violin clarinet flute trombone french-horn cello guitar-electric'.split()];d['comp']+=[TJ(x) for x in 'piano guitar-acoustic guitar-electric organ'.split()];d['bass']+=[TJ('bass-electric'),TJ('contrabass')]
    for k,f in (('sv',SV),('gu',GU)):
        if k in which:
            d['tr']+=[SF(f,56)]*3+[SF(f,59)];d['lead']+=[SF(f,x) for x in (64,65,66,71,73,68,40,57,53,52,27,26,22,60)];d['comp']+=[SF(f,x) for x in (0,1,4,24,26,16,48)];d['bass']+=[SF(f,32),SF(f,33)]
    if 'ms' in which:
        g=lambda n:glob.glob(NM+'@jean-is/sounds/'+n+'.*.sf3')[0]
        d['tr']+=[SF(g('trumpet'),56)]*3+[SF(g('harmon-mute-trumpet'),59)]
        d['lead']+=[SF(g('tenor-sax'),66),SF(g('alto-sax'),65),SF(g('soprano-sax'),64),SF(g('voice-oohs'),53)]
    d={k:[b for b in v if not isinstance(b,Bank) or b.m] for k,v in d.items()};return d
KIT=[f for f in glob.glob(NM+'soundfont-for-samplers/FluidR3_GM/standard-mp3/*.mp3')]
SC=[0,2,3,5,7,9,10]
def line(rng,lo,hi,T,rest):
    t=rng.uniform(0,.6);root=rng.integers(12);ps=[p for p in range(lo,hi+1) if (p-root)%12 in SC];i=rng.integers(len(ps));out=[];beat=rng.uniform(.3,.7)
    while t<T-.3:
        if rng.random()<rest: t+=rng.uniform(.3,2.0);continue
        d=beat*rng.choice([.5,.5,1,1,1.5,2,3]);d=max(.12,d);i=int(np.clip(i+rng.integers(-3,4),0,len(ps)-1));out.append((t,min(d*rng.uniform(.8,1),T-t-.05),ps[i]));t+=d
    return out
def eq(y,rng):
    if EQ and rng.random()<.8:
        f=np.fft.rfftfreq(len(y),1/SR);l=np.log2(np.maximum(f,60)/800);kn=np.interp(l,np.linspace(-4,4,7),rng.uniform(-7,7,7));y=np.fft.irfft(np.fft.rfft(y)*10**(kn/20),len(y))
    return y
EQ=True
def clip(rng,S,T=10,drums=True,mode=None):
    n=T*SR;x=np.zeros(n);tr=[]
    def put(b,notes,g,vib):
        y=np.zeros(n)
        for s,d,p in notes:
            a=b.note(p,d,rng,vib)*10**(rng.uniform(-3,3)/20);i=int(s*SR);a=a[:n-i];y[i:i+len(a)]+=a
        return eq(y,rng)*g
    db=lambda a,b:10**(rng.uniform(a,b)/20)
    m=mode or {'tr':rng.random()<.75,'lead':rng.random()<.6,'comp':rng.random()<.8,'bass':rng.random()<.8,'dr':rng.random()<.7,'lo':-14,'hi':2}
    pick=lambda k:S[k][rng.integers(len(S[k]))]
    other=[]
    if m['tr']: tr=line(rng,53,80,T,.15);x+=put(pick('tr'),tr,1,rng.choice([0,.1,.25]))
    if m['lead']: other=line(rng,50,82,T,.35);x+=put(pick('lead'),other,db(m['lo']+2,m['hi']),rng.choice([0,.15,.4]))
    if m['comp']:
        b=pick('comp');t=0;c=[];bt=rng.uniform(.4,1.2)
        while t<T-.3:
            r=rng.integers(45,62)
            for q in rng.choice([[0,3,7],[0,4,7,10],[0,3,7,10],[0,5,7]] if False else [0,1,2],1): c+=[(t,min(bt*.9,T-t-.05),r+z) for z in ([0,3,7],[0,4,7,10],[0,3,7,10])[q]]
            t+=bt*rng.choice([1,1,2])
        x+=put(b,c,db(m['lo']-4,m['hi']-4),0)
    if m['bass']: x+=put(pick('bass'),line(rng,28,48,T,.05),db(m['lo']+2,m['hi']),0)
    if m['dr'] and KIT:
        bt=rng.uniform(.15,.35);ks=rng.choice(KIT,4);t=0
        while t<T-.2:
            a=load(ks[rng.integers(4)]);a=a[:n-int(t*SR)][:SR];
            if len(a): x[int(t*SR):int(t*SR)+len(a)]+=a/(np.abs(a).max()+1e-6)*db(-10,4)
            t+=bt*rng.integers(1,3)
    if rng.random()<.7:
        L=int(rng.uniform(.1,.6)*SR);ir=rng.standard_normal(L)*np.exp(-np.arange(L)/SR*rng.uniform(8,25));ir*=rng.uniform(.1,.6)/np.sqrt((ir**2).sum());ir[0]+=1;x=fftconvolve(x,ir)[:n]
    if rng.random()<.7: b,a=butter(1,[rng.uniform(80,400)/(SR/2),rng.uniform(4000,10500)/(SR/2)],'band');x=lfilter(b,a,x)
    x+=rng.standard_normal(n)*np.sqrt(np.mean(x**2)+1e-9)*10**(rng.uniform(-50,-22)/20)
    return (x/np.abs(x).max()*.9).astype(np.float32),tr,other
W=np.hanning(2049)[:-1];NH=10
def feats(x,F,O):
    n=len(F);pad=np.concatenate([np.zeros(1024),x,np.zeros(4096)]);S=np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(pad,2048)[::256][:n]*W))
    L=np.log(S+1e-3);P=np.arange(52,85);f0=440*2**((P-69)/12)*2048/SR
    A=np.zeros((n,33,15),np.float32)
    for j,f in enumerate(f0):
        for k in range(15):
            c=f*(k+1) if k<NH else f*(k-NH+1.5);w=max(1,c*.02) if k<NH else 1;a=int(round(c-w));b=int(round(c+w))+1
            A[:,j,k]=L[:,a:b].max(1) if a<1025 else -7
    D=(-24,-8,0,8,24);T=np.arange(n);I,J=np.where(F[:,31:64]>.15);ref=A[I,J,:NH].max(1)[:,None];X=[]
    for d in D:
        q=I+d;ok=(q>=0)&(q<n);q=np.clip(q,0,n-1);a=np.clip(A[q,J]-ref,-7,3);a[~ok]=-7;X+=[a/3,(F[q,J+31]*ok)[:,None],(O[q,J+31]*ok)[:,None]]
    X.append(((P[J]-68)/12)[:,None]);return np.concatenate(X,1).astype(np.float32),I,J+52
def labels(tr,I,P):
    t=I*256/SR;y=np.zeros(len(I),bool)
    for s,d,p in tr: y|=(P==p)&(t>=s-.02)&(t<s+d+.02)
    return y
