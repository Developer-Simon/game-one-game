# python sfx.py [klang ...]   erzeugt je Klang vier neue Varianten: ausgabe/sfx_<klang>_<n>.wav
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # /projekt im Container, Repo-Wurzel auf dem Host
import glob, json, re, sys, time, torch, torchaudio, soundfile as sf
from safetensors.torch import load_file
from stable_audio_tools.models.factory import create_model_from_config
from stable_audio_tools.inference.generation import generate_diffusion_cond

CLEAN = ", isolated foley sound effect, close-up, dry, silent background"
PROMPTS = {  # Klang im Spiel: (bis zu vier Beschreibungen, Sekunden)
    "snore": (["Real recording of a man snoring in bed at night, one breath" + CLEAN, "Heavy nasal snoring, inhale and exhale" + CLEAN, "Old man snoring with a soft whistle" + CLEAN, "Loud snort while sleeping, then breathing out" + CLEAN], 3),
    "goat": (["Goat bleating once, loud and funny" + CLEAN, "Young goat screaming baa like a human, comical" + CLEAN, "Old billy goat bleating, deep and shaky" + CLEAN, "Sheep and goat baa, short, close" + CLEAN], 1.5),
    "door": (["Old heavy wooden door creaking open slowly, then the latch clunks, dry room"], 3),
    "crackle": (["Small kitchen fire crackling and popping, dry"], 3),
    "coffee": (["Coffee machine gurgling and pouring coffee into a cup"], 4),
    "lever": (["Large metal industrial lever pulled, heavy mechanical clunk"], 1),
    "ring": (["Old mechanical alarm clock bell ringing loudly"], 2),
    "spray": (["CO2 fire extinguisher burst, pure loud white noise hiss" + CLEAN, "Long aerosol spray can hiss" + CLEAN, "Compressed air blast release, steady strong hiss" + CLEAN, "Powder fire extinguisher two short powerful bursts" + CLEAN], 2),
    "flicker": (["Fluorescent tube starter clicking irregularly, tiny glass tinks" + CLEAN, "Loose light bulb flickering, small electric sparks and ticks" + CLEAN, "Rapid irregular relay clicks" + CLEAN, "Short electric zaps and crackles from a broken lamp" + CLEAN], 2),
    "powerdown": (["Heavy circuit breaker trips with one loud thunk, then silence" + CLEAN, "Stadium lights shutting off one after another, three big echoing clunks", "Loud electric pop and spark, fuse blows, then silence" + CLEAN, "Deep cinematic boom of lights going out in a large hall, short reverb tail"], 2),
    "powerup": (["Three large stage spotlights switched on one after another, heavy metallic clacks" + CLEAN, "Big knife switch thrown, solid metal clunk, then a short bright electric spark" + CLEAN, "Old projector starting up, click, then film reel ticking faster and faster" + CLEAN, "Pinball machine switched on, click, relays chatter, one happy bell ding" + CLEAN], 2),
    "rattle": (["Rummaging in a metal toolbox, screwdrivers clattering" + CLEAN, "Screwdriver slipping on a metal screw, squeak, tool dropped on metal" + CLEAN, "Shaking a metal box full of loose screws, then one firm knock" + CLEAN, "Tightening a creaky tripod, metal squeaks and a clunk" + CLEAN], 2.5),
    "step": (["Single footstep, leather shoe on wooden floor" + CLEAN, "One sneaker footstep on a hard studio floor" + CLEAN], 1),
    "bossStep": (["Single heavy boot step on a wooden floor, deep thud" + CLEAN, "One slow heavy footstep in a hallway, leather sole"], 1),
    "munch": (["Loud crunchy chewing of crispbread" + CLEAN, "Horse eating a carrot, crunchy bites" + CLEAN], 1.5),
    "burp": (["Long loud cartoon burp" + CLEAN, "Deep animal belch" + CLEAN, "Short comical burp" + CLEAN, "Wet long monster burp" + CLEAN], 1.5),
    "quack": (["Rubber duck bath toy squeezed, one funny high squeak" + CLEAN, "Dog squeaky toy squeezed twice quickly" + CLEAN, "Bicycle bulb horn honked once, comical" + CLEAN, "Mallard duck quacking three times" + CLEAN], 1),
    "snip": (["Single crisp scissor snip" + CLEAN, "Garden shears closing once, sharp metal snap" + CLEAN], 1),
    "pickup": (["Quick cloth rustle and soft grab, picking up a prop" + CLEAN, "Fast short whoosh, then a soft hand catch" + CLEAN, "Hand grabbing a paper bag quickly, one short crinkle" + CLEAN, "Leather glove grabbing a wooden handle, short creak and pat" + CLEAN], 0.6),
    "click": (["Old tape recorder button pressed once, solid clunky click" + CLEAN, "One press of a big studio console button, crisp mechanical click" + CLEAN, "Vintage radio push button pressed down, deep satisfying clack" + CLEAN, "Heavy rocker switch flipped once, solid plastic clunk" + CLEAN], 0.4),
}
HIGHPASS = {"flicker": 700, "spray": 250}  # Brummen darunter wegschneiden
FOLDER = ROOT + "/tonwerkstatt/ausgabe"
torch.set_num_threads(6)
config = json.load(open(ROOT + "/models/model_config.json"))
model = create_model_from_config(config)
model.load_state_dict(load_file(ROOT + "/models/model.safetensors"))
model.eval().float()
decoder = model.pretransform
print("Genauigkeit vorher halbiert:", getattr(decoder, "model_half", None), flush=True)
decoder.model_half = False
rate, size, step = config["sample_rate"], config["sample_size"], decoder.downsampling_ratio
for name in sys.argv[1:] or PROMPTS:
    prompts, seconds = PROMPTS[name]
    last = max([int(re.search(r'_(\d+)\.wav$', f)[1]) for f in glob.glob(f'{FOLDER}/sfx_{name}_*.wav')], default=0)
    t = time.time()
    with torch.no_grad():
        latents = generate_diffusion_cond(model, steps=8, cfg_scale=1.0, sampler_type="pingpong", device="cpu", seed=101 + last, batch_size=4, return_latents=True,
                                          conditioning=[{"prompt": prompts[k % len(prompts)], "seconds_total": seconds} for k in range(4)], sample_size=size)
        t2 = time.time()
        # Nur den gebrauchten Anfang in Ton umwandeln, das spart die meiste Zeit
        out = decoder.decode(latents[:, :, : int(seconds * rate / step) + 8].float())
    for n, d in enumerate(out, last + 1):
        d = d.mean(0)[: int(seconds * rate)]
        if name in HIGHPASS:
            for _ in range(2): d = torchaudio.functional.highpass_biquad(d, rate, HIGHPASS[name])
        if name in ("pickup", "click"): d = d[max(0, int((d.abs() > d.abs().max() * 0.05).nonzero()[0]) - rate // 200):]  # muss sofort kommen
        fade = min(len(d), rate // 20)
        d[-fade:] *= torch.linspace(1, 0, fade)
        sf.write(f"{FOLDER}/sfx_{name}_{n}.wav", (d / d.abs().max().clamp(min=1e-6) * 0.9).numpy(), rate)
    print(f"{name}: erfinden {t2 - t:.0f} s, umwandeln {time.time() - t2:.0f} s", flush=True)
