# Hört alle Sätze gegen: Text verstanden? Klingt es nach derselben Person? Wann fällt das Fluchwort? Ergebnis: output/speech/check.json
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # /projekt im Container, Repo-Wurzel auf dem Host
import difflib, glob, json, os, re, torch, torchaudio
F = torchaudio.functional
OUT = ROOT + "/audio-workshop/output/speech"
lines = {**json.load(open(ROOT + "/core/voices/speech/lines.json")), **json.load(open(ROOT + "/games/sendepause-deluxe/speech/lines.json"))}
bundle = torchaudio.pipelines.VOXPOPULI_ASR_BASE_10K_DE
model, labels = bundle.get_model().eval(), bundle.get_labels()
torch.set_num_threads(12)
norm = lambda s: re.sub(r"[^a-zäöü ]", "", s.lower().replace("ß", "ss")).strip()
result = {}
for pool, all in lines.items():
    for n, line in enumerate(all, 1):
        file = f"{OUT}/{pool}-{n}.wav"
        if not os.path.exists(file): continue
        text = norm(line["text"] if isinstance(line, dict) else line)
        wav, rate = torchaudio.load(file)
        wav = torch.nn.functional.pad(wav, (0, rate))  # ohne Stille am Ende überhört die Erkennung das letzte Wort
        low = F.resample(wav, rate, 16000)
        with torch.no_grad(): p = torch.log_softmax(model(low)[0][0], -1)
        best = torch.unique_consecutive(p.argmax(-1))
        heard = norm("".join(labels[i] for i in best if i != 0).replace("|", " "))
        f0 = F.detect_pitch_frequency(low, 16000, freq_low=60, freq_high=400)[0]
        r = {"gleich": round(difflib.SequenceMatcher(None, text, heard).ratio(), 2), "hz": round(f0.median().item()), "s": round(wav.shape[1] / rate - 1, 1), "gehört": heard}
        if isinstance(line, dict):
            words, chars = text.split(), []
            known = {l: i for i, l in enumerate(labels)}
            for k, w in enumerate(words): chars += [(k, known.get(c)) for c in w] + [(-1, known["|"])]
            chars = [c for c in chars if c[1] is not None]
            path, score = F.forced_align(p[None], torch.tensor([[c[1] for c in chars]]), blank=0)
            spans = F.merge_tokens(path[0], score[0].exp())
            hit = [s for s, c in zip(spans, chars) if c[0] == words.index(norm(line["bad"]))]
            step = wav.shape[1] / rate / p.shape[0]
            r["from"], r["to"] = round(hit[0].start * step - 0.03, 2), round(hit[-1].end * step + 0.05, 2)
        result[f"{pool}-{n}"] = r
        print(f"{pool}-{n}", r, flush=True)
json.dump(result, open(f"{OUT}/check.json", "w"), ensure_ascii=False, indent=1)
