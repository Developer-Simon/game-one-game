#!/usr/bin/env bash
# Erzeugt Stimmen und Geräusche mit den Modellen aus models/. Ergebnisse liegen in tonwerkstatt/ausgabe/.
#   tonwerkstatt/ton.sh speak moderator     tonwerkstatt/ton.sh sfx door crackle
# speak = Sätze aus lines.json, voices = Superfan, Publikum …, mimic = Niesen, Lachen, Gähnen, sfx = Geräusche, check = Sätze gegenhören.
# speak, voices und mimic rechnen auf der Grafikkarte (ROCm), CPU=1 davor schaltet das ab.
# Alles Nötige liegt in tonwerkstatt/umgebung/ (nicht im Git), auch das Podman-Image.
set -e
cd "$(dirname "$0")/.."
what=$1; shift
case $what in speak|voices|mimic) env=venv; [ -w /dev/kfd ] && [ -d tonwerkstatt/umgebung/gpu ] && [ -z "$CPU" ] && env=gpu ;; sfx|check) env=sfx ;; *) echo "speak, voices, mimic, check oder sfx?"; exit 1 ;; esac
mkdir -p tonwerkstatt/ausgabe/roh
# Ohne Podman (SELinux-Meldung bei podman): TON_PY=/pfad/zu/python ton.sh … nutzt diesen Interpreter direkt.
# Er braucht die Pakete (torch, torchaudio, soundfile, qwen_tts, safetensors, stable_audio_tools für sfx).
if [ -n "$TON_PY" ]; then
  export SEED TORCH_HOME="$PWD/tonwerkstatt/umgebung/torch" HF_HOME="$PWD/tonwerkstatt/umgebung/hf" HF_HUB_OFFLINE=1
  exec "$TON_PY" "$PWD/tonwerkstatt/$what.py" "$@"
fi
image=docker.io/library/python:3.12-slim
podman image exists $image || podman load -i tonwerkstatt/umgebung/python-3.12-slim.tar
[ $env = gpu ] && gpu="--device /dev/kfd --device /dev/dri/renderD128"
exec podman run --rm $gpu --network none --security-opt label=disable -v "$PWD/tonwerkstatt/umgebung":/ton -v "$PWD":/projekt \
  -e SEED -e TORCH_HOME=/ton/torch -e HF_HOME=/ton/hf -e HF_HUB_OFFLINE=1 $image "/ton/$env/bin/python" "/projekt/tonwerkstatt/$what.py" "$@"
