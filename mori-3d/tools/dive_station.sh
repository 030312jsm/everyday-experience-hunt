#!/bin/bash
# 2026-12-04 다이브 영상(img/journey/dive_<병>.mp4)의 첫 장면 만들기: 아트 반복 영상 첫 프레임 + 가운데 병(사이트와 같은 자리·크기·그림자)
# 1280x720 기준 병 상자 x 521~759, y 188~560 = journey.css .jjar(가운데, top 52%, 높이 = 33vh 폭의 470/300)와 같은 자리.
# 비네트·글 자리 어둠·역광은 넣지 않음(영상이 도는 동안 사이트도 그것들을 걷음)
# 쓰는 법(mori-3d 폴더에서): bash tools/dive_station.sh moss out/st_moss.png   (FFMPEG 환경 변수로 ffmpeg 경로를 바꿀 수 있음)
k=$1; out=$2; FF=${FFMPEG:-ffmpeg}
"$FF" -y -v error -i "img/journey/art_$k.mp4" -i "img/journey/jar_$k.webp" -filter_complex \
"[0]scale=1280:720:flags=lanczos,format=rgba[b];[1]format=rgba,scale=238:372:flags=lanczos,split[j][s];[s]colorchannelmixer=rr=0:gg=0:bb=0:aa=0.55,pad=398:532:80:80:color=black@0,gblur=sigma=20[sh];[b][sh]overlay=441:132[b2];[b2][j]overlay=521:188,format=rgb24" -frames:v 1 "$out"
