# Spricht den Ersatzton fürs Soundboard mit den vier Crew-Stimmen: core/soundboard/clips/board.json → output/board/<id>-<n>.wav
# Vorbild sind voices/crew<n>-<mood>.wav. Neu sprechen: Datei löschen, SEED ändern.
import json, os, time, torch, soundfile as sf
from qwen_tts import Qwen3TTSModel
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GPU = torch.cuda.is_available() and "cuda:0"
torch.backends.cudnn.enabled = False  # sonst übersetzt ROCm für jede Satzlänge minutenlang neue Rechenkerne
OUT, VOICES = ROOT + "/audio-workshop/output/board", ROOT + "/audio-workshop/voices"
os.makedirs(OUT, exist_ok=True)
lines, said = json.load(open(ROOT + "/core/soundboard/clips/board.json")), json.load(open(f"{VOICES}/texts.json"))
jobs = [(f"{i}-{n}", l["text"], l.get("lang", "German"), f"crew{n}-{l['mood']}") for i, l in lines.items() for n in range(1, 5)]
jobs = sorted((j for j in jobs if not os.path.exists(f"{OUT}/{j[0]}.wav")), key=lambda j: len(j[1]))
torch.manual_seed(int(os.environ.get("SEED", 7)))
model = jobs and Qwen3TTSModel.from_pretrained(ROOT + "/models/qwen3-tts-base", device_map=GPU or "cpu", dtype=torch.float16 if GPU else torch.float32)
voice = jobs and {k: model.create_voice_clone_prompt(ref_audio=f"{VOICES}/{k}.wav", ref_text=t)[0] for k, t in said.items()}
for i in range(0, len(jobs), 6):
    part, t = jobs[i:i + 6], time.time()
    longest = max(len(j[1]) for j in part) / 8 + 2  # Sekunden, das Modell hört manchmal nicht auf
    wavs, rate = model.generate_voice_clone(text=[j[1] for j in part], language=[j[2] for j in part], voice_clone_prompt=[voice.get(j[3]) or voice[j[3].replace("genervt", "schreck")] for j in part], max_new_tokens=int(longest * 12.5))
    for (name, *_), w in zip(part, wavs): sf.write(f"{OUT}/{name}.wav", w, rate)
    print(f"{i + len(part)}/{len(jobs)} nach {time.time() - t:.0f} s", flush=True)
