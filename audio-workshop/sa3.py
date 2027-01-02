# python sa3.py small|medium [klang[:von:bis] ...]   Stable Audio 3 auf der Grafikkarte: output/sfx_<klang>_<n>.wav
# Läuft in der Umgebung "sa3". Modelle: models/stable-audio-3-small-sfx und -medium, der gemeinsame Text-Encoder in models/t5gemma-b-b-ul2.
import glob, json, os, re, sys, time, torch, soundfile as sf
from stable_audio_3.loading_utils import load_diffusion_cond
from stable_audio_3.model import StableAudioModel

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLEAN = ", isolated sound effect, close-up, dry, silent background"
SOUNDS = {  # Klang: (eine Beschreibung je Variante, höchste Länge in Sekunden)
    "deny": (["Short soft friendly UI denial blip, two gentle descending notes, video game menu" + CLEAN,
              "Tiny muted rubber bump, cute cartoon nope, two quick low taps" + CLEAN,
              "Two soft wooden knocks, the second one lower, polite refusal" + CLEAN,
              "Gentle low marimba double note going down, error notification, quiet and warm" + CLEAN], 0.29),
    "pickup": (["Small wooden object lifted from a table, short bright tap" + CLEAN,
                "Cheerful video game item pickup, quick rising two note chime, high pitched" + CLEAN,
                "Quick hand grabbing a paper bag, one short crisp crinkle" + CLEAN,
                "Light springy pop, cartoon grab, upward pitch" + CLEAN], 0.4),
    "doorbrown": (["Heavy wooden door, handle pressed down and latch clicks, short creak" + CLEAN,
                   "Solid old office door falling shut, latch snaps into the frame" + CLEAN,
                   "Wooden door closing with a deep thud and metal handle clunk" + CLEAN,
                   "Old wooden door opening, doorknob turn and brief hinge creak" + CLEAN], 1.0),
}
size, *names = sys.argv[1:]
folder = f"{ROOT}/models/stable-audio-3-{'small-sfx' if size == 'small' else 'medium'}"
if not os.path.isfile(f"{ROOT}/models/t5gemma-b-b-ul2/model.safetensors"): sys.exit(f"Text-Encoder fehlt: {ROOT}/models/t5gemma-b-b-ul2")
if not torch.cuda.is_available(): sys.exit("Keine Grafikkarte im Container")
config = json.load(open(folder + "/model_config.json"))
for c in config["model"]["conditioning"]["configs"]:
    if c["type"] == "t5gemma": c["config"].update(model_path=ROOT + "/models", subfolder="t5gemma-b-b-ul2"); c["config"].pop("repo_id", None)
t = time.time()
net = load_diffusion_cond(config, folder + "/model.safetensors", device="cuda", model_half=True)
net.use_lora, net.lora_names = False, []
model = StableAudioModel(net, config, "cuda", True)
rate = config["sample_rate"]
print(f"{torch.cuda.get_device_name()}: geladen in {time.time() - t:.0f} s", flush=True)
for spec in names or SOUNDS:  # klang oder klang:von:bis (Beschreibungen ab 0 gezählt)
    name, *cut = spec.split(":")
    prompts, seconds = SOUNDS[name]
    if cut: prompts = prompts[int(cut[0]):int(cut[1])]
    last = max([int(re.search(r'_(\d+)\.wav$', f)[1]) for f in glob.glob(f"{ROOT}/audio-workshop/output/sfx_{name}_*.wav")], default=0)
    for n, prompt in enumerate(prompts, last + 1):
        t = time.time()
        d = model.generate(prompt=prompt, duration=1.0, steps=8, cfg_scale=1.0, seed=100 + n)[0].float().mean(0).cpu()
        peak = d.abs().max().item()
        if not d.isfinite().all() or peak < 1e-4: sys.exit(f"{name}_{n}: leere oder kaputte Ausgabe (Spitze {peak})")
        d = d[max(0, int((d.abs() > peak * 0.08).nonzero()[0]) - rate // 200):][: int(seconds * rate)]  # Stille vorn weg, dann kürzen
        fade = min(len(d), rate // 25)
        d[-fade:] *= torch.linspace(1, 0, fade)
        sf.write(f"{ROOT}/audio-workshop/output/sfx_{name}_{n}.wav", (d / d.abs().max() * 0.9).numpy(), rate)
        print(f"{name}_{n}: {len(d) / rate:.2f} s Ton, {time.time() - t:.1f} s gerechnet", flush=True)
print(f"Grafikspeicher höchstens {torch.cuda.max_memory_allocated() / 2**30:.1f} GB")
