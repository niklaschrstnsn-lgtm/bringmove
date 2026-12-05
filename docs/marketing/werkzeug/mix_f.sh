set -e
V=/tmp/claude-0/voice3.mp3
WH="10.15 19.80 21.70 24.75 27.20"
POP="10.30 13.20 14.35 15.25 18.30 21.85 23.30 27.35 27.75 28.30"
DING="1.80 28.60"
inputs="-i /tmp/claude-0/tv/fahrer_bild.mp4 -i $V -i audio/music.wav"
filters=""; labels=""; idx=3
for t in $WH; do d=$(python3 -c "print(int(max(0,($t-0.32))*1000))"); inputs="$inputs -i audio/whoosh.wav"; filters="$filters[$idx:a]adelay=$d|$d,volume=0.015[w$idx];"; labels="$labels[w$idx]"; idx=$((idx+1)); done
for t in $POP; do d=$(python3 -c "print(int($t*1000))"); inputs="$inputs -i audio/pop.wav"; filters="$filters[$idx:a]adelay=$d|$d,volume=0.03[w$idx];"; labels="$labels[w$idx]"; idx=$((idx+1)); done
for t in $DING; do d=$(python3 -c "print(int($t*1000))"); inputs="$inputs -i audio/ding.wav"; filters="$filters[$idx:a]adelay=$d|$d,volume=0.06[w$idx];"; labels="$labels[w$idx]"; idx=$((idx+1)); done
n=$((idx-3))
ffmpeg -y -loglevel error $inputs -filter_complex "\
[1:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=0|0,volume=0.35,asplit=2[voice][vsc];\
[2:a]volume=0.15[mus];\
[mus][vsc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=350[musd];\
${filters}${labels}amix=inputs=$n:normalize=0[fx];\
[voice][musd][fx]amix=inputs=3:normalize=0,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.0:LRA=11[aout]" \
-map 0:v -map "[aout]" -c:v libx264 -crf 22 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -shortest /tmp/claude-0/tv/BringMove-Fahrer-Spot.mp4
echo ok
