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

## 주의
- Windows에서는 GPU(D3D11)로 그려요. 다른 환경은 Chrome 기본값.
- 헤드리스에서는 프레임이 느릴 때 해상도가 자동으로 낮아질 수 있어, 가끔 한 장이 흐리거나 반쯤 검게 찍혀요. 다시 찍으면 돼요.
- `out/` 같은 결과 폴더는 커밋하지 않아요(`.gitignore`).
