# mori-3d — 밤의 촉감 바 mori (웹 3D)

밤의 작은 가게 mori에 들어가 선반에서 병을 고르고, 둥근 카운터의 기계에 올리면, 병에 담긴 촉감의 풍경(파도·이끼·이불·구름·달그늘)이 펼쳐지고 손끝으로 만져 보는 three.js 웹 체험. HANDOVER 과제.

## 사용자와 말할 때
- **사용자에게 보이는 글은 전부 한국어.** 진행 안내 한 줄, 질문, 마무리까지 모두. 코드·파일 경로·명령어만 원문.
- 쉬운 말로, 무엇을 바꿨고 왜 그런지, 무엇은 확인 못 했는지를 짧게.

## 실행
- 저장소 맨 위 폴더에서 `python -m http.server 8765 --bind 127.0.0.1`
- 가게: `http://127.0.0.1:8765/mori-3d/app.html` (바깥 틀 `index.html`은 브금을 들고 안쪽에 app.html을 띄움)
- 촉감 바로 보기: `http://127.0.0.1:8765/mori-3d/?k=wave` (`wave` `moss` `blanket` `cloud` `pool`)
- 배포: `main`에 올라가면 Render가 바로 공개 사이트(https://everyday-experience-hunt.onrender.com/mori-3d/app.html)에 반영함. **main에 바로 올리지 말고 브랜치 + PR.**

## 파일 지도 (큰 파일이라 한 번에 한 사람이 한 파일만)
| 영역 | 파일 | 내용 |
|---|---|---|
| A 가게 3D | `store.js` | 가게 앞·홀·선반·병·기계·조명·카메라(`POSE`), 단계 진입(`enter`), 성능 조절(`govern`) |
| B 촉감 풍경 | `touch/touch.js`, `touch/touch.css`, `touch/sound/` | 촉감별 바닥 셰이더, 입자(`motes`, `MAT`, `GRAIN`, `RATE`/`BURST`), 소리, 평면도(`flyView`), 터치 |
| C 흐름 | `site.js`, `app.html`, `index.html`, `style.css` | 단계 진행, 장면 위 버튼(`anchor`), 병 바꾸기(바깥 틀의 `moriSwap`) |
| D 공간 여정 | `journey.js`, `journey.css`, `img/journey/` | 2026-12-04 홀 다음: 신비로운 공간 → 병 다섯을 하나씩 → 촉감 공간. 영상을 three.js 셰이더로 섞고 손 자리가 눌림, 스크롤·↓↑·쓸기로 이동. `?journey=0`이면 예전 3D 흐름. 영상 목록·프롬프트는 `img/journey/README.md` |
| 레퍼런스 | `img/store/*.webp` | Higgsfield로 만든 실사 장면: `hero` 첫 화면, `front` 가게 앞, `hall` 홀, `jar_*` 병 고르기, `seat_*` 기계 자리 |
| 도구 | `tools/` | 헤드리스 촬영·실사 숫자 비교·터치 시험 (`tools/README.md`) |
| 모델 | `model/` | Blender로 만든 가게·병(`shop_lm.glb` 등은 `assets/models/`), 빛 굽기 스크립트 |

## 작업 방식
- **실사 레퍼런스에 맞춘다.** 같은 장면을 `tools/shots.mjs`로 찍고 `tools/measure.py`로 영역별 밝기·색을 비교하며 고친다. 조명·명암을 상상으로 지어내지 않는다(한쪽으로 쏠린 램프 빛을 지어냈다가 틀린 적 있음).
- 카메라 자리를 실사에 맞출 때는 실사 사진의 모서리 몇 곳을 읽어 OpenCV `solvePnP`로 역산했다(`POSE.front`, `POSE.hero` 주석).
- 바꾼 뒤에는 **전후 사진**을 찍어 확인하고, PR에 실사와 나란히 붙인다.
- 각진 모델에 명암을 줄 때는 면 방향 대신 매끈한 방향(축에서 바깥)으로 계산해야 세로 줄이 안 생긴다.
- 성능: 그림자는 움직일 때만 다시 그림(`shadowMap.autoUpdate = false`, `shadowFrames`), 움직이지 않는 코드 물체는 재질별로 합침. 새 조명·그림자를 늘리기 전에 꼭 필요한지 본다.
- 멈춤(화면이 통째로 어는 것): 셰이더는 처음 그리는 순간 하나에 약 0.25초씩 기다리게 된다. 새 재질·조명 조합을 쓰기 전에 `renderer.compileAsync`로 뒤에서 준비하고, 다 될 때까지는 그리지 않는다(`store.js`의 `precompile`, `touch/touch.js`의 `warm`·`warmReady`). 조명을 켜고 끄거나 재질의 투명 여부가 바뀌면 다른 조합이 되므로 `warm`에 그 모습도 넣는다.

## 지켜야 할 것
- 주석은 한국어, 날짜와 이유를 함께(`// 2026-12-03 실사처럼 …`).
- **한 줄 끝 `//` 주석 뒤에 코드를 이어 붙이지 않는다.** 스크립트로 문자열을 바꿔 넣다가 주석 뒤에 코드가 붙어 통째로 실행되지 않은 일이 여러 번 있었다. 바꾼 뒤 `node --input-type=module --check < 파일`로 문법을 확인한다.
- 확정된 것은 건드리지 않음: 병 유리·내용물 명암(실사를 재서 맞춘 `jarShade`, 내용물 셰이더), 받침 원기둥(짙은 남색 무광).
- 소리: 실제 녹음만, CC0·Pixabay 라이선스만. 구름에 바람·잡음 소리 금지. 풍경 배경음은 없음. 새 소리는 후보를 먼저 들려주고 고른 뒤 넣는다. 출처는 `touch/sound/출처.md`에 적는다.
- 달그늘 물결은 낮고 빨리 잦아들게 맞춰 둠(2026-12-07 사용자: "물결 조금 과함"). 다시 키우지 않는다.
- 파도 입자는 꺼 둠(`RATE`·`BURST`의 1번이 0). 실제 모래처럼 맞춘 `MAT` 설정은 남아 있음.
- Higgsfield·Figma 등 유료 계정과 크레딧은 저장소 주인 것. 쓰지 않는다.
- 커밋하지 말 것: `model/sketchfab/`, `model/fab_src/`, `model/ui-refs/`, `model/tmp/`, 전후 비교 jpg, 촬영 결과 폴더(`.gitignore`).
- 커밋·푸시·PR은 사용자가 하라고 할 때만.
