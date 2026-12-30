# Niesen, Lachen und Gähnen mit dem Base-Modell: python mimic.py [klang ...]  →  ausgabe/sfx_<klang>_<n>.wav
# Die Spielweise kommt aus den Einzelstimmen von voices.py (ausgabe/roh/<klang>_<k>.wav), die Stimme aus stimmen/. SEED ändern = neue Fassungen.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # /projekt im Container, Repo-Wurzel auf dem Host
import copy, glob, json, random, re, sys, torch, torchaudio, soundfile as sf
from qwen_tts import Qwen3TTSModel
torch.backends.cudnn.enabled = False
GPU = torch.cuda.is_available() and "cuda:0"
OUT, VOICES, seed = ROOT + "/tonwerkstatt/ausgabe", ROOT + "/tonwerkstatt/stimmen", int(os.environ.get("SEED", 1))
CAST = ["crew1", "crew2", "crew3", "crew4", "guest", None, None, None]  # None = die Stimme der Vorlage selbst
# Klang: (was die Vorlagen reihum sagen, neue Texte, Stimmen, Sekunden höchstens, Leute je Mischung, Versatz in Sekunden)
SOUNDS = {
    "sneeze": (["Ha-tschi!", "Hapschi!", "Aaa-tschuh!", "Hatschi! Tschi!", "Ha-ha-haptschi!", "Tschuh!"], ["Haaa-tschi!", "Hatschuuu!", "Ha-ha-hatschi!", "Haptschi!"], ["host"], 2.2, 1, 0),
    "inhale": (["Ah... ah... aah...", "Hah... haah... haaah...", "Ooh... oooh... aaah!", "Ih... ih... iiih...", "Haaa... aaaah...", "Ah! Ah! Aaah!"], ["Ha... haa... haaah...", "Ah... aah... aaah!", "Hah... hah... haaa..."], ["host"], 1.8, 1, 0),
    "laugh": (["Hahahahaha!", "Hihihihi!", "Hahaha, ha, haha!", "Hohoho, hahaha!"], ["Hahahahaha!", "Hihihihihi!", "Hahaha, haha, hahaha!", "Hohohoho, haha!"], CAST, 3.2, 8, 0.4),
    "yawn": (["Uuuaaaah...", "Haaaaah... hmm.", "Uaaah... ist das langweilig.", "Aaaaah... pfff."], ["Uuuaaaaah...", "Haaaaaah...", "Uaaaaah... hmm.", "Aaaaaah..."], CAST, 2.8, 3, 0.8),
}
random.seed(seed); torch.manual_seed(seed); torch.set_num_threads(10)
model = Qwen3TTSModel.from_pretrained(ROOT + "/models/qwen3-tts-base", device_map=GPU or "cpu", dtype=torch.float16 if GPU else torch.float32)

def trim(w, rate, most):
    d = torch.tensor(w).float(); d = d / d.abs().max().clamp(min=1e-6); loud = (d.abs() > 0.03).nonzero()
    d = d[max(0, loud[0] - rate // 100):loud[-1] + rate // 12][:int(most * rate)].clone(); f = min(len(d), rate // 12)
    d[-f:] *= torch.linspace(1, 0, f)
    return d

def save(name, d, rate):
    n = max([int(re.search(r"_(\d+)\.wav$", f)[1]) for f in glob.glob(f"{OUT}/sfx_{name}_*.wav")], default=0) + 1
    sf.write(f"{OUT}/sfx_{name}_{n}.wav", (d / d.abs().max() * 0.9).numpy(), rate)

for name in sys.argv[1:] or SOUNDS:
    said, texts, cast, most, count, spread = SOUNDS[name]
    styles, jobs = sorted(glob.glob(f"{OUT}/roh/{name}_?.wav")), []
    for i in range(24):
        k = i % len(styles); ref = model.create_voice_clone_prompt(ref_audio=styles[k], ref_text=said[k % len(said)])[0]
        who = cast[(i + i // len(styles)) % len(cast)]
        if who == "host" and i % 2: ref = model.create_voice_clone_prompt(ref_audio=f"{VOICES}/host.wav", ref_text=json.load(open(f"{VOICES}/texte.json"))["host"])[0]  # jeder zweite in seiner eigenen Sprechweise
        elif who: ref = copy.copy(ref); ref.ref_spk_embedding = model.create_voice_clone_prompt(ref_audio=f"{VOICES}/{who}.wav", x_vector_only_mode=True)[0].ref_spk_embedding
        jobs.append((texts[(i + i // len(texts)) % len(texts)], ref))
    wavs, rate = model.generate_voice_clone(text=[t for t, _ in jobs], language=["German"] * 24, voice_clone_prompt=[r for _, r in jobs], max_new_tokens=int((most + 1) * 12.5))
    voices = [trim(w, rate, most) for w in wavs]
    if count == 1:
        for v in voices: save(name, v, rate)
        continue
    voices = [v for v in voices if len(v) > most * rate * 0.35]
    print(name, len(voices), "brauchbare Einzelstimmen", flush=True)
    for _ in range(6):  # jeder etwas anders hoch, laut und spät, einer beginnt sofort
        crew = [torchaudio.functional.resample(v, 100, random.randint(94, 106)) * random.uniform(0.5, 1) / v.pow(2).mean().sqrt() for v in random.sample(voices, count)]
        at = [0] + [int(random.uniform(0, spread) * rate) for _ in crew[1:]]
        mix = torch.zeros(max(a + len(v) for a, v in zip(at, crew)))
        for a, v in zip(at, crew): mix[a:a + len(v)] += v
        save(name, mix, rate)
