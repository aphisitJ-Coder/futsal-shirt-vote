# สร้างรูปสำหรับเว็บ + ไฟล์ข้อมูล data/designs.js จากรูปแคตตาล็อกในโฟลเดอร์ Shirt_
# ใช้: python tools/build_images.py "D:/2-69/Futsal/Shirt_"
# ต้องติดตั้ง Pillow ก่อน: python -m pip install pillow
import sys, os, glob, json
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '../Shirt_'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PALETTE = {
    'red': ('แดง', '#d32f2f'), 'maroon': ('เลือดหมู', '#7b1f2e'), 'pink': ('ชมพู', '#f48fb1'),
    'magenta': ('บานเย็น', '#d81b7f'), 'salmon': ('ชมพูส้ม', '#f4977a'), 'orange': ('ส้ม', '#f57c00'),
    'brick': ('ส้มอิฐ', '#c0582f'), 'yellow': ('เหลือง', '#fbd935'), 'gold': ('ทอง', '#c9a227'),
    'cream': ('ครีม', '#efe3c0'), 'khaki': ('กากี', '#b8a07a'), 'brown': ('น้ำตาล', '#6d4325'),
    'lime': ('เขียวมะนาว', '#a5d531'), 'ltgreen': ('เขียวอ่อน', '#cfe3a8'), 'green': ('เขียว', '#2e9d47'),
    'dkgreen': ('เขียวเข้ม', '#1d5e3b'), 'olive': ('เขียวขี้ม้า', '#6f6d2c'), 'mint': ('เขียวมิ้นต์', '#3cc9a8'),
    'teal': ('เขียวหัวเป็ด', '#0f7b80'), 'sky': ('ฟ้า', '#3fa9f5'), 'blue': ('น้ำเงิน', '#1f4fc0'),
    'navy': ('กรมท่า', '#1b2452'), 'purple': ('ม่วง', '#7b3fa1'), 'lilac': ('ม่วงอ่อน', '#b9a2dc'),
    'white': ('ขาว', '#f7f7f7'), 'gray': ('เทา', '#9e9e9e'), 'black': ('ดำ', '#1c1c1c'),
}

# ตำแหน่งเสื้อ 10 ตัวในแคตตาล็อกแต่ละรูปแบบ (สัดส่วนของความกว้าง/สูงรูป)
# A = กรอบฟ้า SD5xx, B = แบบ "CODE : SDN-xxxx", C = แบบ "JERSEY SPORT DESIGN" SD49x
LAYOUTS = {
    'A': {'cx': [0.420, 0.5365, 0.655, 0.773, 0.890], 'w': 0.118, 'rows': [(0.160, 0.495), (0.505, 0.840)]},
    'B': {'cx': [0.468, 0.571, 0.675, 0.779, 0.882], 'w': 0.106, 'rows': [(0.150, 0.468), (0.468, 0.782)]},
    'C': {'cx': [0.450, 0.565, 0.682, 0.7955, 0.9095], 'w': 0.116, 'rows': [(0.160, 0.485), (0.490, 0.815)]},
}

