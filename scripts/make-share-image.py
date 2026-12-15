# Makes public/og-share.png (dressing-room version is the one used). Needs Pillow and TTF copies of the fonts.
from PIL import Image, ImageDraw, ImageFont
import random, math, sys
S="/tmp/claude-0/s/709803810686/scratchpad/"
W,H=1200,630
def base_text(im,d):
    g=Image.open("/home/claude/backpost/brand/Gaffer-Notebook-original.png").convert("RGBA")
    g=g.crop(g.getbbox());gs=560;g=g.resize((int(g.width*gs/g.height),gs),Image.LANCZOS)
    sh=Image.new("RGBA",g.size,(0,0,0,0));sh.paste((0,0,0,120),(0,0),g)
    im.paste(sh,(36,H-gs+8),sh);im.paste(g,(24,H-gs),g)
    F1=ImageFont.truetype(S+"silkscreen-latin-700-normal.ttf",104);F2=ImageFont.truetype(S+"pixelify-sans-latin-600-normal.ttf",50);F3=ImageFont.truetype(S+"pixelify-sans-latin-600-normal.ttf",32)
    x0=600
    def txt(xy,s,f,fill,sh=6):
        d.text((xy[0]+sh,xy[1]+sh),s,font=f,fill=(0,0,0));d.text(xy,s,font=f,fill=fill)
    # dark panel behind text for legibility
    pan=Image.new("RGBA",(W,H),(0,0,0,0));pd=ImageDraw.Draw(pan);pd.rectangle([576,50,1170,612],fill=(6,10,24,185));im.paste(pan,(0,0),pan)
    txt((x0,70),"BACK",F1,(255,210,63));txt((x0,180),"POST",F1,(255,210,63))
    cols=[(195,210,224),(76,207,122),(74,168,255),(255,122,58),(255,210,63),(224,123,255)]
    for i,c in enumerate(cols): d.rectangle([x0+i*90,300,x0+i*90+84,310],fill=c)
    txt((x0,340),"Can you beat",F2,(255,255,255),4);txt((x0,398),"my score?",F2,(255,255,255),4)
    for i,c in enumerate(cols+[(58,66,88)]):
        x=x0+i*76;d.rectangle([x+4,484,x+68,548],fill=(0,0,0));d.rectangle([x,480,x+64,544],fill=c);d.rectangle([x,480,x+64,488],fill=tuple(min(255,v+50) for v in c))
    txt((x0,566),"Daily sports trivia  ·  backpost.io",F3,(195,210,224),3)
    d.rectangle([6,6,W-7,H-7],outline=(255,210,63),width=8)

def stadium():
    im=Image.new("RGB",(W,H));d=ImageDraw.Draw(im);random.seed(3)
    for i in range(0,180,6):
        t=i/180;d.rectangle([0,i,W,i+6],fill=(int(6+10*t),int(10+14*t),int(28+30*t)))
    # stands with crowd
    for y in range(150,330,8):
        d.rectangle([0,y,W,y+8],fill=(20,24,48) if (y//8)%2 else (26,30,58))
        for x in range(0,W,8):
            r=random.random()
            if r<.12: continue
            col=random.choice([(214,60,60),(240,240,240),(60,120,220),(255,210,63),(40,160,90),(120,120,140)])
            d.rectangle([x+1,y+1,x+4,y+3],fill=(240,200,160) if r<.55 else (150,100,70));d.rectangle([x,y+4,x+5,y+7],fill=col)
    d.rectangle([0,326,W,338],fill=(12,14,28))
    # ad boards
    for x in range(0,W,150): d.rectangle([x,338,x+146,358],fill=random.choice([(255,210,63),(74,168,255),(76,207,122),(255,93,93)]))
    # pitch stripes with perspective-ish bands
    for i,y in enumerate(range(358,H,18)):
        d.rectangle([0,y,W,y+18],fill=(46,140,60) if i%2 else (56,158,70))
    d.line([(0,470),(W,470)],fill=(230,240,230),width=4)
    # floodlights
    for fx in (120,1080):
        d.rectangle([fx-4,40,fx+4,150],fill=(70,70,90))
        d.rectangle([fx-40,20,fx+40,46],fill=(40,40,60))
        for k in range(5): d.rectangle([fx-34+k*15,24,fx-24+k*15,42],fill=(255,250,210))
        glow=Image.new("RGBA",(W,H),(0,0,0,0));gd=ImageDraw.Draw(glow)
        for r,a in ((140,28),(90,40),(55,60)): gd.ellipse([fx-r,33-r,fx+r,33+r],fill=(255,250,200,a))
        im.paste(glow,(0,0),glow)
    return im,ImageDraw.Draw(im)

def dressing():
    im=Image.new("RGB",(W,H));d=ImageDraw.Draw(im)
    # tiled wall
    for y in range(0,430,30):
        for x in range(0,W,30):
            d.rectangle([x,y,x+29,y+29],fill=(196,214,222) if (x//30+y//30)%2 else (184,204,214));d.rectangle([x,y,x+29,y+1],fill=(150,170,182))
    # shirts on pegs
    random.seed(5);cols=[(26,120,70),(26,120,70),(255,255,255)]
    for i,x in enumerate(range(40,W,150)):
        d.rectangle([x+50,120,x+60,130],fill=(120,90,60))
        c=(30,130,72);d.polygon([(x+20,140),(x+90,140),(x+110,170),(x+92,180),(x+88,250),(x+22,250),(x+18,180),(x,170)],fill=c);d.rectangle([x+40,140,x+70,146],fill=(255,255,255))
        d.text((x+45,180),str(i+2),fill=(255,255,255))
    # bench
    d.rectangle([0,430,W,452],fill=(140,96,56));d.rectangle([0,452,W,466],fill=(96,64,36))
    d.rectangle([0,466,W,H],fill=(52,58,72))
    for x in range(0,W,40): d.rectangle([x,466,x+38,H],fill=(56,62,78) if (x//40)%2 else (48,54,68))
    # tactics board
    d.rectangle([300,40,560,200],fill=(30,110,60));d.rectangle([300,40,560,200],outline=(240,240,240),width=4);d.line([(430,40),(430,200)],fill=(240,240,240),width=2);d.ellipse([405,95,455,145],outline=(240,240,240),width=2)
    return im,ImageDraw.Draw(im)

for name,fn in (("stadium",stadium),("dressing",dressing)):
    im,d=fn();base_text(im,d);im.save(S+f"og-{name}.png",optimize=True)
print("ok")
