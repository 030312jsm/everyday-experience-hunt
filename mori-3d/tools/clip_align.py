# clip_align.py <기준 그림> <영상.mp4|그림> [프레임] — 2026-12-05 생성 영상의 첫(또는 끝) 프레임이 기준 그림보다 얼마나 옮겨지고 커졌는지 잼.
# seedance는 시작 그림을 줘도 첫 프레임을 약 -11px, -11.5px, 0.975배로 옮겨 내놓음(병 잠수 5개·t_gate 모두). 새 영상은 이걸로 재서 바로잡을 것.
# 프레임에 -1을 주면 마지막 프레임. 결과 dx·dy는 1280x720 기준 px, journey.js GATE_FIX 등에 씀.
import sys, cv2, numpy as np
ref = cv2.cvtColor(cv2.resize(cv2.imread(sys.argv[1]), (1280, 720), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
src = sys.argv[2]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 0
if src.endswith('.mp4'):
    cap = cv2.VideoCapture(src)
    if n < 0: n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) + n
    cap.set(cv2.CAP_PROP_POS_FRAMES, n); ok, fr = cap.read()
else: fr = cv2.imread(src)
img = cv2.cvtColor(cv2.resize(fr, (1280, 720), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
a = cv2.GaussianBlur(ref, (0, 0), 2).astype(np.float32); b = cv2.GaussianBlur(img, (0, 0), 2).astype(np.float32)
w = np.eye(2, 3, dtype=np.float32)
# 반 크기에서 먼저, 그다음 원래 크기
for sc in (0.5, 1.0):
    aa = cv2.resize(a, None, fx=sc, fy=sc); bb = cv2.resize(b, None, fx=sc, fy=sc)
    w2 = w.copy(); w2[:, 2] *= sc
    _, w2 = cv2.findTransformECC(aa, bb, w2, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
    w = w2.copy(); w[:, 2] /= sc
# w: 기준 좌표 → 영상 좌표. 화면 가운데(640,360)가 영상에서 어디로 갔는지와 배율
s = float(np.sqrt(abs(np.linalg.det(w[:, :2]))))
c = w @ np.array([640, 360, 1.0])
print(f"scale={s:.4f} center->({c[0]:.1f},{c[1]:.1f}) dx={c[0]-640:+.1f}px dy={c[1]-360:+.1f}px  rot={np.degrees(np.arctan2(w[1,0],w[0,0])):+.2f}deg")
warped = cv2.warpAffine(img, w, (1280, 720), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
print(f"mean diff before={np.abs(ref.astype(float)-img).mean():.1f} after={np.abs(ref.astype(float)-warped).mean():.1f}")
