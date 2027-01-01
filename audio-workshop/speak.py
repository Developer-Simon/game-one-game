# Spricht alle fehlenden Sätze aus speech/lines.json mit festen Stimmen: output/speech/<gruppe>-<n>.wav
# Vorbild sind voices/*.wav, was darin gesagt wird, steht in voices/texts.json. Neu sprechen: MP3 im Spiel und wav löschen, SEED ändern.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # /projekt im Container, Repo-Wurzel auf dem Host
import json, os, sys, time, torch, soundfile as sf
from qwen_tts import Qwen3TTSModel
GPU = torch.cuda.is_available() and "cuda:0"
torch.backends.cudnn.enabled = False  # sonst übersetzt ROCm für jede Satzlänge minutenlang neue Rechenkerne

OUT, VOICES = ROOT + "/audio-workshop/output/speech", ROOT + "/audio-workshop/voices"
CREW = dict(wave="froh", thumbs="froh", bow="froh", offer="froh", facepalm="genervt", help="schreck", push="schreck")  # reihum von den vier Crew-Stimmen, je mit passendem Vorbild (ohne eigenes "genervt" gilt "schreck")
os.makedirs(OUT, exist_ok=True)
lines, said = {**json.load(open(ROOT + "/core/voices/speech/lines.json")), **json.load(open(ROOT + "/games/sendepause-deluxe/speech/lines.json"))}, json.load(open(f"{VOICES}/texts.json"))
jobs = [(f"{pool}-{n}", l["text"] if isinstance(l, dict) else l, "guest" if pool in ("guest", "askLady") else f"crew{(n - 1) % 4 + 1}" if pool == "ask" else "werbung" if pool.startswith("clip") else ("passantin", "passant", "teen")[(n - 1) // 3] if pool == "street" else f"crew{(n - 1) % 4 + 1}-{CREW[pool]}" if pool in CREW else "host") for pool, all in lines.items() for n, l in enumerate(all, 1) if pool != "crowdWish"]  # die Rufe aus dem Saal macht choir.py
done = lambda n: os.path.exists(f"{OUT}/{n}.wav") or os.path.exists(f"{ROOT}/core/voices/speech/{n}.mp3") or os.path.exists(f"{ROOT}/games/sendepause-deluxe/speech/{n}.mp3")  # was schon im Spiel ist, bleibt
jobs = [j for j in jobs if not done(j[0]) and (len(sys.argv) < 2 or j[0] in sys.argv[1:] or j[0].split("-")[0] in sys.argv[1:])]
jobs.sort(key=lambda j: len(j[1]))  # ähnlich lange zusammen, das spart Rechenzeit
torch.set_num_threads(12); torch.manual_seed(int(os.environ.get("SEED", 7)))
model = Qwen3TTSModel.from_pretrained(ROOT + "/models/qwen3-tts-base", device_map=GPU or "cpu", dtype=torch.float16 if GPU else torch.float32)
voice = {k: model.create_voice_clone_prompt(ref_audio=f"{VOICES}/{k}.wav", ref_text=t)[0] for k, t in said.items()}
for i in range(0, len(jobs), 6):
    part, t = jobs[i:i + 6], time.time()
    longest = max(len(j[1]) for j in part) / 8 + 2  # Sekunden, das Modell hört manchmal nicht auf
    wavs, rate = model.generate_voice_clone(text=[j[1] for j in part], language=["German"] * len(part), voice_clone_prompt=[voice.get(j[2]) or voice[j[2].replace("genervt", "schreck")] for j in part], max_new_tokens=int(longest * 12.5))
    for (name, _, _), w in zip(part, wavs): sf.write(f"{OUT}/{name}.wav", w, rate)
    print(f"{i + len(part)}/{len(jobs)}: {sum(map(len, wavs)) / rate:.0f} s Ton in {time.time() - t:.0f} s", flush=True)
