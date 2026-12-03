# Cycles 렌더에 사진기 느낌을 얹음: 가장자리 어둡게(렌즈), 아주 옅은 필름 입자. python post.py <입력.png> <출력>
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32) / 255; h, w = im.shape[:2]
y, x = np.mgrid[0:h, 0:w].astype(np.float32); d = ((x - w / 2) / (w * .62)) ** 2 + ((y - h / 2) / (h * .66)) ** 2
im *= (1 - .55 * np.clip(d - .25, 0, 1) ** 1.2)[..., None]
rng = np.random.default_rng(7); g = cv2.GaussianBlur(rng.standard_normal((h, w)).astype(np.float32), (0, 0), .7)[..., None]
im += g * .018 * (1 - np.abs(im.mean(2, keepdims=True) - .45) * 1.4).clip(.2, 1)
cv2.imwrite(sys.argv[2], (np.clip(im, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 92]); print('ok')
