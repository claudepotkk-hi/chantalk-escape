# 프로필 이미지를 코드로 직접 그림 (오리지널 캐릭터, 외부 이미지 없음)
from PIL import Image, ImageDraw
import sys, os
OUT=sys.argv[1]; S=512
def canvas(bg):
    im=Image.new("RGB",(S,S),bg); return im, ImageDraw.Draw(im)
def save(im,name): im.resize((256,256),Image.LANCZOS).save(os.path.join(OUT,name),optimize=True)
SKIN="#ffd9b8"; INK="#2b2d42"
def face(d, hair, style):
    # 몸통(후드/티)
    d.ellipse((96,380,416,700), fill=style["shirt"])
    d.rectangle((226,350,286,410), fill=SKIN)
    # 얼굴
    d.ellipse((136,120,376,380), fill=SKIN)
    # 귀
    d.ellipse((118,230,158,290), fill=SKIN); d.ellipse((354,230,394,290), fill=SKIN)
    # 머리카락
    if style["hair"]=="spiky":
        d.pieslice((126,96,386,330),180,360,fill=hair)
        for x in range(140,380,40):
            d.polygon([(x,140),(x+20,80),(x+40,140)],fill=hair)
        d.polygon([(150,200),(200,150),(240,205)],fill=hair)
    else: # 2:8 가르마 단정한 머리
        d.pieslice((126,100,386,340),180,360,fill=hair)
        d.polygon([(136,215),(150,150),(300,135),(250,190)],fill=hair)
        d.polygon([(300,135),(376,170),(376,225),(340,180)],fill=hair)
    # 눈
    if style["eyes"]=="wink":
        d.ellipse((190,245,222,280),fill=INK); d.ellipse((200,252,210,262),fill="white")
        d.arc((288,250,326,280),200,340,fill=INK,width=8)
    else:
        for x in (192,290):
            d.ellipse((x,245,x+32,280),fill=INK); d.ellipse((x+10,252,x+20,262),fill="white")
    if style.get("glasses"):
        for x in (176,276):
            d.rounded_rectangle((x,232,x+62,292),radius=18,outline=INK,width=7)
        d.line((238,258,276,258),fill=INK,width=6)
    # 볼터치
    d.ellipse((170,290,206,312),fill="#ffb3b3"); d.ellipse((306,290,342,312),fill="#ffb3b3")
    # 입
    if style["mouth"]=="grin":
        d.chord((222,300,292,350),0,180,fill="#c0392b"); d.chord((232,300,282,318),0,180,fill="white")
    else:
        d.arc((228,298,286,340),20,160,fill=INK,width=7)

im,d=canvas("#4cc9f0"); face(d,"#3d2b1f",{"shirt":"#f9c74f","hair":"spiky","eyes":"wink","mouth":"grin"}); save(im,"minjun.png")
im,d=canvas("#f4a261"); face(d,"#1f1f2e",{"shirt":"#577590","hair":"neat","eyes":"open","mouth":"smile","glasses":True}); save(im,"chanyoung.png")
# 보안팀: 방패 + 자물쇠
im,d=canvas("#1b2a41")
d.polygon([(256,70),(420,130),(410,300),(256,450),(102,300),(92,130)],fill="#2ec4b6")
d.polygon([(256,110),(385,158),(377,295),(256,410),(135,295),(127,158)],fill="#1fa396")
d.arc((196,160,316,290),180,360,fill="white",width=26)
d.rounded_rectangle((176,225,336,345),radius=22,fill="white")
d.ellipse((240,258,272,290),fill="#1b2a41"); d.rectangle((250,280,262,315),fill="#1b2a41")
save(im,"security.png")
# 찬톡 알림톡: 말풍선 + 종
im,d=canvas("#2ec4b6")
d.rounded_rectangle((90,110,422,350),radius=90,fill="white")
d.polygon([(170,330),(150,420),(250,345)],fill="white")
d.pieslice((196,150,316,290),180,360,fill="#2ec4b6"); d.rectangle((196,218,316,280),fill="#2ec4b6")
d.rectangle((180,275,332,295),fill="#2ec4b6"); d.ellipse((240,295,272,325),fill="#2ec4b6")
save(im,"notice.png")
print("ok")
