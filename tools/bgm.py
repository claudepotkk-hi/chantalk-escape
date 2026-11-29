# 방탈출 BGM을 코드로 직접 작곡·합성 (외부 음원 없음 → 저작권 문제 없음)
import numpy as np, sys
from scipy.io import wavfile
SR=44100; BPM=112; beat=60/BPM; bars=16; L=int(SR*beat*4*bars)
out=np.zeros(L)
def note(f): return 440*2**((f-69)/12)
def env(n,a=0.005,r=0.2):
    t=np.arange(n)/SR; e=np.minimum(1,t/a)*np.exp(-t/r); return e
def add(sig,start):
    s=int(start*SR); e=min(L,s+len(sig)); out[s:e]+=sig[:e-s]
# 코드 진행: Am - F - Dm - E (긴장감 있는 단조)
prog=[(57,[57,60,64]),(53,[53,57,60]),(50,[50,53,57]),(52,[52,56,59])]
for bar in range(bars):
    root,ch=prog[(bar//2)%4]; t0=bar*4*beat
    # 패드
    n=int(SR*beat*4); t=np.arange(n)/SR
    pad=sum(np.sin(2*np.pi*note(m+12)*t)+0.3*np.sin(2*np.pi*note(m+12)*2.003*t) for m in ch)
    pad*=0.035*np.minimum(1,t/0.4)*np.minimum(1,(beat*4-t)/0.3)
    add(pad,t0)
    # 베이스 8분음 펄스
    for i in range(8):
        n=int(SR*beat/2); t=np.arange(n)/SR
        f=note(root-12)
        b=np.sign(np.sin(2*np.pi*f*t))*0.5+np.sin(2*np.pi*f*t)
        add(0.09*b*env(n,0.003,0.12),t0+i*beat/2)
    # 아르페지오 (8마디 이후 등장해 긴장 상승)
    if bar>=4:
        pat=[0,1,2,1,0,2,1,2]
        for i in range(8):
            m=ch[pat[i]]+24; n=int(SR*0.25); t=np.arange(n)/SR
            s=np.sin(2*np.pi*note(m)*t)+0.25*np.sin(2*np.pi*note(m)*3*t)
            add(0.05*s*env(n,0.002,0.09),t0+i*beat/2)
    # 킥 / 하이햇
    for i in range(4):
        n=int(SR*0.18); t=np.arange(n)/SR
        k=np.sin(2*np.pi*(55+90*np.exp(-t*30))*t)*np.exp(-t*18)
        if bar>=2: add(0.35*k,t0+i*beat)
    for i in range(8):
        n=int(SR*0.04); hh=np.random.randn(n)*np.exp(-np.arange(n)/SR*90)
        hh=np.diff(np.concatenate([[0],hh]))
        add((0.05 if i%2 else 0.025)*hh,t0+i*beat/2)
out/=np.max(np.abs(out))*1.15
# 반복 연결이 자연스럽게 끝부분 살짝 페이드
fade=int(SR*0.05); out[-fade:]*=np.linspace(1,0,fade); out[:fade]*=np.linspace(0,1,fade)
wavfile.write(sys.argv[1],SR,(out*32767).astype(np.int16))
print(len(out)/SR,"sec")
