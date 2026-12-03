# 3D로 찍은 사진을 실사 레퍼런스(img/store/*.webp)와 같은 영역끼리 밝기·색을 숫자로 비교함.
# python tools/measure.py <장면> <3D 사진> [나란히 붙인 사진 저장 경로]
#   장면: front(가게 앞, front.webp) · hero(첫 화면, hero.webp) · hall(홀, hall.webp) · shelf(병 고르기, jar_wave.webp) · seat(기계 자리, seat_wave.webp)
# 사진은 1280×720으로 맞춘 뒤 잼. 값은 영역 평균 R,G,B(0~255)와 밝기(L). 차이가 ±10 안이면 거의 같음.
import sys
from pathlib import Path
import cv2
import numpy as np

REF = Path(__file__).resolve().parent.parent / 'img' / 'store'
# 영역: (x0, x1, y0, y1) — 1280×720 기준. 실사 사진에서 그 물건이 있는 자리
SCENES = {
    'front': ('front.webp', {'간판 띠': (200, 1100, 10, 90), '창과 띠 사이': (200, 1100, 115, 160), '가운데 기둥': (615, 675, 250, 520),
                             '오른쪽 창 너머': (760, 1000, 260, 500), '왼쪽 창 너머': (230, 420, 260, 500), '계단': (150, 1100, 555, 610), '차도': (0, 1280, 650, 720)}),
    'hero': ('hero.webp', {'간판 띠': (300, 1000, 20, 130), '오른쪽 창 너머': (740, 960, 250, 480), '왼쪽 창 너머': (280, 450, 250, 480), '보도': (0, 1280, 600, 720)}),
    'hall': ('hall.webp', {'왼쪽 벽 위': (60, 280, 120, 300), '왼쪽 벽 아래': (60, 280, 340, 450), '천장': (400, 900, 0, 40), '바닥': (0, 300, 560, 720),
                           '선반': (560, 1180, 60, 320), '카운터 윗면': (400, 900, 380, 470), '카운터 아래': (400, 900, 520, 680)}),
    'shelf': ('jar_wave.webp', {'왼쪽 선반': (0, 330, 0, 430), '오른쪽 선반': (950, 1280, 0, 430), '서랍장': (0, 400, 620, 710), '받침 옆면': (560, 720, 560, 700)}),
    'seat': ('seat_wave.webp', {'카운터 윗면': (0, 1280, 450, 720), '홈 안': (560, 760, 280, 360)}),
}


def mean(im, box):
    x0, x1, y0, y1 = box
    rgb = im[y0:y1, x0:x1].reshape(-1, 3).mean(0)[::-1]
    return rgb, float(rgb @ [0.299, 0.587, 0.114])


def main():
    if len(sys.argv) < 3 or sys.argv[1] not in SCENES:
        print(__doc__ if __doc__ else '', '사용법: python tools/measure.py <front|hero|hall|shelf|seat> <3D 사진> [저장 경로]', sep='')
        sys.exit(1)
    ref_name, regions = SCENES[sys.argv[1]]
    real = cv2.resize(cv2.imread(str(REF / ref_name)), (1280, 720))
    ours = cv2.resize(cv2.imread(sys.argv[2]), (1280, 720))
    print(f'{"영역":<12} {"실사 R,G,B (L)":<24} {"3D R,G,B (L)":<24} 밝기 차이')
    for name, box in regions.items():
        (r, lr), (o, lo) = mean(real, box), mean(ours, box)
        fmt = lambda c, l: f'{int(c[0]):3d},{int(c[1]):3d},{int(c[2]):3d} ({int(l):3d})'
        print(f'{name:<12} {fmt(r, lr):<24} {fmt(o, lo):<24} {int(lo - lr):+d}')
    if len(sys.argv) > 3:
        side = lambda im: cv2.resize(im, (800, 450))
        cv2.imwrite(sys.argv[3], np.hstack([side(ours), side(real)]))   # 왼쪽 3D, 오른쪽 실사
        print('저장:', sys.argv[3])


if __name__ == '__main__':
    main()
