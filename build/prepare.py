"""Step 1: turn the primer's images and Anki decks into JSON.

Usage: python -I build/prepare.py <path to system-design-primer clone> <output dir>
"""
import base64, glob, io, json, os, sqlite3, sys, tempfile, zipfile
from PIL import Image

repo, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)

def encode(path, max_w=1000):
    im = Image.open(path)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        flat = Image.new("RGB", im.size, "white")
        flat.paste(im, mask=im.split()[3])
        im = flat
    im = im.convert("RGB")
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    best = None
    for opts in (dict(quality=72, method=6), dict(lossless=True, method=6)):
        b = io.BytesIO()
        im.save(b, "WEBP", **opts)
        if best is None or len(b.getvalue()) < len(best):
            best = b.getvalue()
    return {"w": im.width, "h": im.height, "src": "data:image/webp;base64," + base64.b64encode(best).decode()}

images = {}
for p in glob.glob(repo + "/images/*") + glob.glob(repo + "/solutions/system_design/*/*.png"):
    if p.lower().endswith((".png", ".jpg", ".jpeg")):
        images[os.path.splitext(os.path.basename(p))[0]] = encode(p)
json.dump(images, open(os.path.join(out, "images.json"), "w"))
print(len(images), "images", sum(len(v["src"]) for v in images.values()) // 1024, "KB")

decks = {}
for f in glob.glob(repo + "/resources/flash_cards/*.apkg"):
    name = os.path.basename(f)[:-5].strip()
    with tempfile.TemporaryDirectory() as tmp:
        db = os.path.join(tmp, "c.db")
        open(db, "wb").write(zipfile.ZipFile(f).read("collection.anki2"))
        con = sqlite3.connect(db)
        decks[name] = [[i, *x.split("\x1f")] for i, x in con.execute("select id, flds from notes order by id")]
        con.close()
json.dump(decks, open(os.path.join(out, "anki.json"), "w", encoding="utf8"), ensure_ascii=False)
print({k: len(v) for k, v in decks.items()})
