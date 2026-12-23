import sys, glob, os
from PIL import Image, ImageChops, ImageStat
S = sys.argv[1]
for level in sorted(glob.glob("test/fixtures/*.level")):
    code = os.path.basename(level)[:-6]
    a = Image.open(f"test/fixtures/{code}.png").convert("RGB"); b = Image.open(f"test/out/{code}.png").convert("RGB")
    size = b.size
    if size != a.size: b = b.resize(a.size, Image.BILINEAR)
    d = ImageChops.difference(a, b)
    mean = sum(ImageStat.Stat(d).mean) / 3
    over = sum(d.convert("L").point(lambda v: 255 if v > 40 else 0).histogram()[255:]) / (a.width * a.height)
    print(code, "theirs", a.size, "ours", size, "mean %.2f over40 %.3f" % (mean, over))
    w = 1100; h = round(a.height * w / a.width)
    out = Image.new("RGB", (w * 2 + 16, h), (255, 0, 255))
    out.paste(a.resize((w, h)), (0, 0)); out.paste(b.resize((w, h)), (w + 16, 0)); out.save(f"{S}/{code}.jpg", quality=90)
