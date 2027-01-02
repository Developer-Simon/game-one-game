# python sfx.py [klang ...]   erzeugt je Klang vier neue Varianten: output/sfx_<klang>_<n>.wav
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
    "kasse": (["A single bright shop counter bell ding" + CLEAN, "Game show correct answer chime, cheerful bells" + CLEAN, "Handful of coins pouring into a metal tray" + CLEAN, "Antique cash register lever pull, loud ka-ching" + CLEAN], 1.2),
    "filmstart": (["Film countdown beeps, three short beeps and one long" + CLEAN, "Short whoosh transition with a soft click" + CLEAN, "Vintage projector running, steady mechanical chatter" + CLEAN, "Videotape inserted into a VCR, clunk and motor whir" + CLEAN], 1.5),
    "static": (["Steady soft television hiss" + CLEAN, "Electrical glitch, digital signal dropout stutter" + CLEAN, "Old CRT television switching off with a zap and hiss" + CLEAN, "Harsh broadband white noise" + CLEAN], 1.2),
    "land": (["Soft muffled thud of shoes on carpet" + CLEAN, "Cartoon boing landing, short and soft" + CLEAN, "Heavy stomp on a hollow wooden stage" + CLEAN, "Light tap of two feet touching a tiled floor" + CLEAN], 0.6),
    "seat": (["Person flops heavily into a soft armchair, muffled whump and fabric rustle" + CLEAN, "Clothes rustle then a gentle soft thud as someone sits down in an upholstered theater seat" + CLEAN, "Big sofa cushion whoosh as a person sits, air puffing out" + CLEAN, "Jeans sliding onto a padded seat, short fabric swish and soft bump" + CLEAN], 1),
    "hiss": (["Butter sizzling loudly in a hot frying pan" + CLEAN, "Pressure cooker letting off steam, soft hiss" + CLEAN, "Wet cloth on a hot iron, short steam hiss" + CLEAN, "Soup boiling over, bubbling and fizzing" + CLEAN], 0.8),
    "stir": (["Spoon stirring in a ceramic bowl, two round strokes" + CLEAN, "Whisk beating liquid in a metal bowl, quick swishes" + CLEAN, "Cooking sounds, stirring sauce, soft wet swirl" + CLEAN, "Metal spoon clinking while stirring a pot of soup" + CLEAN], 0.7),
    "plop": (["Pebble dropping into a bucket of water, clear plop" + CLEAN, "Cork popping bloop, cartoon drop into liquid" + CLEAN, "Dumpling splashing into broth" + CLEAN, "Single bubble bloop" + CLEAN], 0.5),
    "roll": (["Heavy furniture casters rolling on a wooden floor, steady" + CLEAN, "Office chair wheels rolling smoothly on parquet" + CLEAN, "Loaded cart with hard wheels rolling on floorboards, continuous rumble" + CLEAN, "Stage wagon rolling, low even wheel noise" + CLEAN], 0.5),
    "curtain": (["Fabric whoosh of a large curtain opening" + CLEAN, "Curtain rings sliding fast on a metal rail, then stop" + CLEAN, "Theatre curtain pulled shut, soft cloth swish" + CLEAN, "Window blind curtain drawn with a quick rattle" + CLEAN], 0.8),
    "lock": (["Wooden peg knocking into place, single clack" + CLEAN, "Car seatbelt buckle click" + CLEAN, "Light switch style mechanical clunk, one only" + CLEAN, "Door bolt sliding shut, one snap" + CLEAN], 0.25),
    "thunder": (["Theatrical thunder sheet, large metal sheet being shaken" + CLEAN, "Shaking a thin steel sheet, rumbling stage thunder" + CLEAN, "Wobbling baking tray imitating thunder, metallic rumble" + CLEAN, "Old radio play thunder effect with a metal sheet" + CLEAN], 2.2),
    "wind": (["Howling wind outdoors, one smooth gust" + CLEAN, "Soft breeze whoosh, airy and even" + CLEAN, "Hair dryer blowing steadily, muffled" + CLEAN, "Person blowing air long into a microphone, wind effect" + CLEAN], 1.6),
    "rain": (["Heavy rain shower, dense even downpour" + CLEAN, "Rain drops on an umbrella, steady patter" + CLEAN, "Shower head spraying water on a floor, continuous" + CLEAN, "Light rain on a window, soft and constant" + CLEAN], 1.1),
    "servo": (["Electric toothbrush buzzing quietly" + CLEAN, "Printer motor moving, short smooth whir" + CLEAN, "Robot arm servo whine, soft, constant" + CLEAN, "Camera autofocus motor whirring" + CLEAN], 0.3),
    "flakes": (["Very soft rustle of falling paper confetti" + CLEAN, "Gentle tissue paper scraps fluttering down, quiet" + CLEAN, "Faint paper shreds rustling steadily" + CLEAN, "Delicate paper snow rustle" + CLEAN], 0.5),
    "street": (["Quiet city street at night, distant traffic hum, steady ambience" + CLEAN, "Calm night time sidewalk ambience, faint far away cars" + CLEAN, "Soft urban background noise at night with light breeze" + CLEAN, "Sleepy small town street at night, very even quiet ambience" + CLEAN], 2.6),
    "bus": (["City bus driving past very close, loud engine, air brake hiss at the end" + CLEAN, "Loud diesel bus passing by and then a pneumatic brake release" + CLEAN, "Old bus rumbling past, heavy engine, short brake hiss" + CLEAN, "Large bus approaching and passing, deep rumble, air brakes" + CLEAN], 5),
    "rustle": (["One single rustle of a jacket sleeve, soft fabric swish" + CLEAN, "One quick brush of cotton clothing against cloth" + CLEAN, "A short nylon windbreaker rustle, one movement" + CLEAN, "One soft swoosh of a wool coat sleeve" + CLEAN], 0.4),
    "hallway": (["Quiet empty corridor, fluorescent neon tube hum and faint ventilation, steady" + CLEAN, "Neon light buzzing softly in an office hallway with air conditioning" + CLEAN, "Low ventilation duct airflow and electrical hum in a corridor, very even" + CLEAN, "Faint fluorescent lamp drone in a basement hallway" + CLEAN], 5),
    "doorbrown": (["Heavy wooden door, handle pressed down and latch clicks, short creak" + CLEAN, "Solid old office door opening with a metal handle clunk" + CLEAN, "Heavy door falling shut, latch snaps into the frame" + CLEAN, "Door handle and heavy door thud, short" + CLEAN], 0.8),
    "crowdin": (["A crowd of people walking into a studio on a hard floor, footsteps, jackets rustling, low wordless murmur, a folding seat now and then", "Theatre audience entering and taking their seats, shuffling feet, coats, soft indistinct chatter, seats flipping down", "Many people filing into an auditorium, quiet mumbling crowd, footsteps and clothing rustle", "Audience settling in before a show, creaking folding chairs, shuffling, unintelligible murmur"], 6),
    "toss": (["Short soft whoosh of a small object thrown through the air" + CLEAN, "Quick gentle swish, tossing a prop underhand" + CLEAN, "Light fast air whoosh, one throw" + CLEAN, "Soft cloth-like swoosh of something flying past" + CLEAN], 0.4),
}
SHARP = ("pickup", "click", "plop", "lock")  # muss sofort kommen
SOFT = ("hiss", "roll", "wind", "rain", "servo", "flakes", "thunder", "stir", "street", "bus", "hallway", "crowdin")  # wiederholt sich im Spiel, darum weich einblenden
HIGHPASS = {"flicker": 700, "spray": 250}  # Brummen darunter wegschneiden
FOLDER = ROOT + "/audio-workshop/output"
torch.set_num_threads(6)
config = json.load(open(ROOT + "/models/stable-audio-open-small/model_config.json"))
model = create_model_from_config(config)
model.load_state_dict(load_file(ROOT + "/models/stable-audio-open-small/model.safetensors"))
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
        if name in SHARP: d = d[max(0, int((d.abs() > d.abs().max() * 0.05).nonzero()[0]) - rate // 200):]
        fade = min(len(d), rate // 20)
        d[-fade:] *= torch.linspace(1, 0, fade)
        if name in SOFT: d[:fade] *= torch.linspace(0, 1, fade)
        sf.write(f"{FOLDER}/sfx_{name}_{n}.wav", (d / d.abs().max().clamp(min=1e-6) * 0.9).numpy(), rate)
    print(f"{name}: erfinden {t2 - t:.0f} s, umwandeln {time.time() - t2:.0f} s", flush=True)
