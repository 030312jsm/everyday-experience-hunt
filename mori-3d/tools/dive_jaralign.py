# 2026-12-04 dive_jaralign.py <정거장.png> <다이브.mp4|프레임.png> : 다이브 영상 첫 장면에서 병이 사이트 병 화면보다 얼마나 옮겨지고 커졌는지 잼
# 사이트의 병 상자(1280x720 기준): x 521~759, y 188~560 (238x372)
import sys, cv2, numpy as np
st = cv2.imread(sys.argv[1], cv2.IMREAD_GRAYSCALE)
src = sys.argv[2]
if src.endswith('.mp4'):
    cap = cv2.VideoCapture(src); ok, fr = cap.read(); fr = cv2.cvtColor(fr, cv2.COLOR_BGR2GRAY)
else:
    fr = cv2.imread(src, cv2.IMREAD_GRAYSCALE)
fr = cv2.resize(fr, (1280, 720), interpolation=cv2.INTER_AREA)
x0, y0, w, h = 521, 188, 238, 372
tpl = st[y0:y0+h, x0:x0+w]
best = None
for s in np.arange(0.90, 1.101, 0.005):
    t = cv2.resize(tpl, (int(round(w*s)), int(round(h*s))), interpolation=cv2.INTER_AREA)
    r = cv2.matchTemplate(fr, t, cv2.TM_CCOEFF_NORMED)
    _, mv, _, ml = cv2.minMaxLoc(r)
    if best is None or mv > best[0]: best = (mv, s, ml, t.shape)
mv, s, (mx, my), (th, tw) = best
cx, cy = mx + tw/2, my + th/2
dx, dy = cx - (x0 + w/2), cy - (y0 + h/2)
print(f"score={mv:.3f} scale={s:.3f} dx={dx:.1f}px dy={dy:.1f}px  css: translate({dx/w*100:.1f}%,{dy/h*100:.1f}%) scale({s:.3f})")
# journey.js DIVE의 jar 값 = [병 가운데 x, 가운데 y, 높이](1280x720 기준 px)
print(f"journey.js jar: [{x0 + w/2 + dx:g}, {y0 + h/2 + dy:g}, {h*s:.1f}]")
