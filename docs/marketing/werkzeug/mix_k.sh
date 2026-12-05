set -e
V=/tmp/claude-0/voice1.mp3
WH="9.75 19.60 22.95 26.00 28.65"
POP="9.90 13.75 16.40 18.60 18.85 23.10 28.85 29.75"
DING="23.30 32.30"
inputs="-i /tmp/claude-0/tv/kunden_bild.mp4 -i $V -i audio/music.wav"
filters=""; labels=""; idx=3
for t in $WH; do d=$(python3 -c "print(int(max(0,($t-0.32))*1000))"); inputs="$inputs -i audio/whoosh.wav"; filters="$filters[$idx:a]adelay=$d|$d,volume=0.015[w$idx];"; labels="$labels[w$idx]"; idx=$((idx+1)); done
for t in $POP; do d=$(python3 -c "print(int($t*1000))"); inputs="$inputs -i audio/pop.wav"; filters="$filters[$idx:a]adelay=$d|$d,volume=0.03[w$idx];"; labels="$labels[w$idx]"; idx=$((idx+1)); done
for t in $DING; do d=$(python3 -c "print(int($t*1000))"); inputs="$inputs -i audio/ding.wav"; filters="$filters[$idx:a]adelay=$d|$d,volume=0.06[w$idx];"; labels="$labels[w$idx]"; idx=$((idx+1)); done
n=$((idx-3))
ffmpeg -y -loglevel error $inputs -filter_complex "\
[1:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=0|0,volume=1.0,asplit=2[voice][vsc];\
[2:a]volume=0.11[mus];\
[mus][vsc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=350[musd];\
${filters}${labels}amix=inputs=$n:normalize=0[fx];\
[voice][musd][fx]amix=inputs=3:normalize=0,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.0:LRA=11[aout]" \
-map 0:v -map "[aout]" -c:v libx264 -crf 22 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -shortest /tmp/claude-0/tv/BringMove-Kunden-Spot.mp4
echo ok
