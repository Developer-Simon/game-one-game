# Geräusche, die aus einem Mund kommen, spricht Qwen: python voices.py [klang ...]  →  ausgabe/sfx_<klang>_<n>.wav
# Einzelne Stimmen liegen in ausgabe/roh/ und werden wiederverwendet. Zum Neusprechen dort löschen, SEED ändern.
# SOLO: jede Zeile ein Vorschlag. CROWD: alle Zeilen sind einzelne Leute, daraus entstehen je vier gemischte Vorschläge.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # /projekt im Container, Repo-Wurzel auf dem Host
import glob, os, random, re, sys, time, torch, torchaudio, soundfile as sf
from qwen_tts import Qwen3TTSModel
GPU = torch.cuda.is_available() and "cuda:0"
torch.backends.cudnn.enabled = False  # sonst übersetzt ROCm für jede Satzlänge minutenlang neue Rechenkerne

HOST = "A sleazy German TV game show host, male, mid-fifties, sonorous warm baritone. "
FAN = "An overexcited German fan girl, nineteen, meets her idol. High bright voice, squeaky with joy, loud, breathless, but every word clearly pronounced. Native German speaker."
WHO = ["A cheerful young German man", "A cheerful young German woman", "A deep-voiced older German man", "An energetic German teenage girl", "An older German lady", "A hoarse middle-aged German man", "A bright-voiced German woman in her forties", "A nasal young German man"]
SOLO = {
    "inhale": [(t, w + " with a tickling nose, just before a sneeze. Trembling, gasping breaths in, each higher than the last. Realistic, no spoken words.") for t, w in (("Ah... ah... aah...", "A middle-aged man"), ("Hah... haah... haaah...", "A deep-voiced man"), ("Ooh... oooh... aaah!", "A theatrical TV host"), ("Ih... ih... iiih...", "A nervous man"), ("Haaa... aaaah...", "An old man"), ("Ah! Ah! Aaah!", "A comedian"))],
    "sneeze": [(t, w + " sneezes for real, sudden, explosive, wet, uncontrolled. A real sneeze, not a spoken word.") for t, w in (("Ha-tschi!", "A deep-voiced man"), ("Hapschi!", "A middle-aged man"), ("Aaa-tschuh!", "A theatrical TV host"), ("Hatschi! Tschi!", "A nervous man"), ("Ha-ha-haptschi!", "An old man"), ("Tschuh!", "A comedian"))],
    "squeal": [(t, FAN) for t in ("Iiiih! Er ist es wirklich!", "Ich liebe dich!", "Ein Autogramm! Bitte, bitte!", "Heirate mich!", "Oh mein Gott, oh mein Gott!", "Nur eine Locke! Nur eine!", "Ich hab alle Folgen gesehen!", "Aaah! Er hat mich angeguckt!", "Ich hab dein Gesicht auf meiner Bettwäsche!", "Mama, ich bin im Fernsehen!")],
    "quack": [(t, "A cartoon duck, squeaky nasal quacking voice, very short, comical.") for t in ("Quak!", "Näk näk!", "Quak quak!", "Nääk!")],
}
CROWD = {  # Klang: (Texte reihum, Spielweise, Leute je Mischung, Versatz in Sekunden)
    "laugh": (["Hahahahaha!", "Hihihihi!", "Hahaha, ha, haha!", "Hohoho, hahaha!"], "laughs naturally and warmly at a good joke, giggling and chuckling, no words", 7, 0.35),
    "gasp": (["Oh!", "Huch!", "Ooooh!", "Oh nein!"], "is shocked and startled, gasps", 7, 0.08),
    "cheer": (["Juhuuu!", "Wuhuuu!", "Jaaaa!", "Bravo!"], "cheers and yells enthusiastically in an audience, loud", 8, 0.4),
    "murmur": (["Rhabarber, Rhabarber, ich glaube, der weiß das gar nicht.", "Hast du das gerade gesehen? Das war doch nicht geplant.", "Ich habe ja gesagt, wir hätten zu Hause bleiben sollen.", "Wann gibt es denn hier eigentlich etwas zu essen?"], "whispers quietly to the person next to them, very soft and low", 5, 0.8),
    "snore": (["Chhhhrrrr... hhhhh...", "Rrrrrchhh... schhhh...", "Chrr... chrr... pfffff...", "Hhhhrrrrr... mmmh..."], "snores in deep sleep, throaty rattling breath in, long soft breath out, realistic, no spoken words", 1, 0),
    "yawn": (["Uuuaaaah...", "Haaaaah... hmm.", "Uaaah... ist das langweilig.", "Aaaaah... pfff."], "is very sleepy and yawns loudly and long, bored, slow, breathy", 2, 0.7),
    "relief": (["Aaaah!", "Aaah, na endlich!", "Aaaah!", "Hurra!"], "is relieved and happy because the lights are back on", 7, 0.15),
    "shout": (["Sendepause!"], "shouts loudly and happily like a team chant, one word", 6, 0.06),
}
# Vorbilder für die Crew-Stimmen, von Hand nach stimmen/crew<n>.wav kopiert, damit spricht speak.py die Emotes
SOLO["crew"] = [("Hallo zusammen! Ich bin heute in der Crew dabei, und ich habe richtig Lust auf die Sendung.", w + ", relaxed and in a good mood, a bit cheeky. Native German speaker, clean studio recording.") for w in (WHO[2], WHO[1], WHO[7], "A mature German woman, low-pitched husky female voice, warm contralto, confident and cheeky")]
LONGEST = {"inhale": 1.8, "sneeze": 2.2, "quack": 1, "laugh": 3, "gasp": 1.2, "cheer": 2.8, "murmur": 4, "snore": 3.5, "yawn": 2.8, "relief": 1.8}  # Sekunden, das Modell hört manchmal nicht auf
OUT = ROOT + "/tonwerkstatt/ausgabe"
names = sys.argv[1:] or [n for n in [*SOLO, *CROWD] if n != "crew"]
jobs = [(n, k, t, how) for n in names for k, (t, how) in enumerate(SOLO.get(n) or [(CROWD[n][0][i % len(CROWD[n][0])], f"{w} {CROWD[n][1]}. Native German speaker.") for i, w in enumerate(WHO)])]
jobs.sort(key=lambda j: len(j[2]))  # ähnlich lange zusammen, das spart Rechenzeit
random.seed(5); torch.set_num_threads(10); torch.manual_seed(int(os.environ.get("SEED", 11)))
todo, t0 = [j for j in jobs if not os.path.exists(f"{OUT}/roh/{j[0]}_{j[1]}.wav")], time.time()
model = todo and Qwen3TTSModel.from_pretrained(ROOT + "/models/qwen3-tts-voicedesign", device_map=GPU or "cpu", dtype=torch.float16 if GPU else torch.float32)

