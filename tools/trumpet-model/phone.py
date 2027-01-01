# what a song sounds like after a small speaker, a room, and a phone microphone
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
SR=22050
def phone(x,rng,hard=None):
    h=rng.random() if hard is None else hard; n=len(x)
    f=np.fft.rfftfreq(n,1/SR);l=np.log2(np.maximum(f,40)/800)
    kn=rng.uniform(-9,9,11)*(.3+.7*h);tilt=rng.uniform(-6,2)*h
    x=np.fft.irfft(np.fft.rfft(x)*10**((np.interp(l,np.linspace(-4.3,4,11),kn)+tilt*np.maximum(l,0))/20),n)
    x=sosfilt(butter(2,rng.uniform(80,150+400*h)/(SR/2),'high',output='sos'),x)
    x=sosfilt(butter(2,rng.uniform(9000-5500*h,10500)/(SR/2),'low',output='sos'),x)
    L=int(rng.uniform(.1,.2+.5*h)*SR);ir=rng.standard_normal(L)*np.exp(-np.arange(L)/SR*rng.uniform(7,25));ir*=rng.uniform(.1,.2+.9*h)/np.sqrt((ir**2).sum());ir[0]+=1
    for _ in range(3): ir[rng.integers(20,min(L,500))]+=rng.uniform(-.4,.4)
    x=fftconvolve(x,ir)[:n]
    a=np.abs(x);e=np.sqrt(np.convolve(x*x,np.ones(1100)/1100,'same'))+1e-6;x=x*(e/e.max()+.03)**(-rng.uniform(0,.5)*h) # automatic gain
    x=x/np.abs(x).max();d=rng.uniform(1,1+2*h);x=np.tanh(d*x)/np.tanh(d)
    x=x+rng.standard_normal(n)*np.sqrt(np.mean(x**2))*10**(rng.uniform(-45,-18-6*(1-h))/20)
    return (x/np.abs(x).max()*.9).astype(np.float32)
