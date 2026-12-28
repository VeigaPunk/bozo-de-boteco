#!/usr/bin/env bash
# Turns a filmed take into a finished video: the frames from capture.mjs, the narration cut into sentences and
# laid on the scenes, the game's own sounds from sfx.mjs, and the music bed.
#   showcase/stage/mix.sh <take-dir> <pt|en> <sfx.wav> <out.mp4>
set -euo pipefail
take=$1 lang=$2 sfx=$3 out=$4
here=$(cd "$(dirname "$0")/.." && pwd)

# Where each sentence starts in the recording (seconds), then where the recording ends.
case $lang in
  pt) cuts=(0 5.32 7.64 12.00 15.92 19.32 25.32 31.16 35.00) ;;
  en) cuts=(0 4.84 7.38 11.02 14.94 18.38 23.02 28.52 32.20) ;;
  *) echo "language must be pt or en" >&2; exit 2 ;;
esac
# Where each sentence is heard in the video (milliseconds). Follows CUES in stage.js.
at=(300 5600 8000 14100 19900 23600 29800 35800)

graph="[1:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,asplit=8"
for i in 0 1 2 3 4 5 6 7; do graph+="[v$i]"; done
graph+=";"
mixin=""
for i in 0 1 2 3 4 5 6 7; do
  len=$(awk -v a="${cuts[$i]}" -v b="${cuts[$((i + 1))]}" 'BEGIN { printf "%.3f", b - a }')
  end=$(awk -v l="$len" 'BEGIN { printf "%.3f", l - 0.04 }')
  graph+="[v$i]atrim=${cuts[$i]}:${cuts[$((i + 1))]},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=$end:d=0.04,adelay=${at[$i]}:all=1[s$i];"
  mixin+="[s$i]"
done
graph+="[2:a]aresample=48000,volume=-3dB[fx];"
# The music lands its last chord at 38.7 s and rings out: from the top, it closes the video by itself.
graph+="[3:a]aresample=48000,volume=-15dB,afade=t=in:d=0.3,afade=t=out:st=39.4:d=0.6[m];"
graph+="${mixin}[fx][m]amix=inputs=10:normalize=0:duration=longest,alimiter=limit=0.89,apad,atrim=0:40[a]"

ffmpeg -v error -y -framerate 30 -start_number 1 -i "$take/frames/%06d.jpg" -i "$here/audio/voice-$lang.mp3" -i "$sfx" -i "$here/audio/music.mp3" \
  -filter_complex "$graph" -map 0:v -map '[a]' \
  -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:v libx264 -preset medium -crf 19 -r 30 -c:a aac -b:a 192k -ar 48000 -movflags +faststart -t 40 "$out"
