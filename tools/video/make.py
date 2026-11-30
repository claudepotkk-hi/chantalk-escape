import json, subprocess, os, glob
from PIL import Image, ImageDraw, ImageFont
V="/home/claude/video"; B=f"{V}/build"
A=glob.glob(f"{V}/raw/A/*.webm")[0]; Bv=glob.glob(f"{V}/raw/B/*.webm")[0]
FB="/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"; FR="/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"; FK="/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc"
f=lambda p,s: ImageFont.truetype(p,s,index=1)
W,H=1920,1080; VX,VY,VW,VH=1240,40,488,1000
BG=(14,42,51); MINT=(18,181,160); SOFT=(201,214,212); PALE=(127,209,197); WHITE=(244,246,245); RED=(255,107,120)
STEPS=["시작","약관","방 1","방 2","방 3","방 4","결과"]
def wrap(d,text,font,maxw):
    lines=[];cur=""
    for ch in text:
        if d.textlength(cur+ch,font=font)>maxw and cur:
            cut=cur.rfind(" ")
            if cut>0: lines.append(cur[:cut]); cur=cur[cut+1:]+ch
            else: lines.append(cur); cur=ch
        else: cur+=ch
    if cur: lines.append(cur)
    return lines
def panel(name, kicker, title, desc, step=None):
    im=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(im)
    x=140; y=170
    d.text((x,y),kicker,font=f(FB,30),fill=PALE); y+=70
    for ln in wrap(d,title,f(FK,68),940): d.text((x,y),ln,font=f(FK,68),fill=WHITE); y+=92
    y+=26
    for item in desc:
        lines=wrap(d,item,f(FR,36),900)
        d.ellipse((x,y+20,x+12,y+32),fill=MINT)
        for ln in lines: d.text((x+36,y),ln,font=f(FR,36),fill=SOFT); y+=54
        y+=22
    if step is not None:
        sx=x; sy=920
        for i,s in enumerate(STEPS):
            on=(i==step); fnt=f(FB,28)
            w=d.textlength(s,font=fnt)+44
            d.rounded_rectangle((sx,sy,sx+w,sy+56),radius=28,fill=MINT if on else None,outline=MINT if on else (60,96,104),width=2)
            d.text((sx+22,sy+9),s,font=fnt,fill=BG if on else (150,180,184)); sx+=w+14
    im.save(f"{B}/{name}.png")
