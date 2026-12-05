# mori-3d 확인 도구

3D 화면을 창 없이(헤드리스 Chrome) 찍고, 실사 레퍼런스(`img/store/*.webp`)와 숫자로 비교하는 도구예요.
감으로 밝기·색을 고치지 않고, 같은 장면을 찍어 영역별 숫자를 맞추는 데 씁니다.

## 필요한 것
- Node.js 20 이상 (WebSocket·fetch 내장)
- Google Chrome (못 찾으면 환경 변수 `CHROME`에 실행 파일 경로)
- Python 3 + `opencv-python`, `numpy` (`pip install opencv-python numpy`)
- 로컬 서버: 저장소 맨 위 폴더에서 `python -m http.server 8765 --bind 127.0.0.1`

## 쓰는 법 (모두 `mori-3d` 폴더에서)

### 단계별 촬영
```
node tools/shots.mjs "http://127.0.0.1:8765/mori-3d/app.html" out/front tools/flows/front.json
```
흐름 파일(`tools/flows/`)
- `hero.json` 첫 화면 · `front.json` 01 가게 앞 · `hall.json` 02 홀 · `shelf.json` 03 병 고르기와 04 기계 자리
- `steps.json` 화면 안내까지 켠 채 첫 화면부터 풍경 펼치기까지 한 번에
- 이름이 `…3d`인 사진은 글·버튼을 숨긴 3D만 찍은 것(실사와 비교용)

흐름 한 칸에 `"p": [x,y,z], "t": [x,y,z]`를 넣으면 그 카메라 자리에서 찍어요(장면 어디든 볼 때).

### 실사와 숫자 비교
```
python tools/measure.py front out/front/front3d.jpg out/front_side.jpg
```
장면: `front`·`hero`·`hall`·`shelf`·`seat`. 영역마다 실사와 3D의 평균 R,G,B와 밝기 차이를 보여 주고, 세 번째 인자를 주면 3D(왼쪽)와 실사(오른쪽)를 나란히 붙인 사진을 저장해요. 밝기 차이가 ±10 안이면 거의 같아요.

### 촉감 화면 터치 시험
```
node tools/touch.mjs wave out/wave            # 진짜 터치 이벤트로 바닥을 세 번 쓸기
node tools/touch.mjs cloud out/cloud --top    # '위에서 보기' 카메라 이동도 찍기
node tools/touch.mjs moss out/moss --mouse    # 마우스로 쓸어 비교
```
`c_mid_*.jpg`는 쓰는 도중, `d_after.jpg`는 쓴 뒤예요. 끝에 `no errors`가 나와야 해요.

### 다이브 영상 만들기·확인 (2026-12-04, 병 고른 뒤 촉감 공간으로 이어지는 영상)
```
bash tools/dive_station.sh moss out/st_moss.png                                              # 첫 장면: 아트 영상 첫 프레임 + 사이트 자리의 병
node tools/shots.mjs "http://127.0.0.1:8765/mori-3d/app.html?k=moss" out/land_moss tools/flows/land.json 1296 815   # 끝 장면: land3d.jpg
python tools/dive_jaralign.py out/st_moss.png img/journey/dive_moss.mp4                      # 영상 속 병 자리 → journey.js DIVE의 jar 값
```
`1296 815`는 1280×720 화면이 되는 창 크기예요. 만드는 순서 전체와 프롬프트는 `img/journey/README.md` C.

### 생성 영상 자리·속도·색 바로잡기 (2026-12-05)
seedance는 시작·끝 그림을 줘도 영상을 왼쪽 위로 약 11px, 0.975배로 옮겨 그려요. 앞뒤 장면과 붙이기 전에 재고 바로잡아요.
```
python tools/clip_align.py out/gate_end.png new.mp4 0        # 첫 프레임(-1이면 끝 프레임)이 기준 그림보다 얼마나 옮겨지고 커졌는지
python tools/clip_fix.py new.mp4 img/journey/t_moss.mp4 --ref0 out/gate_end.png --ref1 out/moss0.png --speed "0:1.5,0.5:1.2,1.45:2.4,2.35:1,3.2:5" --reverse-out img/journey/t_moss_r.mp4
python tools/clip_fix.py loop.mp4 img/journey/gate_loop.mp4 --ref0 out/gate_end.png --ref1 out/gate_end.png --const --match img/journey/t_gate.mp4:91 --pingpong --crf 20
```
- `--ref0`·`--ref1`: 첫·끝 프레임을 이 그림에 맞춤(사이는 선형). 반복 영상은 `--const`로 처음부터 끝까지 같은 보정.
- `--speed "원본초:배속,…"`: 구간마다 빠르게·느리게(0.15초에 걸쳐 바뀜). RIFE(`D:\ClaudeTools\rife`, 다른 곳이면 환경 변수 `RIFE`)로 4배 프레임을 만든 뒤 골라 씀. 첫·끝 프레임은 원본 그대로.
- `--match 영상:프레임`: 첫 프레임 색을 그 프레임에 맞춤. `--cut a:b`, `--pingpong`(앞→뒤로 이어 반복), `--reverse-out`(거꾸로 본).
- ffmpeg는 `D:\ClaudeTools\ffmpeg\bin\ffmpeg.exe`(다른 곳이면 환경 변수 `FFMPEG`). 색은 BT.709로 고정해 읽고 써서 밝기가 변하지 않아요.

## 주의
- Windows에서는 GPU(D3D11)로 그려요. 다른 환경은 Chrome 기본값.
- 헤드리스에서는 프레임이 느릴 때 해상도가 자동으로 낮아질 수 있어, 가끔 한 장이 흐리거나 반쯤 검게 찍혀요. 다시 찍으면 돼요.
- `out/` 같은 결과 폴더는 커밋하지 않아요(`.gitignore`).
