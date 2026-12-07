# img/journey — 공간 여정 영상 (2026-12-04)

`journey.js`가 쓰는 파일. 홀(3D) → 신비로운 공간 → 병 다섯을 하나씩 → 고른 병의 촉감 공간(touch/).
2026-12-05 기준 모든 영상이 Higgsfield 결과다(`gate_loop.mp4`·`t_moss*.mp4`·담요 반복 영상은 12-05에 새로 만듦, 아래 D). 같은 이름으로 바꿔 끼우면 코드 수정 없이 반영된다(다이브는 병 자리 값 `jar`도 다시 잼, 아래 C).

## 파일과 지금 상태

| 파일 | 쓰는 곳 | 지금(임시) | 바꿀 것(Higgsfield) |
|---|---|---|---|
| `t_gate.mp4` | 홀 → 신비로운 공간 전환 | **완료(A2 2차, seedance_2_5 720p 5초)**: 시작 = 사이트의 3D 홀을 그대로 찍은 장면(`node tools/shots.mjs <url> <폴더> tools/flows/hall.json 1296 815` → 1280×720 `hall3d.jpg`), 끝 = `gate.webp`(SSIM 0.92). 가게가 어두워지고 둥근 카운터만 남았다가, 상판이 받침에서 떠올라 크림색 첫 겹이 되고 겹이 벌어지며 조형이 됨. 1차(홀 사진에서 시작)는 3D 홀과 구도가 달라 컷이 튀어서 바꿈 | — |
| `t_gate_r.mp4` | 되돌아가기 | **완료**: A2를 거꾸로. 2026-12-05부터는 속도를 다시 나눈 `t_gate.mp4`(3.8초)를 거꾸로(아래 D) | — |
| `gate_loop.mp4`, `gate.webp` | 신비로운 공간 반복 | **완료(2026-12-05, seedance_2_5 1080p 5초)**: 시작·끝 = `t_gate` 끝 장면. 윤곽은 그대로, 겹 사이만 아주 살짝 벌어지고 빛이 가장자리를 따라 지나감 → 자리·색을 `t_gate` 끝에 맞추고 앞→뒤로 이어 10초(아래 D). 예전 PoC(480p 늘린 것)는 첫 장면 윤곽이 달라 입장 영상 끝에서 툭 튀었음 | — |
| `t_moss.mp4`, `t_moss_r.mp4` | 첫 공간 ↔ 03 이끼 | **완료(2026-12-05, seedance_2_5 720p 5초 → 2.7초)**: 조형이 내려앉으며 겹이 펴져 이끼 능선이 됨. 첫 장면 = `gate_loop`, 끝 장면 = `art_moss` 첫 장면. `journey.js` `SCENES[1].in/out` | — |
| `art_<병>.mp4`, `art_<병>.webp` | 병 뒤 아트 영상 | **다섯 모두 완료(2026-12-04)**: 정지 장면 → seedance_2_5 1080p 5초(시작·끝 = 같은 정지 장면) → 반복으로 다듬음(아래 B). 임시본은 `temp-backup/journey/placeholder_art/` | — |
| `jar_<병>.webp` | 가운데 병 | `../store/jar_<병>.webp`에서 병만 오려 냄(rembg u2net). 유리 속에 원래 선반의 호박빛이 비치고, 라벨이 다섯 병 모두 'No. 07' | (선택) C0 |
| `dive_<병>.mp4` | 병 고른 뒤 촉감 공간으로 | **다섯 모두 완료(2026-12-04, seedance_2_5 720p 5초)**: 첫 장면 = 병 화면, 끝 장면 = 그 병 촉감 공간의 첫 화면(3D를 찍은 것). `journey.js` `DIVE`에 경로와 병 자리(`jar`). 영상이 없거나 줄인 움직임 모드면 예전 CSS(병이 다가오며 크림색으로 번짐 → 흰 막) | — |

