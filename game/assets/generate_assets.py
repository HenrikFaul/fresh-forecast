#!/usr/bin/env python3
"""
Fresh Forecast detailed sprite generator.
Original procedural artwork: 12 characters (8 customers + 4 staff),
4 isometric directions x 4 walk frames + idle/pick/pay, 12 product packs,
and store props. Supersampled 3x then downscaled for smooth edges.
Outputs transparent PNG atlases next to this script in sprites/.
"""
import math, os
from PIL import Image, ImageDraw, ImageFont

S = 3
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sprites")
os.makedirs(OUT, exist_ok=True)

def C(hexs):
    hexs = hexs.lstrip('#')
    return tuple(int(hexs[i:i+2], 16) for i in (0, 2, 4)) + (255,)
def shade(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (255,)
def font(size, bold=True):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
              "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]:
        if os.path.exists(p):
            return ImageFont.truetype(p, int(size * S))
    return ImageFont.load_default()

class Pen:
    def __init__(self, img): self.d = ImageDraw.Draw(img)
    def poly(self, pts, fill, outline=None, w=1):
        pts = [(x * S, y * S) for x, y in pts]
        self.d.polygon(pts, fill=fill)
        if outline: self.d.line(pts + [pts[0]], fill=outline, width=int(w * S), joint="curve")
    def ellipse(self, box, fill, outline=None, w=1):
        box = [v * S for v in box]
        self.d.ellipse(box, fill=fill, outline=outline, width=int(w * S) if outline else 1)
    def rrect(self, box, r, fill, outline=None, w=1):
        box = [v * S for v in box]
        self.d.rounded_rectangle(box, radius=r * S, fill=fill, outline=outline,
                                 width=int(w * S) if outline else 1)
    def line(self, pts, fill, w=2):
        self.d.line([(x * S, y * S) for x, y in pts], fill=fill, width=max(1, int(w * S)), joint="curve")
    def limb(self, a, b, w1, w2, fill):
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = max(1.0, math.hypot(dx, dy)); nx, ny = -dy / L, dx / L
        self.poly([(a[0] + nx * w1 / 2, a[1] + ny * w1 / 2),
                   (b[0] + nx * w2 / 2, b[1] + ny * w2 / 2),
                   (b[0] - nx * w2 / 2, b[1] - ny * w2 / 2),
                   (a[0] - nx * w1 / 2, a[1] - ny * w1 / 2)], fill)
        self.ellipse([a[0] - w1 / 2, a[1] - w1 / 2, a[0] + w1 / 2, a[1] + w1 / 2], fill)
        self.ellipse([b[0] - w2 / 2, b[1] - w2 / 2, b[0] + w2 / 2, b[1] + w2 / 2], fill)
    def text(self, xy, s, size, fill, anchor="mm"):
        self.d.text((xy[0] * S, xy[1] * S), s, font=font(size), fill=fill, anchor=anchor)

# name, skin, hair, hairStyle, top, top2, bottom, shoes, kind, accessory, height
CHARS = [
 ("family-mum",   "#f0b98f", "#4a2c17", "ponytail", "#0e7c86", "#0a5d66", "#2c4a73", "#f2f2f2", "coat", "bag", 1.0),
 ("family-dad",   "#d99a6c", "#241a12", "short-beard", "#1d3a5f", "#142a47", "#3a3f47", "#22262c", "jacket", "", 1.04),
 ("elderly",      "#f2c4a0", "#cfd4d9", "bun", "#7a4a7e", "#5f3863", "#4a3b52", "#3a2f3f", "cardigan-skirt", "cane-glasses", 0.94),
 ("young-man",    "#c98a5e", "#17130f", "cap", "#d94f30", "#b03a20", "#26313f", "#f5c518", "hoodie", "backpack", 1.02),
 ("business",     "#8a5a3b", "#120d0a", "bun", "#232a35", "#171d26", "#232a35", "#111111", "blazer-skirt", "bag-glasses", 1.0),
 ("sporty",       "#e8a87c", "#6b3410", "ponytail", "#12a150", "#0c7a3c", "#1c2733", "#ffffff", "sport", "", 1.0),
 ("child",        "#f4c69b", "#7a4a1e", "short", "#f5b301", "#d99a00", "#2e6fb7", "#e30613", "hoodie", "", 0.72),
 ("glasses-man",  "#eab086", "#3d2a1a", "short-beard", "#5b7a99", "#47617c", "#6b5a44", "#4a3421", "sweater", "glasses", 1.0),
 ("cashier",      "#a06a42", "#1c130c", "ponytail", "#0050aa", "#003b7a", "#1c2733", "#22262c", "staff-apron", "headset", 1.0),
 ("restocker",    "#d99a6c", "#2b1d12", "cap", "#0050aa", "#003b7a", "#2c3a4a", "#22262c", "staff-vest", "gloves", 1.03),
 ("manager",      "#f0b98f", "#55504a", "short", "#f2f4f7", "#d7dee8", "#232a35", "#1a1a1a", "shirt-tie", "tablet", 1.02),
 ("warehouse",    "#7a4a2e", "#120d0a", "helmet", "#f5c518", "#d9a800", "#2c3a4a", "#22262c", "hivis", "gloves", 1.04),
]

def draw_character(spec, direction, phase, pose="walk"):
    """direction 0=SE 1=SW 2=NE 3=NW ; phase 0..3 ; pose walk/idle/pick/pay"""
    name, skin, hair, hstyle, top, top2, bottom, shoes, kind, acc, hscale = spec
    skin, hair, top, top2, bottom, shoes = map(C, [skin, hair, top, top2, bottom, shoes])
    W, H = 120, 160
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    p = Pen(img)
    flip = -1 if direction in (1, 3) else 1
    back = direction in (2, 3)
    cx = W / 2
    ground = 152
    hh = 138 * hscale            # total height
    bob = [0, -2.2, 0, -2.2][phase] if pose == "walk" else 0
    hip_y = ground - hh * 0.47 + bob
    shoulder_y = ground - hh * 0.78 + bob
    head_r = hh * 0.105
    head_cy = ground - hh + head_r + bob
    lean = flip * (2.5 if pose == "walk" else 0)
    sx = cx + lean
    swing = [1, 0.25, -1, -0.25][phase] if pose == "walk" else 0
    skirt = "skirt" in kind

    # soft contact shadow baked lightly (game adds its own too)
    p.ellipse([cx - 26, ground - 5, cx + 26, ground + 5], (6, 38, 92, 46))

    # ---- far arm (behind torso) ----
    sh_f = (sx - flip * 13, shoulder_y + 4)
    if pose == "pick":
        hand_f = (sx - flip * 20, shoulder_y + 30)
    elif pose == "pay":
        hand_f = (sx - flip * 8, hip_y - 6)
    else:
        hand_f = (sx - flip * 17, hip_y - 2 + swing * 5)
    el_f = ((sh_f[0] + hand_f[0]) / 2 - flip * 3, (sh_f[1] + hand_f[1]) / 2 + 3)
    p.limb(sh_f, el_f, 11, 9, shade(top, 0.82))
    p.limb(el_f, hand_f, 9, 7.5, shade(top, 0.82) if kind not in ("sport",) else shade(skin, 0.92))
    p.ellipse([hand_f[0] - 4.5, hand_f[1] - 4.5, hand_f[0] + 4.5, hand_f[1] + 4.5], shade(skin, 0.94))

    # ---- legs ----
    leg_spread = 7.0
    for side, sgn in [(-1, -1), (1, 1)]:
        phase_swing = swing * sgn
        foot_x = cx + sgn * leg_spread + flip * phase_swing * 9
        foot_y = ground - (2.5 if (pose == "walk" and phase_swing > 0.5) else 0)
        knee = (cx + sgn * leg_spread * 0.85 + flip * phase_swing * 5, (hip_y + foot_y) / 2 + 2)
        hip = (cx + sgn * 6.5, hip_y)
        if skirt:
            p.limb(knee, (foot_x, foot_y - 4), 8.5, 6.5, skin)          # bare lower leg
            p.limb(hip, knee, 12, 9.5, shade(skin, 0.96))
        elif kind == "sport":
            p.limb(hip, knee, 13, 10.5, bottom)                          # leggings
            p.limb(knee, (foot_x, foot_y - 4), 10, 7, bottom)
            p.line([(knee[0] + 3, knee[1]), (foot_x + 3, foot_y - 6)], C("#12a150"), 2)
        else:
            p.limb(hip, knee, 12.5, 10, bottom if sgn > 0 else shade(bottom, 0.85))
            p.limb(knee, (foot_x, foot_y - 4), 10, 7.5, bottom if sgn > 0 else shade(bottom, 0.85))
            p.line([(hip[0] + sgn * 2, hip[1] + 6), (knee[0] + sgn * 2, knee[1])], shade(bottom, 1.25), 1.4)
        # shoe with sole + toe
        toe = flip * 5
        p.poly([(foot_x - 6, foot_y - 5), (foot_x + 6 + toe, foot_y - 5),
                (foot_x + 8 + toe, foot_y), (foot_x - 6, foot_y)], shoes)
        p.poly([(foot_x - 6, foot_y - 1.6), (foot_x + 8 + toe, foot_y - 1.6),
                (foot_x + 8 + toe, foot_y), (foot_x - 6, foot_y)], C("#ffffff") if shoes != C("#ffffff") else C("#d7dee8"))
    if "cane" in acc:
        p.line([(cx + flip * 22, hip_y - 12), (cx + flip * 27, ground)], C("#6b4a2a"), 3)
        p.line([(cx + flip * 17, hip_y - 14), (cx + flip * 23, hip_y - 12)], C("#6b4a2a"), 3)

    # ---- torso / clothing ----
    tw_top, tw_hip = 17, 15
    torso = [(sx - tw_top, shoulder_y), (sx + tw_top, shoulder_y),
             (sx + tw_hip, hip_y + 4), (sx - tw_hip, hip_y + 4)]
    p.poly(torso, top)
    p.poly([(sx, shoulder_y), (sx + tw_top, shoulder_y), (sx + tw_hip, hip_y + 4), (sx, hip_y + 4)],
           shade(top, 0.88))                                            # side shading
    p.poly([(sx - tw_top, shoulder_y), (sx + tw_top, shoulder_y),
            (sx + tw_top - 3, shoulder_y + 7), (sx - tw_top + 3, shoulder_y + 7)], shade(top, 1.14))
    if skirt:
        p.poly([(sx - 15, hip_y - 2), (sx + 15, hip_y - 2),
                (sx + 20, hip_y + hh * 0.20), (sx - 20, hip_y + hh * 0.20)],
               bottom if kind == "blazer-skirt" else shade(top, 0.9))
        p.poly([(sx, hip_y - 2), (sx + 15, hip_y - 2), (sx + 20, hip_y + hh * 0.20), (sx, hip_y + hh * 0.20)],
               shade(bottom if kind == "blazer-skirt" else top, 0.82))
    if kind in ("coat", "jacket", "hoodie", "blazer-skirt") and not back:
        p.line([(sx + flip * 1, shoulder_y + 5), (sx + flip * 1, hip_y + 2)], shade(top, 0.62), 2)  # zip
        p.poly([(sx - 6, shoulder_y), (sx + 6, shoulder_y), (sx, shoulder_y + 13)], shade(top2, 1.05))  # collar V
        p.poly([(sx - 4.5, shoulder_y + 1), (sx + 4.5, shoulder_y + 1), (sx, shoulder_y + 10)], C("#f6f8fb"))
    if kind == "hoodie":
        p.ellipse([sx - 13, shoulder_y - 7, sx + 13, shoulder_y + 9], shade(top, 0.8))   # hood
        p.rrect([sx - 9, hip_y - 13, sx + 9, hip_y + 1], 3, shade(top, 0.88))            # kangaroo pocket
    if kind == "sweater" and not back:
        for i in range(3):
            p.line([(sx - 13, shoulder_y + 16 + i * 11), (sx + 13, shoulder_y + 16 + i * 11)], shade(top, 1.18), 2.4)
    if kind == "cardigan-skirt" and not back:
        p.poly([(sx - 5, shoulder_y + 2), (sx + 5, shoulder_y + 2), (sx + 4, hip_y), (sx - 4, hip_y)], C("#f3e6ee"))
        for i in range(3):
            p.ellipse([sx - 1.8, shoulder_y + 14 + i * 12 - 1.8, sx + 1.8, shoulder_y + 14 + i * 12 + 1.8], C("#e8c766"))
    if kind == "sport" and not back:
        p.poly([(sx - 12, shoulder_y + 4), (sx + 12, shoulder_y + 4), (sx + 10, hip_y), (sx - 10, hip_y)], top)
        p.line([(sx - 12, shoulder_y + 18), (sx + 12, shoulder_y + 18)], C("#ffffff"), 3)
    if kind == "shirt-tie":
        if not back:
            p.poly([(sx - 3.4, shoulder_y + 3), (sx + 3.4, shoulder_y + 3), (sx + 2.2, hip_y - 8),
                    (sx, hip_y - 2), (sx - 2.2, hip_y - 8)], C("#b4232a"))               # tie
            for i in range(3):
                p.ellipse([sx - 8 - 1.5, shoulder_y + 16 + i * 11 - 1.5, sx - 8 + 1.5, shoulder_y + 16 + i * 11 + 1.5], C("#9fb2c9"))
    if kind in ("staff-apron", "staff-vest", "hivis"):
        if kind == "staff-apron":
            p.poly([(sx - 11, shoulder_y + 12), (sx + 11, shoulder_y + 12),
                    (sx + 13, hip_y + 16), (sx - 13, hip_y + 16)], C("#06265c"))
            p.rrect([sx - 7, hip_y + 2, sx + 7, hip_y + 13], 2, C("#0b3a7d"))
            p.rrect([sx - 8, shoulder_y + 16, sx + 8, shoulder_y + 23], 2, C("#fce300"))
            if not back: p.text((sx, shoulder_y + 19.5), "FF", 6.5, C("#06265c"))
        else:
            vest = C("#f5c518") if kind == "hivis" else C("#0b3a7d")
            p.poly([(sx - 15, shoulder_y + 3), (sx + 15, shoulder_y + 3),
                    (sx + 14, hip_y + 3), (sx - 14, hip_y + 3)], vest)
            for yy in (shoulder_y + 18, hip_y - 8):
                p.line([(sx - 14.5, yy), (sx + 14.5, yy)], C("#e8eef6"), 4)
            p.line([(sx, shoulder_y + 3), (sx, hip_y + 3)], shade(vest, 0.7), 2)
    if "backpack" in acc:
        bx = sx - flip * 19
        p.rrect([bx - 9, shoulder_y + 6, bx + 9, hip_y + 2], 6, C("#26313f"))
        p.rrect([bx - 6, shoulder_y + 18, bx + 6, hip_y - 4], 4, C("#f5c518"))
    if "bag" in acc and pose != "pick":
        bx = sx + flip * 24
        p.line([(sx + flip * 13, shoulder_y + 8), (bx, hip_y - 8)], C("#3a2c22"), 2.4)
        p.rrect([bx - 10, hip_y - 10, bx + 10, hip_y + 12], 4, C("#8a5a2b"))
        p.rrect([bx - 10, hip_y - 10, bx + 10, hip_y - 2], 4, C("#6f4520"))
        p.ellipse([bx - 2.5, hip_y - 4, bx + 2.5, hip_y + 1], C("#e8c766"))

    # ---- head ----
    hx = sx + flip * 1.5
    p.rrect([hx - 4.5, head_cy + head_r - 3, hx + 4.5, shoulder_y + 5], 3, shade(skin, 0.92))  # neck
    p.ellipse([hx - head_r, head_cy - head_r, hx + head_r, head_cy + head_r * 1.08], skin)
    p.ellipse([hx + flip * head_r - 3, head_cy - 2, hx + flip * head_r + 2.5, head_cy + 4], skin)  # ear
    # hair
    if back:
        p.ellipse([hx - head_r - 1, head_cy - head_r - 2, hx + head_r + 1, head_cy + head_r * 0.75], hair)
        if hstyle in ("ponytail", "bun"):
            p.ellipse([hx - flip * 6 - 6, head_cy - head_r - 6, hx - flip * 6 + 6, head_cy - head_r + 6], hair)
        if hstyle == "ponytail":
            p.limb((hx - flip * 7, head_cy - head_r + 2), (hx - flip * 13, shoulder_y + 14), 9, 6, hair)
    else:
        p.ellipse([hx - head_r, head_cy - head_r - 2.5, hx + head_r, head_cy - head_r * 0.18], hair)
        p.poly([(hx - head_r, head_cy - head_r * 0.45), (hx + head_r, head_cy - head_r * 0.45),
                (hx + head_r * 0.55, head_cy - head_r * 0.72), (hx - head_r * 0.2, head_cy - head_r * 0.6)], hair)
        if hstyle == "ponytail":
            p.limb((hx - flip * (head_r - 2), head_cy - head_r + 3),
                   (hx - flip * (head_r + 7), shoulder_y + 16), 8.5, 5.5, hair)
            p.ellipse([hx - flip * (head_r - 2) - 3.5, head_cy - head_r, hx - flip * (head_r - 2) + 3.5, head_cy - head_r + 7], C("#e30613"))
        if hstyle == "bun":
            p.ellipse([hx - flip * 5 - 6.5, head_cy - head_r - 8, hx - flip * 5 + 6.5, head_cy - head_r + 5], hair)
        if hstyle == "cap":
            p.ellipse([hx - head_r - 1, head_cy - head_r - 4, hx + head_r + 1, head_cy - head_r * 0.25], C("#06265c"))
            p.poly([(hx + flip * 4, head_cy - head_r * 0.42), (hx + flip * (head_r + 11), head_cy - head_r * 0.3),
                    (hx + flip * (head_r + 10), head_cy - head_r * 0.08), (hx + flip * 4, head_cy - head_r * 0.18)], C("#0b4ea2"))
        if hstyle == "helmet":
            p.ellipse([hx - head_r - 2.5, head_cy - head_r - 5, hx + head_r + 2.5, head_cy - head_r * 0.12], C("#fce300"))
            p.rrect([hx - head_r - 4, head_cy - head_r * 0.22, hx + head_r + 4, head_cy - head_r * 0.02], 2, C("#e8c400"))
            p.line([(hx, head_cy - head_r - 5), (hx, head_cy - head_r * 0.2)], C("#e8c400"), 3)
        # face: eyes, brows, nose, mouth, blush
        for ex in (-0.38, 0.34):
            exx = hx + flip * head_r * ex + flip * 2
            p.ellipse([exx - 1.7, head_cy - 1.5, exx + 1.7, head_cy + 2.6], C("#241a12"))
            p.ellipse([exx - 0.6, head_cy - 0.8, exx + 0.7, head_cy + 0.5], C("#ffffff"))
            p.line([(exx - 3, head_cy - 4.6), (exx + 3, head_cy - 5.2)], shade(hair, 0.9), 1.7)
        p.line([(hx + flip * 3.4, head_cy + 2), (hx + flip * 4.6, head_cy + 5.4)], shade(skin, 0.78), 1.6)
        p.d.arc([(hx - 4 + flip * 2) * S, (head_cy + 4.5) * S, (hx + 5 + flip * 2) * S, (head_cy + 11) * S],
                15, 165, fill=C("#9a4a3a"), width=int(1.8 * S))
        p.ellipse([hx - head_r * 0.72, head_cy + 3.5, hx - head_r * 0.38, head_cy + 7.5], (232, 120, 110, 90))
        if "beard" in hstyle:
            p.d.pieslice([(hx - head_r * 0.82) * S, (head_cy - head_r * 0.1) * S,
                          (hx + head_r * 0.82) * S, (head_cy + head_r * 1.12) * S],
                         15, 165, fill=hair)
            p.d.arc([(hx - 3.5 + flip * 2) * S, (head_cy + 4.5) * S, (hx + 4.5 + flip * 2) * S, (head_cy + 11) * S],
                    15, 165, fill=C("#e8a0a0"), width=int(1.8 * S))
        if "glasses" in acc:
            for ex in (-0.38, 0.34):
                exx = hx + flip * head_r * ex + flip * 2
                p.ellipse([exx - 5, head_cy - 4.5, exx + 5, head_cy + 5.5], None, C("#26313f"), 1.7)
            p.line([(hx - 2, head_cy), (hx + 3, head_cy)], C("#26313f"), 1.7)
        if "headset" in acc:
            p.d.arc([(hx - head_r - 2) * S, (head_cy - head_r - 3) * S,
                     (hx + head_r + 2) * S, (head_cy + head_r * 0.7) * S],
                    180, 360, fill=C("#26313f"), width=int(2.6 * S))
            p.line([(hx + flip * head_r, head_cy + 2), (hx + flip * 7, head_cy + 10)], C("#26313f"), 2.2)
            p.ellipse([hx + flip * 7 - 2.5, head_cy + 8, hx + flip * 7 + 2.5, head_cy + 13], C("#26313f"))

    # ---- near arm ----
    sh_n = (sx + flip * 13, shoulder_y + 4)
    if pose == "pick":
        hand_n = (sx + flip * 34, shoulder_y + 16)          # reaching to shelf
    elif pose == "pay":
        hand_n = (sx + flip * 27, hip_y - 14)               # card to terminal
    elif "tablet" in acc:
        hand_n = (sx + flip * 20, hip_y - 12)
    elif pose == "idle":
        hand_n = (sx + flip * 16, hip_y - 4)
    else:
        hand_n = (sx + flip * 17, hip_y - 2 - swing * 5)
    el_n = ((sh_n[0] + hand_n[0]) / 2 + flip * 4, (sh_n[1] + hand_n[1]) / 2 + 4)
    sleeve = skin if kind == "sport" else top
    p.limb(sh_n, el_n, 11.5, 9.5, top)
    p.limb(el_n, hand_n, 9.5, 8, sleeve)
    glove = C("#f5c518") if "gloves" in acc else skin
    p.ellipse([hand_n[0] - 5, hand_n[1] - 5, hand_n[0] + 5, hand_n[1] + 5], glove)
    if pose == "pay":
        p.rrect([hand_n[0] + flip * 2 - 6, hand_n[1] - 9, hand_n[0] + flip * 2 + 6, hand_n[1] - 1], 1.5, C("#35b6e8"))
        p.line([(hand_n[0] + flip * 2 - 6, hand_n[1] - 6.5), (hand_n[0] + flip * 2 + 6, hand_n[1] - 6.5)], C("#06265c"), 2)
    if "tablet" in acc:
        p.rrect([hand_n[0] - 2, hand_n[1] - 16, hand_n[0] + 15, hand_n[1] + 4], 2, C("#26313f"))
        p.rrect([hand_n[0], hand_n[1] - 14, hand_n[0] + 13, hand_n[1] + 2], 1.5, C("#bfe0ff"))
        p.line([(hand_n[0] + 2, hand_n[1] - 4), (hand_n[0] + 6, hand_n[1] - 9), (hand_n[0] + 11, hand_n[1] - 6)], C("#0050aa"), 1.8)

    return img.resize((W, H), Image.LANCZOS)

# ---------------------------------------------------------------- products
def pack_base(p, x, y, w, h, body, label, stripe):
    p.rrect([x, y, x + w, y + h], 5, body, shade(body, 0.72), 1.4)
    p.rrect([x + 4, y + h * 0.34, x + w - 4, y + h * 0.72], 3, label)
    p.rrect([x, y, x + w, y + h * 0.16], 4, stripe)
    p.line([(x + 8, y + h * 0.82), (x + w - 8, y + h * 0.82)], shade(body, 0.8), 2)
    p.line([(x + 8, y + h * 0.9), (x + w - 14, y + h * 0.9)], shade(body, 0.85), 2)

def draw_product(pid):
    W, H = 96, 128
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); p = Pen(img)
    p.ellipse([14, 112, 82, 124], (6, 38, 92, 42))
    if pid == "banana":
        for i, (dx, col) in enumerate([(-16, "#e8c400"), (0, "#fce300"), (16, "#f5d90a")]):
            p.d.arc([(18 + dx) * S, 22 * S, (78 + dx) * S, 118 * S], 300, 130, fill=C(col), width=int(13 * S))
            p.d.arc([(24 + dx) * S, 30 * S, (72 + dx) * S, 110 * S], 310, 120, fill=C("#fff3a0"), width=int(4 * S))
        p.rrect([42, 14, 54, 30], 4, C("#6b4a1e"))
        p.rrect([30, 62, 66, 80], 4, C("#ffffff")); p.text((48, 71), "BANÁN", 10, C("#0b7a55"))
    elif pid == "tomato":
        p.line([(48, 16), (30, 44)], C("#1d7a3a"), 4); p.line([(48, 16), (66, 44)], C("#1d7a3a"), 4)
        p.line([(48, 16), (48, 52)], C("#1d7a3a"), 4)
        for (x, y, r) in [(30, 66, 21), (66, 66, 21), (48, 90, 23)]:
            p.ellipse([x - r, y - r, x + r, y + r], C("#e30613"))
            p.ellipse([x - r * 0.55, y - r * 0.7, x - r * 0.1, y - r * 0.25], (255, 255, 255, 150))
            p.poly([(x - 9, y - r + 2), (x, y - r - 7), (x + 9, y - r + 2), (x, y - r + 7)], C("#1d9e57"))
    elif pid == "croissant":
        for i, (x, y, r) in enumerate([(24, 78, 17), (40, 62, 21), (58, 62, 21), (74, 78, 17)]):
            p.ellipse([x - r, y - r * 0.8, x + r, y + r * 0.8], C("#e8a13a") if i % 2 else C("#d98a24"))
            p.d.arc([(x - r * 0.7) * S, (y - r * 0.6) * S, (x + r * 0.7) * S, (y + r * 0.5) * S],
                    200, 340, fill=C("#b96a14"), width=int(3 * S))
        p.ellipse([30, 40, 66, 58], (255, 220, 160, 120))
    elif pid == "bread":
        p.rrect([16, 42, 80, 112], 14, C("#c47b2b"), C("#96601e"), 2)
        p.rrect([16, 42, 80, 66], 14, C("#dda04e"))
        for i in range(3):
            p.line([(30 + i * 16, 52), (38 + i * 16, 64)], C("#96601e"), 3.4)
        p.rrect([24, 78, 72, 100], 4, C("#ffffff")); p.text((48, 89), "KOVÁSZ", 10, C("#96601e"))
        p.rrect([38, 30, 58, 44], 3, C("#f2e3c8"))
    elif pid == "milk":
        p.poly([(28, 34), (48, 16), (68, 34), (68, 112), (28, 112)], C("#ffffff"), C("#b9c9dc"), 1.6)
        p.poly([(48, 16), (68, 34), (68, 112), (48, 112)], C("#e3ecf6"))
        p.poly([(28, 34), (48, 16), (68, 34)], C("#0050aa"))
        p.rrect([28, 58, 68, 92], 2, C("#0050aa"))
        p.text((48, 70), "TEJ", 15, C("#ffffff")); p.text((48, 84), "1 l", 10, C("#bfe0ff"))
        p.ellipse([40, 96, 56, 108], C("#35b6e8"))
    elif pid == "yogurt":
        p.poly([(26, 38), (70, 38), (64, 110), (32, 110)], C("#ffffff"), C("#b9c9dc"), 1.6)
        p.ellipse([24, 28, 72, 46], C("#35b6e8")); p.ellipse([30, 31, 66, 43], C("#bfe0ff"))
        p.rrect([30, 58, 66, 88], 3, C("#e8f4fc"))
        p.text((48, 68), "JOGHURT", 9, C("#0050aa")); p.text((48, 80), "görög", 9, C("#5d6f87"))
        p.ellipse([40, 92, 56, 104], C("#f6c6d9"))
    elif pid == "chicken":
        p.rrect([12, 52, 84, 108], 8, C("#26313f"))
        p.rrect([16, 56, 80, 104], 6, C("#f6d9cf"))
        for (x, y) in [(34, 76), (58, 76), (46, 92)]:
            p.ellipse([x - 16, y - 11, x + 16, y + 11], C("#f0b8a4"))
            p.ellipse([x - 9, y - 8, x + 4, y - 1], (255, 255, 255, 130))
        p.rrect([26, 36, 70, 54], 3, C("#ffffff")); p.text((48, 45), "CSIRKE", 10, C("#b4232a"))
    elif pid == "ham":
        p.rrect([16, 34, 80, 110], 7, C("#ffffff"), C("#b9c9dc"), 1.6)
        for i in range(3):
            y = 58 + i * 15
            p.rrect([24, y, 72, y + 13], 6, C("#d96a78") if i % 2 else C("#c44a5a"))
            p.ellipse([34, y + 2, 46, y + 10], (255, 220, 225, 160))
        p.rrect([16, 34, 80, 52], 5, C("#b03a48")); p.text((48, 43), "SONKA", 11, C("#ffffff"))
    elif pid == "icecream":
        p.poly([(26, 44), (70, 44), (64, 110), (32, 110)], C("#f6c6d9"), C("#d99ab4"), 1.6)
        p.ellipse([22, 30, 74, 50], C("#ffffff")); p.ellipse([28, 33, 68, 47], C("#fdeef4"))
        p.rrect([30, 62, 66, 90], 3, C("#ffffff"))
        p.text((48, 72), "FAGYI", 11, C("#c44a7a")); p.text((48, 84), "vanília", 9, C("#5d6f87"))
    elif pid == "pizza":
        p.rrect([12, 30, 84, 104], 6, C("#e8a13a"), C("#b96a14"), 2)
        p.ellipse([24, 40, 72, 88], C("#f2c063")); p.ellipse([28, 44, 68, 84], C("#f7d98a"))
        for (x, y) in [(38, 54), (56, 50), (48, 68), (62, 70), (36, 72)]:
            p.ellipse([x - 6, y - 6, x + 6, y + 6], C("#b4232a"))
        for (x, y) in [(44, 58), (58, 62), (42, 76)]:
            p.rrect([x - 4, y - 2, x + 4, y + 2], 1, C("#1d9e57"))
        p.rrect([24, 92, 72, 108], 3, C("#b4232a")); p.text((48, 100), "PIZZA", 11, C("#ffffff"))
    elif pid == "water":
        p.rrect([40, 12, 56, 24], 3, C("#0050aa"))
        p.poly([(40, 24), (56, 24), (64, 42), (64, 110), (32, 110), (32, 42)], (160, 215, 250, 235), C("#7fb8e8"), 1.6)
        for i in range(4):
            p.line([(34, 52 + i * 13), (62, 52 + i * 13)], (255, 255, 255, 150), 2.4)
        p.rrect([32, 64, 64, 90], 2, C("#0050aa"))
        p.text((48, 74), "VÍZ", 12, C("#ffffff")); p.text((48, 85), "1,5 l", 9, C("#bfe0ff"))
    elif pid == "cola":
        p.rrect([41, 10, 55, 22], 3, C("#e30613"))
        p.poly([(41, 22), (55, 22), (63, 40), (63, 110), (33, 110), (33, 40)], C("#3a1c14"), C("#241009"), 1.6)
        p.poly([(38, 40), (44, 40), (44, 108), (38, 108)], (255, 255, 255, 70))
        p.rrect([33, 58, 63, 90], 2, C("#e30613"))
        p.text((48, 70), "COLA", 12, C("#ffffff")); p.text((48, 82), "1,75 l", 9, C("#ffd9d9"))
    return img.resize((W, H), Image.LANCZOS)

