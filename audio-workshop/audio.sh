#!/usr/bin/env bash
# Erzeugt Stimmen und Geräusche mit den Modellen aus models/. Ergebnisse liegen in audio-workshop/output/.
#   audio-workshop/audio.sh speak moderator     audio-workshop/audio.sh sfx door crackle
# speak = Sätze aus lines.json, voices = Superfan, Publikum …, mimic = Niesen, Lachen, Gähnen, sfx = Geräusche, check = Sätze gegenhören.
# speak, voices und mimic rechnen auf der Grafikkarte (ROCm), CPU=1 davor schaltet das ab.
# Alles Nötige liegt in audio-workshop/env/ (nicht im Git), auch das Podman-Image.
set -e
cd "$(dirname "$0")/.."
what=$1; shift
case $what in speak|voices|mimic) env=venv; [ -w /dev/kfd ] && [ -d audio-workshop/env/gpu ] && [ -z "$CPU" ] && env=gpu ;; sfx|check) env=sfx ;; *) echo "speak, voices, mimic, check oder sfx?"; exit 1 ;; esac
mkdir -p audio-workshop/output/raw
# Ohne Podman (SELinux-Meldung bei podman): TON_PY=/pfad/zu/python audio.sh … nutzt diesen Interpreter direkt.
# Er braucht die Pakete (torch, torchaudio, soundfile, qwen_tts, safetensors, stable_audio_tools für sfx).
if [ -n "$TON_PY" ]; then
  export SEED TORCH_HOME="$PWD/audio-workshop/env/torch" HF_HOME="$PWD/audio-workshop/env/hf" HF_HUB_OFFLINE=1
  exec "$TON_PY" "$PWD/audio-workshop/$what.py" "$@"
fi
image=docker.io/library/python:3.12-slim
podman image exists $image || podman load -i audio-workshop/env/python-3.12-slim.tar
[ $env = gpu ] && gpu="--device /dev/kfd --device /dev/dri/renderD128"
exec podman run --init --rm $gpu --network none --security-opt label=disable -v "$PWD/audio-workshop/env":/ton -v "$PWD":/projekt \
  -e SEED -e TORCH_HOME=/ton/torch -e HF_HOME=/ton/hf -e HF_HUB_OFFLINE=1 $image "/ton/$env/bin/python" "/projekt/audio-workshop/$what.py" "$@"