# (รหัส, ทรง, layout, สี 10 ตัว เรียงซ้าย→ขวา แถวบนแล้วแถวล่าง)  ทรง: sport / polo
# ชื่อสีเป็นแค่คำอธิบายคร่าว ๆ ตัวจริงดูจากรูป — "สีตัว/สีรอง"
D = [
 ('SD557', 'sport', 'A', 'purple/mint white/black red/green pink/blue yellow/pink purple/orange yellow/red magenta/sky yellow/green sky/purple'),
 ('SDN-0257', 'sport', 'B', 'orange/yellow navy/red brown/orange purple/gold teal/magenta black/cream maroon/yellow black/sky red/orange yellow/black'),
 ('SDN-0256', 'sport', 'B', 'mint/white black/magenta blue/sky sky/white purple/green magenta/yellow white/gray red/yellow yellow/orange green/orange'),
 ('SDN-0255', 'sport', 'B', 'orange/white blue/white sky/white purple/white mint/white black/white pink/cream teal/white red/white green/white'),
 ('SDN-0246', 'polo', 'B', 'gray/maroon navy/gray purple/gray mint/gray dkgreen/gray cream/black magenta/gray white/gray maroon/gray olive/gold'),
 ('SDN-0245', 'polo', 'B', 'green/orange gold/navy khaki/brown gray/sky lilac/purple gray/black cream/pink black/gray gray/red blue/yellow'),
 ('SDN-0244', 'polo', 'B', 'dkgreen black navy brown purple maroon white/gray red olive green'),
 ('SDN-0243', 'polo', 'B', 'orange/black magenta/black blue/black purple/black teal/black white/black brick/black red/black yellow/black lime/black'),
 ('SDN-0242', 'polo', 'B', 'orange brown sky magenta mint blue pink red yellow green'),
 ('SDN-0241', 'polo', 'B', 'yellow/green white/purple gold sky purple black/yellow white/pink gray/black yellow/red yellow/lime'),
 ('SDN-0240', 'polo', 'B', 'orange/black khaki/black magenta/black blue/black sky/black white/black brick/black red/black yellow/black gray/black'),
 ('SDN-0239', 'sport', 'B', 'orange/white black/white blue/white brown/white purple/white magenta/white salmon/white red/white yellow/white green/white'),
 ('SDN-0238', 'sport', 'B', 'mint khaki/black white/navy sky/blue lilac/purple pink/magenta cream/khaki salmon/red gold/yellow ltgreen/dkgreen'),
 ('SDN-0237', 'sport', 'B', 'orange/green red/black yellow/blue sky/blue lime/purple magenta/purple white/mint salmon/teal maroon/black yellow/sky'),
 ('SDN-0236', 'sport', 'B', 'white/orange white/navy white/brown white/mint white/purple white/black white/pink white/red white/yellow white/green'),
 ('SDN-0235', 'sport', 'B', 'purple/black black/red navy/yellow brown/white teal/yellow white/mint maroon/white yellow/cream khaki/purple dkgreen/yellow'),
 ('SDN-0234', 'sport', 'B', 'orange/cream black/cream blue/white brown/cream purple/ltgreen magenta/sky brick/white red/white yellow/pink green/dkgreen'),
 ('SDN-0233', 'sport', 'B', 'green/yellow blue/yellow brown/white sky/yellow purple/yellow black/gray magenta/pink red/orange gray/khaki green/white'),
 ('SDN-0232', 'sport', 'B', 'white/orange white/navy white/brown white/sky white/purple white/black white/magenta white/maroon white/yellow white/green'),
 ('SDN-0231', 'sport', 'B', 'orange/cream brown/cream sky/cream purple/cream dkgreen/cream blue/cream black/white pink/white red/white green/cream'),
 ('SDN-0230', 'sport', 'B', 'orange/green blue/red sky/yellow purple/yellow mint/pink pink/yellow white/gray red/white yellow/purple green/yellow'),
 ('SDN-0229', 'sport', 'B', 'mint/yellow black/white blue/orange sky/yellow purple/yellow red/yellow teal/yellow salmon/teal red/white green/orange'),
 ('SDN-0228', 'sport', 'B', 'purple/yellow black/yellow blue/yellow brown/yellow sky/yellow magenta/yellow white/gray maroon/yellow yellow/gold green/yellow'),
 ('SD535', 'sport', 'A', 'white/yellow white/black white/sky white/navy white/orange white/magenta white/purple white/red white/green white/teal'),
 ('SD534', 'sport', 'A', 'green white/gray yellow red orange sky/magenta purple/orange ltgreen/green blue/sky pink/purple'),
 ('SD533', 'sport', 'A', 'cream/brown teal/pink green/lilac salmon/purple gray/navy magenta/yellow orange/red white/black yellow/sky purple/lime'),
 ('SD532', 'sport', 'A', 'magenta/sky maroon blue/green orange dkgreen/ltgreen lime/pink yellow/black black/gray sky/yellow pink/cream'),
 ('SD531', 'sport', 'A', 'purple/white black/white red/white orange/white khaki/white yellow/white green/white sky/white navy/magenta magenta/white'),
 ('SD530', 'sport', 'A', 'white/black purple/white magenta/white sky/white yellow/white khaki/sky orange/black red/blue yellow/sky purple/mint'),
 ('SD529', 'sport', 'A', 'white/teal white/gray white/orange white/yellow white/green white/magenta white/sky white/blue white/pink white/red'),
 ('SD493', 'sport', 'C', 'gray/black sky/black teal/black purple/black red/black blue/black magenta/black yellow/black orange/black green/black'),
 ('SD528', 'sport', 'A', 'sky/white mint/white blue/white pink/white purple/white green/white red/white orange/white yellow/white black/white'),
 ('SD527', 'sport', 'A', 'gray/black khaki/olive orange/mint red/sky purple/gray yellow/black sky/pink navy/red green/yellow pink/magenta'),
 ('SD526', 'sport', 'A', 'gray/black mint/purple green/orange sky/yellow red/black purple/magenta blue/green yellow/red orange/purple magenta/sky'),
 ('SD525', 'sport', 'A', 'red/black white/black mint/black magenta/black blue/black purple/black green/black salmon/black sky/black yellow/black'),
 ('SD523', 'sport', 'A', 'orange/brown red/yellow black/white red/magenta mint/sky yellow/blue blue/red yellow/sky purple/orange sky/magenta'),
 ('SD521', 'sport', 'A', 'sky/white red/white mint/white yellow/white black/white blue/white purple/white green/white magenta/white orange/white'),
 ('SD520', 'sport', 'A', 'purple/yellow gray/black red/white magenta/green lime/yellow navy/red sky/white yellow/red mint/magenta orange/brown'),
 ('SD503', 'sport', 'A', 'green/red gray/black green/black sky/black pink/black yellow/black purple/yellow red/yellow magenta/sky navy/blue'),
 ('SD492', 'sport', 'C', 'green/white navy/white gray/black red/yellow brown/white pink/sky orange/teal sky/yellow green/blue sky/purple'),
 ('SD501', 'sport', 'A', 'sky/white white/gray magenta/green yellow/red navy/yellow orange/white black/white green/white purple/white red/sky'),
 ('SDN-0202', 'sport', 'B', 'brown/black blue/black khaki/black teal/black purple/black pink/black gray/black maroon/black gold/black olive/black'),
 ('SD500', 'sport', 'A', 'green/yellow black/white orange/mint yellow/black sky/blue red/yellow magenta/sky navy/sky purple/orange white/gray'),
]