PRODUCTS = ["banana", "tomato", "croissant", "bread", "milk", "yogurt",
            "chicken", "ham", "icecream", "pizza", "water", "cola"]

# ------------------------------------------------------------------- props
def draw_prop(kind):
    W, H = 176, 160
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); p = Pen(img)
    p.ellipse([18, 140, 158, 154], (6, 38, 92, 44))
    if kind == "cart":
        # wire basket in iso-ish 3/4 view
        p.poly([(34, 42), (128, 30), (140, 58), (48, 72)], None, C("#5d6f87"), 3)
        p.poly([(48, 72), (140, 58), (132, 104), (58, 116)], (190, 208, 228, 90), C("#5d6f87"), 3)
        for i in range(6):
            x = 56 + i * 14
            p.line([(x, 70 - i * 1.6), (x + 4, 112 - i * 1.6)], C("#8aa2bd"), 2)
        for i in range(3):
            y = 80 + i * 12
            p.line([(52, y), (136, y - 13)], C("#8aa2bd"), 2)
        # groceries inside
        p.rrect([62, 34, 82, 66], 3, C("#ffffff")); p.rrect([62, 34, 82, 46], 3, C("#0050aa"))
        p.ellipse([88, 40, 116, 64], C("#f2a93b"))
        p.ellipse([104, 30, 128, 54], C("#1d9e57"))
        p.line([(128, 30), (152, 22)], C("#26313f"), 6)                    # handle
        p.rrect([140, 16, 160, 27], 5, C("#e30613"))
        p.line([(62, 116), (56, 138)], C("#5d6f87"), 4); p.line([(124, 106), (130, 132)], C("#5d6f87"), 4)
        for (x, y) in [(54, 142), (132, 136)]:
            p.ellipse([x - 8, y - 8, x + 8, y + 8], C("#26313f"))
            p.ellipse([x - 3, y - 3, x + 3, y + 3], C("#c8d6e8"))
    elif kind == "basket":
        p.poly([(36, 58), (140, 58), (126, 122), (50, 122)], C("#0050aa"), C("#003b7a"), 2)
        for i in range(5):
            x = 52 + i * 18
            p.line([(x, 62), (x - 4, 118)], C("#35b6e8"), 4)
        p.line([(40, 84), (136, 84)], C("#35b6e8"), 4); p.line([(46, 104), (130, 104)], C("#35b6e8"), 4)
        p.d.arc([52 * S, 8 * S, 124 * S, 76 * S], 180, 360, fill=C("#26313f"), width=int(5 * S))
        p.rrect([58, 34, 78, 62], 3, C("#ffffff")); p.ellipse([86, 36, 116, 60], C("#fce300"))
        p.rrect([66, 88, 110, 106], 3, C("#fce300")); p.text((88, 97), "FF", 12, C("#06265c"))
    elif kind == "crate":
        p.poly([(28, 62), (118, 48), (148, 72), (58, 88)], C("#8a5a2b"))
        p.poly([(58, 88), (148, 72), (148, 124), (58, 140)], C("#a06a35"))
        p.poly([(28, 62), (58, 88), (58, 140), (28, 114)], C("#6f4520"))
        for i in range(3):
            p.line([(58, 100 + i * 14), (148, 86 + i * 14)], C("#7a4f24"), 3)
        for (x, y, col) in [(58, 58, "#e30613"), (84, 50, "#f5b301"), (110, 56, "#1d9e57"),
                            (72, 68, "#f26a1b"), (100, 68, "#e30613")]:
            p.ellipse([x - 14, y - 14, x + 14, y + 14], C(col))
            p.ellipse([x - 8, y - 10, x - 1, y - 3], (255, 255, 255, 140))
    elif kind == "pallet-jack":
        p.poly([(20, 126), (128, 112), (128, 122), (20, 136)], C("#e30613"))
        p.poly([(20, 138), (128, 124), (128, 132), (20, 146)], C("#b4232a"))
        p.rrect([112, 78, 136, 126], 6, C("#26313f"))
        p.line([(124, 82), (92, 30)], C("#26313f"), 7)
        p.d.arc([72 * S, 8 * S, 112 * S, 48 * S], 90, 300, fill=C("#26313f"), width=int(6 * S))
        for (x, y) in [(30, 142), (118, 130)]:
            p.ellipse([x - 7, y - 7, x + 7, y + 7], C("#1c2733"))
        # boxes on pallet
        p.rrect([34, 62, 104, 112], 3, C("#d9b98a"), C("#a37f4c"), 2)
        p.line([(34, 87), (104, 87)], C("#a37f4c"), 3); p.line([(69, 62), (69, 112)], C("#a37f4c"), 3)
        p.rrect([44, 72, 66, 84], 2, C("#ffffff")); p.text((55, 78), "FF", 9, C("#06265c"))
    elif kind == "forklift":
        p.rrect([52, 84, 128, 126], 8, C("#f5c518"), C("#c79a00"), 2)
        p.rrect([66, 44, 116, 88], 6, None, C("#26313f"), 6)              # cage
        p.line([(66, 66), (116, 66)], C("#26313f"), 4)
        p.rrect([76, 62, 104, 88], 5, C("#26313f"))                       # seat
        p.line([(128, 30), (128, 132)], C("#3a4657"), 8)                  # mast
        p.line([(140, 30), (140, 132)], C("#3a4657"), 6)
        p.poly([(140, 124), (172, 118), (172, 126), (140, 132)], C("#5d6f87"))  # fork
        p.rrect([136, 74, 168, 118], 3, C("#d9b98a"), C("#a37f4c"), 2)    # load
        p.line([(136, 96), (168, 96)], C("#a37f4c"), 3)
        for (x, y, r) in [(70, 134, 15), (114, 134, 12)]:
            p.ellipse([x - r, y - r, x + r, y + r], C("#1c2733"))
            p.ellipse([x - r * 0.45, y - r * 0.45, x + r * 0.45, y + r * 0.45], C("#c8d6e8"))
        p.ellipse([88, 34, 100, 46], C("#e30613"))                        # beacon
    elif kind == "plant":
        p.poly([(62, 104), (114, 104), (106, 146), (70, 146)], C("#b4552d"))
        p.rrect([58, 96, 118, 110], 4, C("#8a3f1f"))
        for (x, y, r, col) in [(88, 62, 30, "#1d9e57"), (58, 82, 22, "#14804a"), (118, 82, 22, "#25b364"),
                               (88, 38, 20, "#1d9e57"), (70, 52, 16, "#25b364"), (106, 52, 16, "#14804a")]:
            p.ellipse([x - r, y - r, x + r, y + r], C(col))
        p.line([(88, 96), (88, 60)], C("#0f6b3a"), 5)
    elif kind == "pallet-boxes":
        for i in range(5):
            p.rrect([22 + i * 27, 128, 44 + i * 27, 140], 2, C("#a37f4c"))
        p.rrect([30, 70, 146, 128], 3, C("#d9b98a"), C("#a37f4c"), 2)
        p.line([(30, 99), (146, 99)], C("#a37f4c"), 3); p.line([(88, 70), (88, 128)], C("#a37f4c"), 3)
        p.rrect([48, 34, 128, 72], 3, C("#e5c99e"), C("#a37f4c"), 2)
        p.line([(88, 34), (88, 72)], C("#a37f4c"), 3)
        p.rrect([40, 80, 70, 94], 2, C("#ffffff")); p.text((55, 87), "FF", 10, C("#06265c"))
        p.rrect([104, 106, 136, 120], 2, C("#fce300")); p.text((120, 113), "-30%", 10, C("#06265c"))
    elif kind == "promo-sign":
        p.line([(88, 62), (88, 146)], C("#5d6f87"), 6)
        p.ellipse([62, 140, 114, 152], C("#3a4657"))
        p.rrect([24, 8, 152, 66], 8, C("#e30613"), C("#a80410"), 2)
        p.text((88, 28), "HETI AKCIÓ", 19, C("#ffffff"))
        p.text((88, 50), "-30%", 20, C("#fce300"))
    return img.resize((W, H), Image.LANCZOS)

