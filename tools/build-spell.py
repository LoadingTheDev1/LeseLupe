# python tools/build-spell.py: common words per language, most common first, for typo correction (data/spell/*.json).
# The order comes from the vocabularies of the Mozilla translation models (MPL 2.0); words are kept only if our dictionaries know them.
import gzip, json, struct, unicodedata
from pathlib import Path
root = Path(__file__).resolve().parent.parent
def pieces(pair):
    b = gzip.decompress((root / f"models/{pair}/vocab.spm.gz").read_bytes()); i = 0; out = []
    def vi(i):
        r = s = 0
        while True:
            c = b[i]; i += 1; r |= (c & 127) << s; s += 7
            if c < 128: return r, i
    while i < len(b):
        t, i = vi(i)
        if t != 10: break
        n, i = vi(i); end = i + n; w = ""
        while i < end:
            k, i = vi(i)
            if k == 10: l, i = vi(i); w = b[i:i + l].decode("utf8", "replace"); i += l
            elif k & 7 == 5: i += 4
            else: _, i = vi(i)
        if w[:1] == "▁" and len(w) > 2 and w[1:].isalpha() and not w[2:].isupper(): out.append(unicodedata.normalize("NFC", w[1:]))
    return out
def load(d):
    out = {}
    for f in (root / f"data/dict/{d}").glob("*.json"): out.update(json.loads(f.read_text("utf8")))
    return out
low = lambda w, l: (w.replace("I", "ı").replace("İ", "i") if l == "tr" else w).lower()
D = {k: load(k) for k in ("de", "tr", "de-tr", "en-tr")}
def ranked(pairs):
    pos = {}
    for p in pairs:
        for i, w in enumerate(pieces(p)): pos.setdefault(w, []).append(i)
    return sorted(pos, key=lambda w: min(pos[w]) if len(pos[w]) == len(pairs) else min(pos[w]) + 3000)
EN = ranked(["en-tr", "tr-en", "de-en"]); TR = ranked(["tr-en", "en-tr"]); DE = ranked(["de-en"])
en_known = lambda w: any(s in D["en-tr"] for s in (w, w.removesuffix("s"), w.removesuffix("es"), w.removesuffix("ed"), w.removesuffix("d"), w.removesuffix("ing"), w.removesuffix("ing") + "e", w.removesuffix("ly"), w.removesuffix("ies") + "y", w.removesuffix("ied") + "y") if len(s) > 1)
def case(w, d):
    """The spellings (upper/lower) under which a dictionary knows this word."""
    out = set()
    for r in D[d].get(low(w, d), []):
        if isinstance(r, str): out.add(w[:1].upper() + low(w[1:], d) if r[:1].isupper() else low(w, d))
        elif r[1] not in ("name", "prefix", "suffix"): out.add(r[0])
    return out
# The vocabularies mix two languages, so short words and strays from the other one are sorted out by hand.
EN_SHORT = set("a i am an as at be by do go he hi if in is it me my no of ok on or so to up us we act add age ago aid aim air all and any are arm art ask ate bad bag ban bar bat bed bee beg bet big bin bit box boy bug bus but buy bye can cap car cat cow cry cup cut dad day did die dig dog dry due ear eat egg end eye fan far fat fee few fix fly for fox fun gas get god got gun guy had has hat her hey him his hit hot how hug ice ill ink its job joy key kid lab law lay leg let lie lip log lot low mad man map may men met mix mom mud new nor not now nut odd off oil old one our out own pan pay pen pet pie pig pin pot put ran raw red rid row run sad sat saw say sea see set she shy sir sit six sky son sun tax tea ten the tie tip toe too top toy try two use van war was way wet who why win won yes yet you zoo".split())
STRAY = {"en": set("von sie und eine nicht auch wird sind oder dass aus haben kann mehr nach wenn hast haft graz ana mir mich dich".split()),
  "tr": set("and of is it on me not can as do at he an has but don no in be so are to the for you that with this was we will from or by all they my about one what our".split()) - {"on"},
  "de": set("is that on as at not the of this be for you are or from it by your have and to with can he his me my we if so".split()) - {"so"}}
def build(lang, order, known, extra):
    seen, out = set(), []
    for w in list(order) + sorted(extra, key=len):
        for v in known(w):
            if v not in seen and v not in STRAY[lang] and (lang != "en" or len(v) > 3 or v in EN_SHORT) and v.isalpha() and 2 <= len(v) <= 22: seen.add(v); out.append(v)
    (root / f"data/spell/{lang}.json").write_text(json.dumps(" ".join(out), ensure_ascii=False), encoding="utf8", newline="\n")
    print(lang, len(out)); return out
build("en", EN, lambda w: [w.lower()] if w.isascii() and en_known(w.lower()) and not (low(w, "tr") in D["tr"] and w.lower() not in D["en-tr"]) else [], [w for w in D["en-tr"] if w.isascii() and w.isalpha() and len(w) > 3])
def exact(d):
    def f(w):
        c = case(w, d)
        # "Heute" at the start of a sentence stands for "heute", but "Buch" says nothing about the rare verb form "buch".
        return [w] if w in c else [v for v in c if w[0].isupper() and v == low(w[0], d) + w[1:]]
    return f
build("de", DE, exact("de"), [v for w in D["de-tr"] for v in {r[0] for r in D["de"].get(w, []) if not isinstance(r, str) and r[1] not in ("name", "prefix", "suffix")}])
build("tr", TR, exact("tr"), [w for w, r in D["tr"].items() if len(w) < 12 and any(not isinstance(x, str) and x[0] == w and x[1] not in ("name", "suffix", "prefix") for x in r)])