ROI_X = {'A': (0.345, 0.975), 'B': (0.405, 0.945), 'C': (0.37, 0.985)}
ROW_H = {'A': 0.335, 'B': 0.318, 'C': 0.325}


def fixed_grid(im, layout):
    W, H = im.size
    L = LAYOUTS[layout]
    boxes = []
    for y0, y1 in L['rows']:
        for cx in L['cx']:
            boxes.append((round((cx - L['w'] / 2) * W), round(y0 * H), round((cx + L['w'] / 2) * W), round(y1 * H)))
    return boxes


def detect_grid(im, layout):
    """หาตำแหน่งเสื้อ 10 ตัวในรูปเอง (ตำแหน่งในแต่ละรูปขยับไม่เท่ากัน) คืนค่ากล่อง 10 กล่อง"""
    import numpy as np
    W, H = im.size
    a = np.asarray(im.resize((W // 2, H // 2)), dtype=np.float32) / 255.0
    h, w = a.shape[:2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    mask = ((sat > 0.28) | (mx < 0.6)).astype(np.float32)
    xr0, xr1 = int(ROI_X[layout][0] * w), int(ROI_X[layout][1] * w)
    # แบ่งแถว: หาช่องว่างระหว่างแถวบน/ล่าง
    r = mask[:, xr0:xr1].mean(axis=1)
    r = np.convolve(r, np.ones(9) / 9, mode='same')
    g0, g1 = int(0.40 * h), int(0.56 * h)
    gap = g0 + int(np.argmin(r[g0:g1]))
    rh = int(ROW_H[layout] * h)
    rows = [(gap - rh, gap), (gap, gap + rh)]
    boxes = []
    for (y0, y1) in rows:
        core = mask[y0 + int(0.40 * rh):y0 + int(0.95 * rh), :]
        col = core.mean(axis=0)
        cs = np.concatenate([[0], np.cumsum(col)])

        def mean(x0, x1):
            x0, x1 = max(0, int(x0)), min(w, int(x1))
            return (cs[x1] - cs[x0]) / max(1, x1 - x0)
        best = None
        for s in range(int(0.095 * w), int(0.128 * w) + 1):
            for x0 in range(xr0 + s // 2 - 6, xr1 - 4 * s - s // 2 + 6):
                core_m = sum(mean(x0 + k * s - 0.25 * s, x0 + k * s + 0.25 * s) for k in range(5)) / 5
                gap_m = sum(mean(x0 + (k + .5) * s - 0.06 * s, x0 + (k + .5) * s + 0.06 * s) for k in range(4)) / 4
                sc = core_m - gap_m
                if best is None or sc > best[0]:
                    best = (sc, s, x0)
        _, s, x0 = best
        for k in range(5):
            cx = x0 + k * s
            boxes.append((max(0, (cx - s / 2) * 2), max(0, y0 * 2), min(W, (cx + s / 2) * 2), min(H, y1 * 2)))
    return [tuple(round(v) for v in b) for b in boxes]


def color_entry(token):
    keys = token.split('/')
    for k in keys:
        assert k in PALETTE, (token, k)
    return {'name': '-'.join(PALETTE[k][0] for k in keys), 'hex': [PALETTE[k][1] for k in keys]}


def main():
    files = sorted(glob.glob(os.path.join(SRC, '*.jpg')))
    assert len(files) == len(D), (len(files), len(D))
    for sub in ('catalog', 'thumb', 'color'):
        os.makedirs(os.path.join(ROOT, 'img', sub), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
    out = []
    for i, (f, (code, style, layout, colors)) in enumerate(zip(files, D), 1):
        im = Image.open(f).convert('RGB')
        W, H = im.size
        big = im.resize((1280, round(H * 1280 / W)), Image.LANCZOS)
        big.save(os.path.join(ROOT, 'img', 'catalog', f'{code}.jpg'), quality=80, optimize=True, progressive=True)
        th = im.resize((640, round(H * 640 / W)), Image.LANCZOS)
        th.save(os.path.join(ROOT, 'img', 'thumb', f'{code}.jpg'), quality=74, optimize=True, progressive=True)
        toks = colors.split()
        assert len(toks) == 10, (code, len(toks))
        # แบบ B (CODE : SDN-xxxx) ตำแหน่งเสื้อคงที่ทุกรูป ใช้ค่าตายตัว; แบบ A/C ตำแหน่งขยับ ต้องหาเองทีละรูป
        boxes = fixed_grid(im, layout) if layout == 'B' else detect_grid(im, layout)
        cols = []
        for n, tok in enumerate(toks, 1):
            box = boxes[n - 1]
            crop = im.crop(box)
            if crop.width > 220:
                crop = crop.resize((220, round(crop.height * 220 / crop.width)), Image.LANCZOS)
            crop.save(os.path.join(ROOT, 'img', 'color', f'{code}-{n}.jpg'), quality=85, optimize=True)
            e = color_entry(tok)
            e['n'] = n
            cols.append(e)
        out.append({'no': i, 'code': code, 'style': style, 'colors': cols})
        print(i, code, os.path.basename(f), 'row1 x0=%.3f s=%.3f | row2 x0=%.3f s=%.3f | y=%.3f-%.3f-%.3f' % (
            boxes[0][0] / W, (boxes[1][0] - boxes[0][0]) / W, boxes[5][0] / W, (boxes[6][0] - boxes[5][0]) / W,
            boxes[0][1] / H, boxes[5][1] / H, boxes[5][3] / H))
    js = ('// สร้างอัตโนมัติจาก tools/build_images.py — ถ้าจะแก้ชื่อสี ให้แก้ที่ไฟล์นั้นแล้วรันใหม่\n'
          'window.DESIGNS = ' + json.dumps(out, ensure_ascii=False) + ';\n')
    with open(os.path.join(ROOT, 'data', 'designs.js'), 'w', encoding='utf-8') as fh:
        fh.write(js)


if __name__ == '__main__':
    main()
