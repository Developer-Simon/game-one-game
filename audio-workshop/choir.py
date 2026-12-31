# Rufe aus dem Saal (Gruppe crowdWish): viele Stimmen sprechen denselben Satz, leicht versetzt übereinander.
#   python choir.py say   (Umgebung gpu)  jede Stimme jeden Ruf: output/choir/<satz>-<stimme>.wav
#   python choir.py hear  (Umgebung sfx)  prüft, welche Aufnahmen man versteht: output/choir/check.json
#   python3 choir.py mix  (ohne Modell, braucht ffmpeg)  mischt die verständlichsten zu output/speech/<satz>.wav und der MP3 im Spiel
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import difflib, json, random, re, subprocess, sys
OUT, VOICES, GAME = ROOT + "/audio-workshop/output/choir", ROOT + "/audio-workshop/voices", ROOT + "/games/sendepause-deluxe/speech"
SEEDS = (7, 3, 11, 23, 31, 41)  # kurze Rufe misslingen oft, darum mehrere Anläufe, je Stimme zählt der verständlichste
CHOIR = ["crew1-froh", "crew2-froh", "crew3-froh", "crew4-froh", "guest", "passantin", "passant", "teen"]
LINES = {f"crowdWish-{n}": t for n, t in enumerate(json.load(open(GAME + "/lines.json"))["crowdWish"], 1)}
os.makedirs(OUT, exist_ok=True)

def say():
    import torch, soundfile as sf
    from qwen_tts import Qwen3TTSModel
    torch.backends.cudnn.enabled = False
    said = json.load(open(VOICES + "/texts.json"))
    model = Qwen3TTSModel.from_pretrained(ROOT + "/models/qwen3-tts-base", device_map="cuda:0", dtype=torch.float16)
    for v in CHOIR:
        prompt = model.create_voice_clone_prompt(ref_audio=f"{VOICES}/{v}.wav", ref_text=said[v])[0]
        for seed in SEEDS:
            torch.manual_seed(seed)
            wavs, rate = model.generate_voice_clone(text=list(LINES.values()), language=["German"] * len(LINES), voice_clone_prompt=[prompt] * len(LINES), max_new_tokens=45)
            for name, w in zip(LINES, wavs): sf.write(f"{OUT}/{name}-{v}-{seed}.wav", w, rate)
        print(v, flush=True)

def hear():
    import torch, torchaudio
    bundle = torchaudio.pipelines.VOXPOPULI_ASR_BASE_10K_DE
    model, labels = bundle.get_model().eval(), bundle.get_labels()
    norm = lambda s: re.sub(r"[^a-zäöü ]", "", s.lower()).strip()
    result = {}
    for name, text in LINES.items():
        for v, seed in ((v, seed) for v in CHOIR for seed in SEEDS):
            wav, rate = torchaudio.load(f"{OUT}/{name}-{v}-{seed}.wav")
            low = torchaudio.functional.resample(torch.nn.functional.pad(wav, (0, rate)), rate, 16000)
            with torch.no_grad(): p = model(low)[0][0]
            heard = norm("".join(labels[i] for i in torch.unique_consecutive(p.argmax(-1)) if i != 0).replace("|", " "))
            result[f"{name}-{v}-{seed}"] = round(difflib.SequenceMatcher(None, norm(text), heard).ratio(), 2)
    json.dump(result, open(OUT + "/check.json", "w"), indent=1)

def mix():
    score = json.load(open(OUT + "/check.json"))
    trim = "silenceremove=start_periods=1:start_threshold=-40dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"
    probe = lambda f: float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]))
    ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
    for name in LINES:
        random.seed(name)
        take = {v: max(SEEDS, key=lambda s: score[f"{name}-{v}-{s}"]) for v in CHOIR}
        best = sorted(CHOIR, key=lambda v: -score[f"{name}-{v}-{take[v]}"])[:6]
        cut = []
        for v in best:
            f = f"{OUT}/{name}-{v}-kurz.wav"; ff("-i", f"{OUT}/{name}-{v}-{take[v]}.wav", "-af", trim, f); cut.append(f)
        # alle auf dieselbe Länge ziehen, sonst verschmiert das Wort
        length = min(2.1, sorted(map(probe, cut))[len(cut) // 2])
        args, chain = [], []
        for i, f in enumerate(cut):
            args += ["-i", f]
            tempo = max(0.75, min(1.5, probe(f) / length))
            chain.append(f"[{i}]atempo={tempo:.3f},loudnorm=I=-20,aresample=24000,adelay={0 if i == 0 else random.randint(10, 90)},volume={1 if i == 0 else random.uniform(0.6, 0.9):.2f}[a{i}]")
        chain.append("".join(f"[a{i}]" for i in range(len(cut))) + f"amix=inputs={len(cut)}:normalize=0,highpass=f=110,aecho=0.8:0.8:37|79:0.18|0.09,afade=d=0.01")
        wav = f"{ROOT}/audio-workshop/output/speech/{name}.wav"
        ff(*args, "-filter_complex", ";".join(chain), "-ar", "24000", "-ac", "1", wav)
        mp3 = f"{GAME}/{name}.mp3"
        ff("-i", wav, "-af", "loudnorm=I=-17:TP=-1.5:LRA=7", "-ar", "24000", "-ac", "1", "-b:a", "56k", mp3)
        print(name, f"{probe(mp3):.2f}s", [(v, score[f"{name}-{v}-{take[v]}"]) for v in best])

{"say": say, "hear": hear, "mix": mix}[sys.argv[1]]()