def trim(w, rate, most):
    d = torch.tensor(w).float(); d = d / d.abs().max().clamp(min=1e-6); loud = (d.abs() > 0.04).nonzero()
    d = d[max(0, loud[0] - rate // 100):loud[-1] + rate // 12][:int(most * rate)].clone(); f = min(len(d), rate // 20)
    d[-f:] *= torch.linspace(1, 0, f)
    return d

def save(name, d, rate):
    n = max([int(re.search(r"_(\d+)\.wav$", f)[1]) for f in glob.glob(f"{OUT}/sfx_{name}_*.wav")], default=0) + 1
    sf.write(f"{OUT}/sfx_{name}_{n}.wav", (d / d.abs().max() * 0.9).numpy(), rate)

for i in range(0, len(todo), 8):
    part = todo[i:i + 8]
    wavs, rate = model.generate_voice_design(text=[j[2] for j in part], language=["German"] * len(part), instruct=[j[3] for j in part], max_new_tokens=120 if "crew" in names else 75)  # höchstens 6 s
    for (n, k, _, _), w in zip(part, wavs): sf.write(f"{OUT}/roh/{n}_{k}.wav", w, rate)
    print(f"{i + len(part)}/{len(todo)} nach {time.time() - t0:.0f} s:", ", ".join(f"{j[0]}{j[1]} {len(w) / rate:.1f}s" for j, w in zip(part, wavs)), flush=True)
for n in names:
    voices = []
    for k in sorted(j[1] for j in jobs if j[0] == n): w, rate = sf.read(f"{OUT}/roh/{n}_{k}.wav", dtype="float32"); voices.append(trim(w, rate, LONGEST.get(n, 6)))
    if n in SOLO:
        for v in voices: save(n, v, rate)
        continue
    _, _, count, spread = CROWD[n]
    for _ in range(4):
        # Jeder etwas anders hoch, laut und spät, einer beginnt sofort
        cast = [torchaudio.functional.resample(v, 100, random.randint(94, 106)) * random.uniform(0.5, 1) / v.pow(2).mean().sqrt() for v in random.sample(voices, count)]
        at = [0] + [int(random.uniform(0, spread) * rate) for _ in cast[1:]]
        mix = torch.zeros(max(a + len(v) for a, v in zip(at, cast)))
        for a, v in zip(at, cast): mix[a:a + len(v)] += v
        if n == "relief":  # Strom ist wieder da: der Hebel klackt, dann freut sich der Saal
            clack, r = sf.read(f"{OUT}/sfx_lever_2.wav", dtype="float32"); clack = torchaudio.functional.resample(torch.tensor(clack), r, rate)
            wait = int(0.3 * rate); full = torch.zeros(max(len(clack), wait + len(mix))); full[:len(clack)] = clack; full[wait:wait + len(mix)] += mix / mix.abs().max() * 0.7
            save("powerup", full, rate)
        else: save(n, mix, rate)