병 이름: `moss`(03 이끼) `wave`(07 파도) `blanket`(09 이불) `cloud`(13 구름) `pool`(14 달그늘).
영상 규칙: 1280×720 이상 16:9, 24fps, 소리 없음. **전환 영상의 첫 장면 = 앞 화면, 끝 장면 = 다음 반복 영상의 첫 장면**(그래야 이음매 없이 바꿔 끼움). 반복 영상은 첫 장면과 끝 장면을 같게 하거나, 앞→뒤로 이어 붙여 돌린다.
넣은 뒤 할 일: 거꾸로 영상 `ffmpeg -i t_gate.mp4 -vf reverse -an t_gate_r.mp4`, 포스터 `ffmpeg -i art_moss.mp4 -frames:v 1 art_moss.webp`. 병 사이 전환 영상을 따로 만들면 `journey.js`의 `SCENES[n].in/out`에, 다이브 영상은 `DIVE`에 경로를 적는다.

## 공통 화풍(모든 프롬프트 끝에 붙임)
> deep espresso-brown background (#110c09), cream and champagne matte surfaces (#efe5d4), very fine dry grain, restrained warm amber edge light (#e2ad68), slow and calm motion, luxury fragrance-film CGI, abstract sculpture, no text, no logo, no people, no hands.
> avoid: slime, ordinary water, gel, blooming flower shapes, creature or body-like forms, heavy ornament.

## A. 신비로운 공간 (가장 먼저, 이것만으로 1차 저비용 시험)
- **A2 `t_gate.mp4` — 5초, 시작·끝 프레임 지정 영상**
  - 시작 프레임: `../store/hall.webp`(3D 홀은 이 사진에 맞춰 만듦). 끝 프레임: `gate.webp`(지금 PoC 첫 장면 → 반복 영상을 새로 만들지 않아도 바로 이어짐)
  - Prompt: *Slow forward glide over the round wooden counter of a small night shop. The walls of glowing jar niches dim and drift back into darkness, the warm lamp light condenses into a thin amber edge light, and the room dissolves into an endless espresso-dark space where a single layered cream sculpture floats, calm and weightless.* + 공통 화풍
- **A3 `gate_loop.mp4` — 5초 반복** (A2가 마음에 든 뒤에. A2 끝 장면을 시작·끝 프레임으로)
  - Prompt: *The layered cream sculpture hovers in the espresso-dark void, its thin layers breathing very slightly apart and back together; a faint amber light travels along the edges. Locked camera, seamless loop.* + 공통 화풍

## B. 병 뒤 아트 영상 5개 (병은 넣지 않음, 가운데는 병이 설 자리라 조금 비우고 어둡게)
2026-12-04 만드는 순서: ① 정지 장면을 이미지로(이끼는 Higgsfield gpt_image_2_6, 나머지는 GPT 이미지 생성 = Codex CLI `codex exec --skip-git-repo-check --ephemeral -s read-only -i <참조 이미지> "<프롬프트>" < /dev/null`, 결과는 `~/.codex/generated_images/`) — 참조로 이끼 정지 장면과 `gate.webp`를 붙여 재질·빛만 맞추고 형태는 병마다 다르게 ② 그 장면을 시작·끝 프레임으로 seedance_2_5 1080p 5초 ③ 끝 0.5초를 처음과 섞어 반복.
레퍼런스(친구들 자료 `MORI_Reference_Collection_Friends.pdf`): Atelier Cologne(향 노트 하나하나를 한 조각 체계의 부분으로), Shiseido Future Solution LX(어두운 여백, 가운데를 감싸는 절제된 밝은 곡면), Quest Pro 펼침(겹이 벌어지며 드러나는 깊이).
같은 조형 문법(감각의 형상)을 지키고 병마다 촉감 한 가지만 바꾼다. 각 5초, 반복용.
| 파일 | 촉감(가게 문구) | Prompt 앞부분 |
|---|---|---|
| `art_moss.mp4` | 서늘하고 촉촉한 표면, 누르면 부드럽게 되돌아오는 탄성 | *Cool, faintly damp matte layers with a dense velvety micro-pile, slowly pressed inward and springing back; deep moss-green shadows inside the folds* |
| `art_wave.mp4` | 따뜻한 모래알 사이로 천천히 스며드는 서늘한 물결 | *A warm sand-grain shell surface; a thin, cool translucent sheet slides over it and slowly withdraws, leaving a darker damp edge* |
| `art_blanket.mp4` | 남아 있는 온기와 손바닥을 천천히 덮는 부드러운 무게 | *Heavy soft woven cream folds settle down with gentle weight; a lingering warm amber glow stays in the hollows* |
| `art_cloud.mp4` | 손을 깊이 받아주다가 아주 느리게 밀어 올리는 폭신함 | *An untouched airy matte volume yields deeply in one spot and rises back very slowly; pale cream-white with faint cool-blue shadows* |
| `art_pool.mp4` | 차가운 비단 같은 표면 아래에서 낮게 번지는 파동 | *A cold, silk-smooth dark surface; low ripples spread slowly beneath it; moonlit blue-grey edge light* |
뒤에 붙임: *composition keeps the center calm and darker for a product placed in front, camera locked, seamless loop* + 공통 화풍

### 2026-12-04 실제로 만든 방법
- **정지 장면**: 이끼는 Higgsfield gpt_image_2_6. 나머지 넷은 GPT 이미지(Codex CLI, 위 명령)로 만들고 sol(gpt-6.2-sol, 추론 xhigh)에게 두 번 검토받음.
  - 1차 검토: "비어 보인다" → 공통 규칙. 한 재질을 세 깊이(앞 흐림·병 아래·먼 곳)로, 화면 약 60%는 어둡게, 병 뒤에 약한 호박빛, 왼쪽 아래 글 자리와 가운데 오른쪽은 조용하게. 사이트에는 모든 병 뒤에 CSS 역광(`journey.css .jjar::before`)을 더함.
  - 2차 검토: 파도·달그늘(v2) 유지, 담요(새틴처럼 매끈 → 굵은 직조 결)·구름(석고처럼 단단 → 반투명한 겹과 틈)은 sol 프롬프트로 다시 만듦(v3).
- **반복 영상**: seedance_2_5 1080p 5초, 시작·끝 = 같은 정지 장면, 카메라 고정.
  - 끝 장면이 처음과 거의 같으면(이끼·구름·달그늘): 끝 0.5초를 처음과 섞어 4.5초 반복. `[x]trim=0.5:5.042,setpts=PTS-STARTPTS[a];[y]trim=0:0.5,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=0.5:offset=4.0,fps=24`
  - 끝 장면이 처음과 다르면(파도: 유리 막이 사라짐, 담요): 앞→뒤로 이어 10초 반복. `[0]split[a][b];[b]reverse,trim=start_frame=1:end_frame=120,setpts=PTS-STARTPTS[r];[a][r]concat=n=2:v=1:a=0,fps=24`
  - 인코딩: `-c:v libx264 -crf 17 -preset slow -tune grain -pix_fmt yuv420p -movflags +faststart -an`(담요만 crf 20). 포스터는 첫 프레임 `.webp`.
- 움직임 프롬프트 공통 앞부분: *Five-second seamless loop, locked camera, no camera movement, fixed exposure and focus. Use the same supplied still at 0 and 5 seconds.* 그다음 병마다 촉감 한 가지(파도 = 유리 막이 모래 위로 미끄러졌다 물러남, 담요 = 무거운 주름이 손바닥을 덮듯 가라앉았다 돌아옴, 구름 = 겹이 다른 속도로 흐르고 가운데가 받아 주듯 내려갔다 더 느리게 올라옴, 달그늘 = 비단 아래로 낮은 물결 하나), 끝에 *The middle of the frame stays calm, empty and dark. Keep grain stable and bring all motion gently to rest at the seam.* + 공통 화풍.

## C. 선택
- **C0 병 사진 다시 만들기**: 지금 병 누끼는 유리 속에 선반 빛이 비치고 라벨 번호가 모두 07. 이미지 편집으로 `../store/jar_<병>.webp`의 같은 병을 *same jar, same cork and label, label number No. 03/07/09/13/14, isolated on pure black, soft top light*로 다시 만들면 깨끗해짐.
- **C `dive_<병>.mp4` 5초 ×5 — 2026-12-04 완료.** 끝을 크림색 면 대신 **촉감 공간 첫 화면**으로 바꿈(흰 막 없이 영상이 곧바로 만질 수 있는 풍경이 됨).
  1. 첫 장면: `bash tools/dive_station.sh <병> out/st_<병>.png` — 아트 반복 영상 첫 프레임 + 사이트와 같은 자리·크기·그림자의 병(1280×720, 병 상자 x 521~759, y 188~560). 비네트·글 자리 어둠·역광은 넣지 않음(영상이 도는 동안 사이트도 걷음).
  2. 끝 장면: `node tools/shots.mjs "http://127.0.0.1:8765/mori-3d/app.html?k=<병>" out/land_<병> tools/flows/land.json 1296 815` → 글·버튼을 숨긴 `land3d.jpg`.
  3. seedance_2_5, `omni_reference`, 위 두 장을 `start_image`·`end_image`로, 720p 5초, 소리 없음. 프롬프트 뼈대: *Five seconds, one continuous camera move, no cuts. Start exactly on the supplied first frame: <병과 아트 묘사>. Hold for a brief moment, then the camera glides forward and down toward <병 아래 재질>; the jar rises gently out of the top of the frame as the camera dives under it, its silhouette intact. <재질이 실제 풍경으로 커지는 길>. Ease to a stop exactly on the supplied last frame: <풍경>, the same framing, camera angle and lighting. Smooth, slow, cinematic, calm. No text, no people, no hands.* 병마다 길: 이끼 = 벨벳 이끼 결이 이끼 계단으로, 파도 = 유리 막과 모래가 만나는 반짝임을 따라 달빛 해변으로, 담요 = (2차) 길고 무거운 주름 하나를 따라 직조 결·잔털이 렌즈 바로 아래로 지나가다, 떠오르며 같은 결이 작아져 천 평원의 완만한 비탈·굽은 능선이 됨(*the fine weave stays faintly visible across the surface right to the end*, 금지: *no water, no shoreline, no waves, no sand, no dunes, no glossy or wet surfaces, no satin sheen*), 구름 = 증기 겹 사이 틈을 지나 구름바다 위로, 달그늘 = 퍼지는 물결 하나를 따라 달빛 물 위로.
  4. 넣기: `-c:v libx264 -crf 20 -preset slow -tune grain -pix_fmt yuv420p -movflags +faststart -an`으로 `dive_<병>.mp4`.
  5. 병 자리: 영상이 병을 몇 px 옮겨 다시 그림(다섯 모두 왼쪽 위로 약 11px, 97%). `python tools/dive_jaralign.py out/st_<병>.png img/journey/dive_<병>.mp4`가 출력하는 `jar: [x, y, 높이]`를 `journey.js` `DIVE`에 적으면, 바꿔 끼우는 0.3초 동안 화면 위 병이 영상 속 병 자리로 옮겨 겹침(이중 마개 잔상 없음).
  - 사이트 동작(`journey.js pick`): 병 화면 → 영상 첫 장면으로 0.3초 겹쳐 바꿈 → 영상은 캔버스 대신 `<video>`로 직접 띄움(뒤에서 촉감 공간을 준비하느라 메인 스레드가 막혀도 영상이 멈추지 않게) → 가장자리 어둠은 `.jvig`가 이어받아 영상 45~95% 동안 걷힘 → 영상이 끝나고 촉감 공간이 다 열리면(`mori-open`) 여정 화면을 0.8초에 걷고 글·버튼은 0.3초에 나타남. 어느 한쪽이 늦어도 30초 뒤엔 걷음(`site.js`).
  - 확인: 첫 장면 대 병 화면 평균 차이 7~15, 끝 장면 대 3D 7~13(255 기준). sol 3차 검토: 이끼·파도·구름·달그늘 유지, 담요는 중반에 직조 결이 옅어지고 도착 풍경이 물가처럼 보인다는 의견 → 담요만 다시 만듦(2차). 1차의 '모래 언덕' 같던 구간이 사라지고 직조 결이 평원까지 이어짐, 끝 장면 차이 7.5 → 6.4. sol 4차: 2차를 씀. 남은 약점은 끝 무렵이 조금 물가처럼 보이는 것인데, 이건 3D 담요 풍경(touch/) 자체의 모습이라 영상으로는 못 고침. 1차 영상은 저장소 밖 `temp-backup/journey/dive_v1/`.

## D. 2026-12-05 이음새 다듬기 (사용자 지적 + sol 5차 검토)
사용자: "이불 촉감이 숨 쉬는 것 같아 거부감", "연결부와 맨 처음 진입 애니메이션이 어색". 녹화(헤드리스 Chrome 화면 연속 캡처)로 프레임마다 화면 변화량을 재서 원인을 찾음.
- **생성 영상이 늘 조금 옮겨져 나옴**: seedance는 시작·끝 그림을 줘도 첫 프레임을 약 왼쪽 위로 11px, 0.975배로 그림(다이브 다섯·`t_gate`·이번 셋 모두). 앞뒤 장면과 붙일 때 이만큼 튀므로 `tools/clip_align.py`로 재고 `tools/clip_fix.py`로 바로잡음(첫·끝 프레임을 각각 기준 그림에 맞추고 사이는 선형으로).
  - `t_gate`는 앞 장면이 3D라 영상 대신 화면 쪽에서 맞춤: `journey.js GATE_FIX`(셰이더 `uCT`)로 첫 장면을 3D 자리에 겹쳐 놓고 1.2초에 걸쳐 풂. 되돌아갈 때(`t_gate_r`)는 끝 1.2초 동안 거꾸로 걸어 줌.
- **`t_gate.mp4` 속도 다시 나눔(5.0 → 3.8초)**: 원본은 어두워짐 1초 · 쉼 0.75초 · 변신 1.25초 · 느린 정리 2초라, 변신이 너무 빨리 지나가고 끝이 늘어졌음. `python tools/clip_fix.py <원본 5초> t_gate.mp4 --speed "0:1.2,1:2,1.75:.9,3:2.6,4:1.5,4.5:1" --reverse-out t_gate_r.mp4`(원본 초:배속, RIFE 4배로 사이 프레임). 첫·끝 프레임은 원본 그대로. **원본 5초는 저장소 밖 `temp-backup/journey/r5_before/t_gate.mp4`** — 다시 고칠 땐 지금 파일이 아니라 원본에서 시작할 것(두 번 줄어듦).
- **`gate_loop.mp4`**: Prompt *Five-second seamless loop, locked camera, no camera movement, fixed exposure and focus. Use the same supplied still at 0 and 5 seconds. The single layered cream sculpture floats in the espresso-dark void and keeps its exact silhouette, size, tilt, thickness and position the whole time. Only its thin stacked layers part by a hair's breadth and settle back together, and a faint warm amber light travels slowly along the layer edges from left to right. No unfolding, no fanning out, no swelling, no rotation, no new layers.* + 공통 화풍. `clip_fix.py dl.mp4 gate_loop.mp4 --ref0 gate_end.png --ref1 gate_end.png --const --match t_gate.mp4:91 --pingpong --crf 20`(`--match`: 생성본이 `t_gate` 끝보다 조금 푸르고 밝아 채널별로 맞춤). 포스터 `gate.webp` = 첫 프레임.
- **`art_blanket.mp4` 3차**: 2차는 큰 주름 전체가 약 3.5초 주기로 2.6px 오르내려 '몸이 들어 숨 쉬는' 것처럼 보였음(다른 병은 0.2~0.8px). 주름은 멈추고 빛만 움직이게 다시 만듦 → 세로 흔들림 0.09px. Prompt *… The heavy woven blanket is completely still: every fold, ridge and hollow keeps its exact shape and height the whole time; nothing rises, sinks, swells or breathes. Only the light moves: … a faint, soft band of warm amber light glides very slowly across the woven ribs from left to right … avoid: breathing, heaving, swelling, rising and falling folds, body shapes under fabric …*. 생성본 앞 2초엔 진한 호박빛 안개가, 끝 0.3초엔 빛이 툭 되돌아가는 구간이 있어 56~110 프레임만 앞→뒤로 이어 4.5초(`--cut 56:110 --pingpong`). 주름 자리는 2차와 3px 안으로 같아 `dive_blanket.mp4` 첫 장면과 그대로 이어짐. 2차는 `temp-backup/journey/r5_before/`.
- **`t_moss.mp4`(새 전환)**: 시작 = `t_gate` 끝 장면, 끝 = `art_moss` 첫 프레임. Prompt *Five seconds, one continuous shot, no cuts, locked camera. Start exactly on the supplied first frame … The sculpture slowly sinks toward the bottom of the frame while it levels out, flattens and stretches wider; its stacked cream layers fan gently apart into long, thin, curved bands that settle low across the frame as a shallow bowl-shaped crescent, and a cool olive-green velvet moss pile spreads softly over the upper bands …* `clip_fix.py dl.mp4 t_moss.mp4 --ref0 gate_end.png --ref1 moss0.png --speed "0:1.5,0.5:1.2,1.45:2.4,2.35:1,3.2:5" --reverse-out t_moss_r.mp4` → 2.7초, 양 끝 0px.
- 색: `clip_fix.py`는 읽기·쓰기 모두 ffmpeg로, BT.709 제한 범위 + `accurate_rnd`로 고정(OpenCV로 읽거나 swscale 기본값이면 왕복에 밝기가 1.6~2 내려앉음).
- 사이트 쪽(`journey.js`·`journey.css`·`site.js`): 가게에 들어올 때 입장 영상을 미리 받음(`prime`), 홀의 글·버튼만 0.15초에 내리고 가장자리 어둠은 유지, 3D 카메라를 먼저 0.3초에 영상 화각으로 맞춘 뒤 덮개 0.25초, 오른쪽 공간 목록은 첫 공간이 자리 잡은 뒤, 반복 영상으로 넘길 때 0.15초 겹침. 덮개가 올라오는 순간 0.13초 멈추던 것은 여정 화면 층이 처음 합성되는 비용이라, 페이지를 불러올 때 1초만 거의 투명하게 보이게(`.warm`) 해서 미리 치름(rAF 공백 130ms → 0). 병 교대는 나가는 병 0.4초·들어오는 병 0.8초를 겹치고 배경은 스크롤 방향으로 화면 높이 4%만큼 밀며 섞음(예전엔 병 없는 화면이 1초쯤 생김).
- sol 6차 검토: 이불 호흡감·입장 영상→첫 루프 점프는 해결, 나머지는 '나아졌지만 남음' → ① 다리 영상에서 크림 면이 화면 아래를 덮는 구간(원본 1.45~2.35초)을 2.4배로 줄이고(약 0.65 → 0.37초) 그 시간을 겹이 능선으로 펴지는 구간(2.35~3.2초, 1배)에 돌림 ② 병 교대: 나가는 병 0.48초, 처음엔 천천히 옅어지게(`cubic-bezier(.5,0,.9,.5)`, 들어오는 병이 30%에 닿는 0.37초에 54% 남음), 들어오는 병의 흐림은 0.3초에 걷음 ③ 입장 영상 첫 장면 유지 0.35 → 0.15초 ④ 첫 공간 글은 반복 영상으로 넘어가기 0.15초 전부터 0.25초에.
- 비용: 1080p 5초 80 ×2 + 720p 35 = 195크레딧(사용자 계정). 1080p 둘은 seedance 적립금으로 처리됨.

## 1차 시험의 성공 기준 (A2 한 개)
1. 첫 장면이 `hall.webp`와 같아 영상이 시작될 때 튀지 않는다.
2. 끝 장면이 `gate.webp`와 같아 반복 영상으로 넘어갈 때 이음매가 안 보인다.
3. 가게가 '녹아 흐르는 덩어리'가 아니라 어둠 속으로 물러나고, 그 자리에 조형이 떠오르는 것으로 읽힌다.
4. 글자·가짜 로고·사람·손이 생기지 않고, 에스프레소·크림·호박빛 팔레트를 벗어나지 않는다.
→ 통과하면 A3, B를 같은 방식으로. 안 되면 프롬프트를 고쳐 A2만 한 번 더.

## E. 2026-12-07 화질 보정 (사용자: "처음 들어갔을 때 이미지 화질이 깨져 보임")
- 원인: 선명한 3D 홀에서 1280×720 전환 영상(`t_gate`·`t_moss`·`dive_*`)으로 넘어가며 화면이 흐려지고, 병 그림(300×470)도 화면에서 1.2~2.4배로 늘어남.
- `journey.js` 셰이더: 영상이 화면에서 늘어난 배율만큼만 윤곽을 살림(`tap`, `sharp`: 1배면 0, 720p를 1080 화면에 띄우면 약 0.9) + 화면 화소 크기의 고운 입자 0.022(가게 3D의 필름 입자와 같은 세기, 어두운 면의 압축 띠를 가림).
- `jar_<병>.webp`: 300×470 → 600×940(Lanczos 2배 + 약한 언샤프, webp 90). 화면에 놓이는 자리·크기는 CSS가 정해 그대로. 원본은 git 기록(4ffc2c7).
- 다이브 영상은 `<video>`로 직접 띄워 셰이더 보정이 걸리지 않음. 제대로 고치려면 720p 영상들을 1080p로 다시 만들어야 함(Higgsfield 크레딧 필요, 사용자 승인 전에는 하지 않음).
