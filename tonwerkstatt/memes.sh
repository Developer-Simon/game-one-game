#!/usr/bin/env bash
# Macht aus ausgabe/board/*.wav (memes.py) gleich laute MP3s im Spiel und 16-kHz-Kopien für memes_cues.py
set -e
cd "$(dirname "$0")"; to=../spiele/sendepause-deluxe/speech
mkdir -p ausgabe/board16
for f in ausgabe/board/*.wav; do n=$(basename "$f" .wav)
  pad=; case $n in man-*) pad=",adelay=250,asetpts=N/SR/TB" ;; esac
  ffmpeg -nostdin -loglevel error -y -i "$f" -af "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.12,afade=d=0.04,areverse,loudnorm=I=-17:TP=-1.5:LRA=7$pad" -ar 24000 -ac 1 -b:a 56k "$to/board-$n.mp3"
  ffmpeg -nostdin -loglevel error -y -i "$to/board-$n.mp3" -ar 16000 -ac 1 "ausgabe/board16/$n.wav"
done
du -ch "$to"/board-*.mp3 | tail -1
