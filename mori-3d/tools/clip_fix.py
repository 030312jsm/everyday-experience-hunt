# clip_fix.py — 2026-12-05 생성 영상(seedance) 바로잡기
#  ① 자리: 첫 프레임을 --ref0, 끝 프레임을 --ref1 그림에 맞춤(닮음 변환, 사이는 선형으로 옮김). seedance는 시작·끝 그림을 줘도
#     약 -11px, -11.5px, 0.975배로 옮겨 내놓아서, 이걸 안 풀면 앞뒤 장면과 이어 붙일 때 화면이 툭 튐(tools/clip_align.py로 잼)
#  ② 자르기: --cut a:b  (프레임 번호, b 포함)
#  ③ 속도: --speed "0:1,1:2,1.75:.85,3:2.6"  원본 초:배속 마디. 마디 사이는 0.15초에 걸쳐 부드럽게 바뀜. RIFE로 4배 프레임을 만든 뒤 골라 씀.
#     첫 프레임과 끝 프레임은 원본 그대로 남김(앞뒤 장면과 맞춰 둔 자리라서)
#  ④ 왕복: --pingpong (앞으로 갔다가 거꾸로 돌아옴, 끝점 두 번 안 찍힘) / 거꾸로 본: --reverse-out 파일
# 쓰기: PYTHONPATH=<opencv 있는 곳> python tools/clip_fix.py 입력.mp4 출력.mp4 [옵션]
import sys, os, argparse, subprocess, tempfile, shutil, glob
import cv2, numpy as np

FF = os.environ.get('FFMPEG', r'D:\ClaudeTools\ffmpeg\bin\ffmpeg.exe')
RIFE = os.environ.get('RIFE', r'D:\ClaudeTools\rife\rife-ncnn-vulkan-20221029-windows\rife-ncnn-vulkan.exe')

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--ref0'); ap.add_argument('--ref1')
ap.add_argument('--const', action='store_true', help='두 끝의 보정값 평균을 처음부터 끝까지 똑같이(반복 영상용)')
ap.add_argument('--cut'); ap.add_argument('--speed'); ap.add_argument('--pingpong', action='store_true')
ap.add_argument('--match', help='영상.mp4:프레임 — 첫 프레임의 색(채널별 기울기·절편)을 그 프레임에 맞춤. 루프가 앞 영상 끝보다 푸르거나 밝을 때');
ap.add_argument('--reverse-out'); ap.add_argument('--crf', type=int, default=18); ap.add_argument('--fps', type=float, default=24)
a = ap.parse_args()

