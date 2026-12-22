# Resize a downloaded Commons photo to at most 960 px wide and write WebP
# (quality 70, stepping down until the file fits the /f/ page image budget
# of 150 KiB with room to spare; no metadata). Used by
# scripts/find-festival-gallery.mjs --build.
import io, sys
from PIL import Image, ImageOps
src, dst = sys.argv[1], sys.argv[2]
im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
if im.width > 960:
    im = im.resize((960, round(im.height * 960 / im.width)), Image.LANCZOS)
for q in (70, 64, 58, 52, 46, 40):
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=q, method=6)
    if buf.tell() <= 140 * 1024:
        break
open(dst, "wb").write(buf.getvalue())
