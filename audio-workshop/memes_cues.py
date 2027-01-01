# Hört die nachgesprochenen Fassungen ab: meldet verpatzte Sätze und trägt die Zeitpunkte der Posen
# je Stimme in core/soundboard/clips/board.json ein. Braucht output/board16/*.wav (memes.sh).
import difflib, json, os, re, wave, numpy as np, torch
from transformers import pipeline
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOARD, WAVS = ROOT + "/core/soundboard/clips/board.json", ROOT + "/audio-workshop/output/board16"
# Je Zeitpunkt: (Wortanfang, wievielter Treffer, Versatz in Sekunden), Reihenfolge wie die cues in soundboard.js
ANCHORS = {
    "stop-it": [("get", 1, 0)], "nicht-so-gut-gelaufen": [("aber", 1, 0)],
    "habicht": [("habi", 2, 0), ("zwei", 1, 0)], "combi": [("mit", 1, 0), ("das", 1, 0)], "saui": [("leider", 1, 0)], "kaufland": [("pa", 1, 0)],
    "leck-mich-doch": [("der", 1, 0)], "wie-alt-bist-du": [("ich", 1, 0)], "hast-du-n-problem": [("noch", 1, -0.35), ("noch", 1, 0)],
    "forza": [("so", 1, 0)], "brotaufstrich": [("brot", 1, 0)], "knabemalz": [("knack", 1, 0), ("knall", 1, 0), ("knab", 1, 0)],
}
plain = lambda t: re.sub(r"[^a-zäöüß0-9]", "", t.lower())
asr = pipeline("automatic-speech-recognition", model="openai/whisper-large-v3-turbo", device=0, dtype=torch.float16)
lines = json.load(open(BOARD))
# Schon Abgehörtes bleibt stehen, damit ein abgebrochener Lauf weitermachen kann
DONE = f"{WAVS}/fertig.json"
done = json.load(open(DONE)) if os.path.exists(DONE) else []
lines["man"]["cues"] = [[0.25]] * 4  # memes.sh setzt diese Viertelsekunde Stille davor, zum Ausholen
for name, line in lines.items():
    if name in done:
        continue
    cues = []
    for n in range(1, 5):
        w = wave.open(f"{WAVS}/{name}-{n}.wav")
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        words = [(plain(c["text"]), c["timestamp"][0]) for c in asr({"raw": a, "sampling_rate": 16000}, return_timestamps="word",
                 generate_kwargs={"language": line.get("lang", "German").lower(), "task": "transcribe"})["chunks"]]
        said, want = "".join(t for t, _ in words), plain(line["text"])
        score, seconds = difflib.SequenceMatcher(None, said, want).ratio(), len(a) / 16000
        if score < 0.6 or seconds > len(line["text"]) / 8 + 2.5:
            print(f"PRÜFEN {name}-{n} {seconds:.1f} s {score:.2f} gehört: {' '.join(t for t, _ in words)}", flush=True)
        found = []
        for start, nth, shift in ANCHORS.get(name, []):
            hits = [t for word, t in words if word.startswith(start)]
            found.append(round(max(0, hits[nth - 1] + shift), 2) if len(hits) >= nth else None)
        cues.append(None if None in found or not found else found)
    if name in ANCHORS:
        line["cues"] = cues
        print(name, cues, flush=True)
    done.append(name)
    json.dump(lines, open(BOARD, "w"), ensure_ascii=False, indent=1)
    json.dump(done, open(DONE, "w"))