def gray720(f):
    return cv2.GaussianBlur(cv2.cvtColor(cv2.resize(f, (1280, 720), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY), (0, 0), 2).astype(np.float32)

def ecc(ref, f):
    # 기준 좌표 → 영상 좌표(1280x720 기준). 반 크기에서 먼저, 그다음 원래 크기
    A, B = gray720(ref), gray720(f); w = np.eye(2, 3, dtype=np.float32)
    for sc in (0.5, 1.0):
        aa = cv2.resize(A, None, fx=sc, fy=sc); bb = cv2.resize(B, None, fx=sc, fy=sc)
        w2 = w.copy(); w2[:, 2] *= sc
        _, w2 = cv2.findTransformECC(aa, bb, w2, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
        w = w2.copy(); w[:, 2] /= sc
    s = float(np.sqrt(abs(np.linalg.det(w[:, :2])))); c = w @ np.array([640, 360, 1.0])
    print(f'  scale={s:.4f} dx={c[0]-640:+.1f} dy={c[1]-360:+.1f}px')
    return w.astype(np.float64)

def decode(path, sel=None):
    vf = 'scale=in_color_matrix=bt709:in_range=limited:flags=accurate_rnd+full_chroma_int,format=bgr24'
    if sel is not None: vf = f"select='eq(n,{sel})'," + vf
    c = cv2.VideoCapture(path); w, h = int(c.get(cv2.CAP_PROP_FRAME_WIDTH)), int(c.get(cv2.CAP_PROP_FRAME_HEIGHT)); c.release()
    raw = subprocess.run([FF, '-v', 'error', '-i', path, '-vf', vf] + (['-frames:v', '1'] if sel is not None else []) + ['-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)

# 읽기·쓰기 모두 ffmpeg로, 색 변환은 BT.709 제한 범위로 고정. OpenCV로 읽으면 표시 없는 영상을 다른 식으로 풀어 밝기가 2단계쯤 내려앉았음(2026-12-05). swscale 기본값도 RGB 왕복에서 Y가 1.6 내려가서 accurate_rnd를 켬
frames = list(decode(a.src)); H, W = frames[0].shape[:2]
if a.cut:
    i0, i1 = map(int, a.cut.split(':')); frames = frames[i0:i1 + 1]
N = len(frames)
print(f'{a.src}: {N} frames {W}x{H}')

W0 = W1 = None
if a.ref0: print('first vs ref0'); W0 = ecc(cv2.imread(a.ref0), frames[0])
if a.ref1: print('last vs ref1'); W1 = ecc(cv2.imread(a.ref1), frames[-1])
if W0 is not None and W1 is None: W1 = W0
if W1 is not None and W0 is None: W0 = W1
if a.const and W0 is not None: W0 = W1 = (W0 + W1) / 2

def warp(i, f):
    if W0 is None: return f
    t = i / max(1, N - 1); w = (1 - t) * W0 + t * W1; w = w.copy(); w[:, 2] *= W / 1280.0
    return cv2.warpAffine(f, w, (W, H), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)

gain = None
if a.match:
    mp, mf = a.match.rsplit(':', 1); ref = decode(mp, int(mf))[0]
    ref = cv2.resize(ref, (W, H), interpolation=cv2.INTER_AREA if ref.shape[1] > W else cv2.INTER_CUBIC)
    x = cv2.GaussianBlur(warp(0, frames[0]), (0, 0), 3).astype(np.float32); y = cv2.GaussianBlur(ref, (0, 0), 3).astype(np.float32)
    gain = [np.polyfit(x[..., c].ravel()[::7], y[..., c].ravel()[::7], 1) for c in range(3)]
    print('color match B,G,R (gain, offset):', [(round(float(g), 4), round(float(o), 2)) for g, o in gain])

tmp = tempfile.mkdtemp(prefix='clipfix_'); d1 = os.path.join(tmp, 'a'); os.makedirs(d1)
for i, f in enumerate(frames):
    f = warp(i, f)
    if gain is not None:
        f = np.clip(np.stack([f[..., c].astype(np.float32) * gain[c][0] + gain[c][1] for c in range(3)], -1) + 0.5, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(d1, f'{i + 1:08d}.png'), f)
seq = [os.path.join(d1, f'{i + 1:08d}.png') for i in range(N)]

if a.speed:
    # RIFE 4배: 출력 j는 원본 프레임 j/4 자리(마지막 몇 장은 끝 프레임 복사)
    d2 = os.path.join(tmp, 'b'); os.makedirs(d2)
    subprocess.run([RIFE, '-i', d1, '-o', d2, '-m', 'rife-v4.6', '-n', str(4 * N)], check=True, cwd=os.path.dirname(RIFE), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    rf = sorted(glob.glob(os.path.join(d2, '*.png')))
    knots = sorted((float(p.split(':')[0]), float(p.split(':')[1])) for p in a.speed.split(','))
    S = (N - 1) / a.fps
    def v(s):
        # 마디 배속을 0.15초 코사인으로 이음
        out = knots[0][1]
        for k in range(1, len(knots)):
            x = (s - knots[k][0]) / 0.15 + 0.5
            m = 0 if x <= 0 else 1 if x >= 1 else 0.5 - 0.5 * np.cos(np.pi * x)
            out = out + (knots[k][1] - out) * m
        return out
    ss = np.linspace(0, S, 4001); dt = 1 / np.array([v(x) for x in ss])
    T = np.concatenate([[0], np.cumsum((dt[1:] + dt[:-1]) / 2 * np.diff(ss))])
    M = int(round(T[-1] * a.fps)) + 1
    src_t = np.interp(np.linspace(0, T[-1], M), T, ss)
    seq2 = []
    for k, st in enumerate(src_t):
        if k == 0: seq2.append(seq[0]); continue
        if k == M - 1: seq2.append(seq[-1]); continue
        seq2.append(rf[min(len(rf) - 1, int(round(st * a.fps * 4)))])
    print(f'retime: {S:.2f}s -> {T[-1]:.2f}s ({M} frames)')
    seq = seq2

if a.pingpong: seq = seq + seq[-2:0:-1]

def enc(lst, out):
    p = subprocess.Popen([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(a.fps), '-i', '-',
                          '-vf', 'scale=out_color_matrix=bt709:out_range=limited:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
                          '-c:v', 'libx264', '-crf', str(a.crf), '-preset', 'slow', '-tune', 'grain', '-movflags', '+faststart', '-an', out], stdin=subprocess.PIPE)
    for f in lst: p.stdin.write(cv2.imread(f).tobytes())
    p.stdin.close(); p.wait(); print(f'-> {out} ({len(lst)} frames, {len(lst) / a.fps:.2f}s)')

enc(seq, a.out)
if a.reverse_out: enc(seq[::-1], a.reverse_out)
shutil.rmtree(tmp, ignore_errors=True)
