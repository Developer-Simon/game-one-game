#!/usr/bin/env bash
# Macht aus output/speech/*.wav gleich laute MP3s im Spiel und trägt die Zeiten der Fluchwörter ein (vorher: audio.sh check)
set -e
cd "$(dirname "$0")"; to=../games/sendepause-deluxe/speech; core=../core/voices/speech
# Pools of the core (wave, thumbs, …) go to core/voices/speech, all others to the game
corepools=" $(python3 -c 'import json,sys; print(" ".join(json.load(open(sys.argv[1]))))' "$core/lines.json") "
pack() { n=$(basename "$1" .wav); dir=$to; case "$corepools" in *" ${n%-*} "*) dir=$core ;; esac; trim="silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.12,afade=d=0.04,areverse,"; case $n in hostCurse*) trim= ;; esac  # hinten sanft ausklingen lassen
  ffmpeg -nostdin -loglevel error -y -i "$1" -af "${trim}loudnorm=I=-17:TP=-1.5:LRA=7" -ar 24000 -ac 1 -b:a 56k "$dir/$n.mp3"; }
export -f pack
export to core corepools
ls output/speech/*.wav | xargs -P 8 -I{} bash -c 'pack "$1"' _ {}
python3 - "$to/lines.json" <<'PY'
import json, sys
lines, check = json.load(open(sys.argv[1])), json.load(open("output/speech/check.json"))
for n, l in enumerate(lines["hostCurse"], 1): l.update({k: v for k, v in check.get(f"hostCurse-{n}", {}).items() if k in ("from", "to")})  # ohne neue Aufnahme bleiben die Zeiten
json.dump(lines, open(sys.argv[1], "w"), ensure_ascii=False, indent=2)
PY
# Länge jedes Redebeitrags im Interview, danach richtet sich der Sprecherwechsel in rules.js. Dazu die Länge der Pointen mit Requisite für punch.js
{ echo "// Erzeugt von audio-workshop/pack.sh: je Gespräch die Sekunden von Moderator, Gast, Moderator …"; echo "export const TALK = ["
  for d in 0 1 2; do row=; for f in hostTalk-$((d*4+1)) guest-$((d*3+1)) hostTalk-$((d*4+2)) guest-$((d*3+2)) hostTalk-$((d*4+3)) guest-$((d*3+3)) hostTalk-$((d*4+4)); do row+="$(LC_ALL=C printf %.1f "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$to/$f.mp3")"), "; done; echo "  [${row%, }],"; done; echo "];"
  echo "// Dasselbe für die Pointen mit Requisite"; row=
  for p in duck fish crown pineapple; do row+="$p: [$(for n in 1 2; do LC_ALL=C printf "%.1f " "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$to/$p-$n.mp3")"; done | sed 's/ $//; s/ /, /')], "; done; echo "export const PUNCH = { ${row%, } };"; } > "$to/talk.js"
du -sh "$to"