def card(name, lines):
    im=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(im)
    y=sum(l[2]+l[3] for l in lines); y=(H-y)//2
    for text,font,size,gap,col in [(l[0],l[1],l[2],l[3],l[4]) for l in lines]:
        fn=f(font,size); w=d.textlength(text,font=fn); d.text(((W-w)//2,y),text,font=fn,fill=col); y+=size+gap
    im.save(f"{B}/{name}.png")
# phone frame overlay
fr=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(fr)
d.rounded_rectangle((VX-14,VY-14,VX+VW+14,VY+VH+14),radius=62,fill=(5,15,19,255))
hole=Image.new("L",(W,H),0); ImageDraw.Draw(hole).rounded_rectangle((VX,VY,VX+VW,VY+VH),radius=48,fill=255)
a=fr.split()[3]; a=Image.composite(Image.new("L",(W,H),0),a,hole); fr.putalpha(a); fr.save(f"{B}/frame.png")

MA=json.load(open(f"{V}/raw/A.json")); MB=json.load(open(f"{V}/raw/B.json"))
P1="플레이 1 · 약관 전체 동의, 실수와 힌트 사용"
segs=[
 ("c0","card",6,None),
 ("s1",A,MA["start"]+0.15,MA["lock_end"]+0.15,1,P1,"시작 화면",["잠금화면에 찬톡 알림 4개가 하나씩 도착","이 중 믿어도 되는 메시지는 하나도 없음"],0),
 ("s2",A,MA["terms"]-0.1,MA["list"]+0.2,1,P1,"약관 동의 (숨은 함정)",["문제가 아닌 평범한 앱 절차처럼 보임","‘플러스 혜택’을 펼치면 제17조에 10만 원 자동 기부 조항","이번에는 ‘네, 모두 동의합니다’ 선택"],1),
 ("s3",A,MA["list"]+0.2,MA["r1_end"]+0.15,1,P1,"방 1 · 기프티콘 당첨 문자",["힌트는 정답 대신 어디를 볼지만 알려 줌 (쓰면 최고 등급 A)","수상한 부분 3곳을 탭하면 이유가 바로 뜸","링크를 누르는 오답 → 방패 1개 깨짐과 해설"],2),
 ("s4",A,MA["r2"]+1.0,MA["r2_end"]+0.1,1,P1,"방 2 · “니 이거 봄?”",["친구 링크 → 성격 테스트로 몰입시킨 뒤 로그인 요구","l 대신 대문자 I를 쓴 가짜 주소와 결제 비밀번호 요구를 찾아냄","연속 오답으로 방패 0개 → ‘보안 위기’ 경고 후 계속 진행"],3),
 ("s5",A,MA["r3"],MA["r3_end"]+0.1,1,P1,"방 3 · 친구 목소리",["음성 메시지를 들어야 선택지가 열림","목소리는 친구지만 예금주는 다른 사람","정답: 메신저 밖에서 직접 전화로 확인"],4),
 ("s6",A,MA["r4"]+0.2,MA["r4_end"]+0.1,1,P1,"방 4 · 인증번호 요구",["가짜 보안팀 + 진짜 알림톡 ‘타인에게 절대 알려주지 마세요’","힌트로 알림톡 문장을 다시 보게 함","인증번호는 받아서 내가 입력하는 것"],5),
 ("s7",A,MA["result"]-0.1,MA["end"]+0.3,1,P1,"반전 엔딩",["탈출 축하 화면 뒤에 기부 알림 도착","계산된 원래 등급(방패 0개라 C)이 F로 떨어짐","숨어 있던 조항과 방별 결과, 보안 수칙 공개"],6),
 ("c1","card",4,None),
 ("s8",Bv,MB["terms"]-0.1,MB["list"]+0.3,1,"플레이 2 · 약관 필수만 동의, 실수 없이","약관은 필수만 동의",["필수 2개만 체크해도 시작할 수 있음"],1),
 ("s9",Bv,MB["r1"]-0.1,MB["r4_end"],6,"플레이 2 · 약관 필수만 동의, 실수 없이","실수 없이 4개 방 통과",["빨리 감기 ×6"],None),
 ("s10",Bv,MB["result"]-0.1,MB["end"]+0.3,1,"플레이 2 · 약관 필수만 동의, 실수 없이","진엔딩 · 보안 등급 S",["같은 정답이라도 약관 하나로 결과가 달라짐"],6),
 ("c2","card",7,None),
]
card("c0",[("단톡방 방탈출 시연",FK,96,40,WHITE),("중학교 2학년 정보 · Ⅴ. 디지털 문화",FR,40,80,SOFT),("플레이 1   약관 전체 동의, 실수와 힌트 사용",FB,40,24,PALE),("플레이 2   약관 필수만 동의, 실수 없이",FB,40,0,PALE)])
card("c1",[("플레이 2",FK,96,36,WHITE),("같은 게임을 약관은 필수 항목만 동의하고, 실수 없이",FR,40,0,SOFT)])
card("c2",[("같은 정답, 다른 결과",FK,88,60,WHITE),("플레이 1  전체 동의 → F        플레이 2  필수만 동의 → S",FB,44,60,PALE),("약관 ‘전체 동의’ 전에 선택 항목을 꼭 펼쳐 보세요",FR,40,70,SOFT),("claudepotkk-hi.github.io/chantalk-escape",FB,40,0,(18,181,160))])
ENC=["-c:v","libx264","-crf","18","-preset","veryfast","-pix_fmt","yuv420p","-r","30"]
timeline=[]; t=0
for s in segs:
    name=s[0]; out=f"{B}/{name}.mp4"; tmp=f"{B}/{name}.tmp.mp4"
    if s[1]=="card":
        dur=s[2]
        cmd=["ffmpeg","-v","error","-y","-framerate","30","-i",f"{B}/{name}.png","-vf",f"format=yuv420p,loop=-1:1,trim=duration={dur},fade=t=in:st=0:d=0.4,fade=t=out:st={dur-0.4}:d=0.4"]+ENC+[tmp]
    else:
        _,src,a,b,spd,kick,title,desc,step=s
        panel(name,kick,title,desc,step)
        dur=(b-a)/spd
        vf=f"[1:v]fps=30,setpts=(PTS-STARTPTS)/{spd},scale={VW}:{VH}[v];[0:v][v]overlay={VX}:{VY}:shortest=1[t];[t][2:v]overlay=0:0,format=yuv420p,trim=duration={dur:.3f},fade=t=in:st=0:d=0.3,fade=t=out:st={dur-0.3:.3f}:d=0.3[o]"
        cmd=["ffmpeg","-v","error","-y","-loop","1","-framerate","30","-i",f"{B}/{name}.png","-ss",str(a),"-t",str(b-a),"-i",src,"-loop","1","-i",f"{B}/frame.png","-filter_complex",vf,"-map","[o]"]+ENC+[tmp]
    subprocess.run(cmd,check=True); os.replace(tmp,out)
    timeline.append((name,round(t,2),round(dur,2))); t+=dur
open(f"{B}/list.txt","w").write("".join(f"file '{B}/{s[0]}.mp4'\n" for s in segs))
json.dump(timeline,open(f"{B}/timeline.json","w")); print(timeline, "total", round(t,1))