PROPS = ["cart", "basket", "crate", "pallet-jack", "forklift", "plant", "pallet-boxes", "promo-sign"]

def main():
    # characters atlas: 19 cols (4 dirs x 4 walk + idle + pick + pay), 12 rows
    FW, FH, COLS = 120, 160, 19
    atlas = Image.new("RGBA", (FW * COLS, FH * len(CHARS)), (0, 0, 0, 0))
    for r, spec in enumerate(CHARS):
        c = 0
        for direction in range(4):
            for phase in range(4):
                atlas.paste(draw_character(spec, direction, phase, "walk"), (c * FW, r * FH)); c += 1
        for pose in ("idle", "pick", "pay"):
            atlas.paste(draw_character(spec, 0, 0, pose), (c * FW, r * FH)); c += 1
    atlas.save(os.path.join(OUT, "characters.png"), optimize=True)
    # products atlas 12 x 1
    patlas = Image.new("RGBA", (96 * len(PRODUCTS), 128), (0, 0, 0, 0))
    for i, pid in enumerate(PRODUCTS):
        patlas.paste(draw_product(pid), (i * 96, 0))
    patlas.save(os.path.join(OUT, "products.png"), optimize=True)
    # props atlas 8 x 1
    pratlas = Image.new("RGBA", (176 * len(PROPS), 160), (0, 0, 0, 0))
    for i, kind in enumerate(PROPS):
        pratlas.paste(draw_prop(kind), (i * 176, 0))
    pratlas.save(os.path.join(OUT, "props.png"), optimize=True)
    # contact sheet for visual QA
    sheet = Image.new("RGBA", (FW * 6, FH * 4), (244, 248, 252, 255))
    for r in range(12):
        for j, c in enumerate([0, 1, 4, 8, 16, 17]):
            sheet.paste(atlas.crop((c * FW, r * FH, (c + 1) * FW, (r + 1) * FH)),
                        ((r % 4) * 0 + (j % 6) * FW, (r // 3) * FH) if False else
                        ((r % 3) * 2 * FW + (j % 2) * FW, (r // 3) * FH), 
                        atlas.crop((c * FW, r * FH, (c + 1) * FW, (r + 1) * FH)))
    sheet.save(os.path.join(OUT, "characters-contact.png"), optimize=True)
    for f in ("characters.png", "products.png", "props.png"):
        print(f, os.path.getsize(os.path.join(OUT, f)))

if __name__ == "__main__":
    main()
