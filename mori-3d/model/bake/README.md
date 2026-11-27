# 가게 빛 굽기

가게 모델(`assets/models/shop.glb`)에 블렌더 Cycles로 간접광(벽·바닥에서 튕겨 퍼지는 빛)과 구석 그늘을 구워 웹에 붙인다. 웹은 실시간으로 직접 빛만 계산하고, 튕긴 빛은 구운 그림을 쓴다.

## 다시 굽기

```bash
"C:/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe" -b --python model/bake/bake.py -- assets/models/shop.glb <출력 폴더> 4096 512
```

출력 폴더에 생기는 것:
- `shop_lm.glb`: 원래 모델 + 두 번째 UV `LM`(웹에서는 `uv1`)
- `lm.png`: 간접광(최대값 99.5%로 나눠 0~1로 맞춘 뒤 sRGB로 저장)
- `ao.png`: 구석 그늘(0.6m 안의 가림)
- `lm.json`: 나눈 배율

웹에 넣을 때는 `shop_lm.glb`를 `assets/models/`에 그대로 두고, 두 PNG는 2048로 줄여 `shop_lm.webp`, `shop_ao.webp`로 저장한다.

## 조명

`bake.py`의 조명은 `store.js`의 조명 위치·색·세기를 옮긴 것이다(three.js 좌표 x, y, z → 블렌더 x, -z, y). 웹의 조명을 옮기거나 새로 달면 `bake.py`도 맞춰 고치고 다시 굽는다.

## 재질 색

벽에서 튕긴 빛의 색과 세기가 웹 화면과 맞도록, 굽는 동안에는 웹에서 입히는 재질 사진의 평균 색 × `store.js` SKIN의 tint를 바탕색으로 쓴다(`bake.py`의 ALB·PART). 웹의 재질(SKIN)을 바꾸면 이 색도 맞춰 고치고 다시 굽는다. 내보낼 때는 원래 재질로 되돌린다(웹이 재질 이름으로 사진을 찾음).

## 웹에서 세기 조절

`lm.json`의 배율(scale)이 바뀌면 `X.lmI`도 같은 비율로 바꾼다(2026-11-27: 0.066 → 0.041이라 2.0 → 1.25).


`store.js`의 `X.lmI`(구운 간접광 세기), `aoMapIntensity`(구석 그늘), 실내 `envMapIntensity`(0.2)와 `hemi`(0.3)를 함께 맞춘다.
