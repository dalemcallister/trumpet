import struct
def vint(b,i):
    r=s=0
    while 1:
        c=b[i];i+=1;r|=(c&127)<<s;s+=7
        if c<128:return r,i
def fields(b):
    b=memoryview(b);i=0
    while i<len(b):
        k,i=vint(b,i);w=k&7
        if w==2: n,i=vint(b,i);yield k>>3,b[i:i+n];i+=n
        elif w==0: v,i=vint(b,i);yield k>>3,v
        elif w==5: yield k>>3,b[i:i+4];i+=4
        elif w==1: yield k>>3,b[i:i+8];i+=8
def records(f):
    with open(f,'rb') as h:
        while (a:=h.read(12)): n=struct.unpack('<Q',a[:8])[0];d=h.read(n);h.read(4);yield d
def example(d):
    out={}
    for _,fs in fields(d):
        for _,e in fields(fs):
            m=dict(fields(e));k=bytes(m[1]).decode();
            for kind,l in fields(m[2]): out[k]=(kind,l)
    return out
