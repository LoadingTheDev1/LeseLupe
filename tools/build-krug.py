"""Usage: python tools/build-krug.py   (needs Microsoft Edge)
tools/krug.txt -> books/zerbrochne-krug.json (text) and books/zerbrochne-krug.pdf (pages with verse numbers)."""
import html, json, pathlib, re, subprocess, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
CAST = ["Walter, Gerichtsrat", "Adam, Dorfrichter", "Licht, Schreiber", "Frau Marthe Rull", "Eve, ihre Tochter", "Veit Tümpel, ein Bauer", "Ruprecht, sein Sohn",
        "Frau Brigitte", "Ein Bedienter, Büttel, Mägde usw.", "Die Handlung spielt in einem niederländischen Dorfe bei Utrecht."]
NOTE = "Diese längere Fassung des zwölften Auftritts ist älter. Kleist ließ sie 1811 am Ende des Buches abdrucken."

chapters, speech, verse = [], None, 0  # a chapter holds ("stage", text) and ("speech", name, stage, [("verse"|"half"|"stage", text, number)])
for line in (ROOT / "tools/krug.txt").read_text("utf8").splitlines():
    kind, rest = line[0], line[1:].strip()
    if kind == "!": continue
    if kind == "=": verse = int(rest) - 1; continue
    if kind == "#": chapters.append((rest, [])); speech = None; continue
    if kind == "[": chapters[-1][1].append(("stage", rest)); speech = None; continue
    if kind == "@":
        name, _, how = rest.partition(" | ")
        speech = ("speech", name, how, []); chapters[-1][1].append(speech); continue
    if kind == "(": speech[3].append(("stage", f"({rest if rest[-1] in '.!?' else rest + '.'})", 0)); continue
    if kind != "+": verse += 1
    speech[3].append(("half", rest, verse) if kind == "+" else ("verse", line.strip(), verse))
def quotes(s, state=[False]):  # "..." -> „...“, also over several verses
    out = ""
    for c in s:
        if c == '"': state[0] = not state[0]; c = "„" if state[0] else "“"
        out += c
    return out.replace("'", "’")
for _, items in chapters:
    for it in items:
        if it[0] == "speech": it[3][:] = [(k, quotes(t), n) for k, t, n in it[3]]
head = lambda name, how: f"{name} ({how})." if how else f"{name}."

# --- the text
text = [{"title": "Personen", "paras": CAST}]
for title, items in chapters:
    paras = [NOTE] if title.startswith("Variant") else []
    for it in items:
        if it[0] == "stage": paras.append(it[1]); continue
        paras.append(head(it[1], it[2]) + " " + "\n".join(t for _, t, _ in it[3]) if it[3] else head(it[1], it[2]))
    text.append({"title": title, "paras": paras})
(ROOT / "books/zerbrochne-krug.json").write_text(json.dumps({"id": "zerbrochene-krug", "title": "Der zerbrochne Krug", "author": "Heinrich von Kleist", "lang": "de", "chapters": text}, ensure_ascii=False), "utf8")

# --- the pages. Verse numbers are drawn as pictures, so they never get into a tapped sentence.
def number(n): return f'<span class="n">{"".join(f"<img class=d{d}>" for d in str(n))}</span>'
DRAW = """<script>document.fonts.load('80px Literata','0123456789').then(()=>{const m=document.createElement('canvas').getContext('2d');m.font='80px Literata';const o=[];
for(let d=0;d<10;d++){const c=document.createElement('canvas');c.width=Math.ceil(m.measureText(d).width);c.height=80;const g=c.getContext('2d');g.font='80px Literata';g.fillStyle='#777';g.fillText(d,0,66);o.push(c.toDataURL())}
document.body.textContent='DIGITS'+o.join(' ')+'END'})</script>"""
esc = lambda t: re.sub(r"[\w’]+(?:-[\w’]+)+", r'<span class="k">\g<0></span>', html.escape(t))
def page_speech(it):
    _, name, how, lines = it
    who = f"<b>{esc(name)}</b>" + (f" <i>({esc(how)}).</i>" if how else "<b>.</b>")
    out, first = [], True
    for kind, t, n in lines:
        start = who + " " if first else ""; first = False
        if kind == "stage": out.append(f'<div class="v">{start}<i>{esc(t)}</i></div>'); continue
        mark = number(n) if kind == "verse" and n % 5 == 0 else ""
        out.append(f'<div class="v">{mark}{start}{esc(t)}</div>')
    return f'<section class="s">{"".join(out) or who}</section>'
body = [f'<div class="title"><p class="a">Heinrich von Kleist</p><h1>Der zerbrochne Krug</h1><p class="u">Ein Lustspiel</p></div>', '<h2 class="new">Personen</h2>', "".join(f'<p class="c">{esc(c)}</p>' for c in CAST)]
for i, (title, items) in enumerate(chapters):
    new = i == 0 or title.startswith("Variant")
    body.append(f'<h2 class="{"new" if new else ""}">{esc(title)}</h2>')
    if title.startswith("Variant"): body.append(f'<p class="d">{esc(NOTE)}</p>')
    for it in items: body.append(f'<p class="d">{esc(it[1])}</p>' if it[0] == "stage" else page_speech(it))
faces = "".join(f"@font-face{{font-family:Literata;font-weight:{w};font-style:{s};src:url('{(ROOT / f'fonts/literata-{r}-{w}-{s}.woff2').as_uri()}');unicode-range:{u}}}" for w, s in [(400, "normal"), (400, "italic"), (600, "normal")] for r, u in [("latin", "U+0000-00FF,U+2000-206F"), ("latin-ext", "U+0100-02FF")])
css = faces + """
@page{size:125mm 195mm;margin:19mm 5mm 19mm 16mm;@bottom-center{content:counter(page);font:8pt Literata;padding-right:11mm}}
@page:first{@bottom-center{content:""}}
body{margin:0 11mm 0 0;font:9.8pt/1.42 Literata;color:#111}b{font-weight:600}
.title{height:140mm;display:flex;flex-direction:column;justify-content:center;text-align:center;break-after:page}h1{font:600 20pt/1.2 Literata;margin:6mm 0}.title p{margin:0}
h2{font:600 12.5pt/1.3 Literata;text-align:center;margin:8mm 0 4mm;break-after:avoid}h2.new{break-before:page;margin-top:6mm}
.c{margin:0 0 4.8mm}.k{white-space:nowrap}.d{font-style:italic;text-align:center;margin:0 0 3.4mm;break-after:avoid}
.s{margin:0 0 .66em;orphans:2;widows:2}.v{position:relative;padding-left:1.3em;text-indent:-1.3em}
.n{position:absolute;right:-9mm;top:.1em;height:1.42em;display:flex;align-items:center;text-indent:0}.n img{height:6.6pt;margin-left:.3pt}
"""
def edge(name, markup, *flags):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        src = pathlib.Path(tmp, name); src.write_text(f'<!DOCTYPE html><html lang="de"><meta charset="utf-8"><title>Der zerbrochne Krug</title>{markup}</html>', "utf8")
        return subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--allow-file-access-from-files", f"--user-data-dir={tmp}/profile", "--virtual-time-budget=10000", *flags, src.as_uri()], check=True, timeout=90, capture_output=True, text=True, encoding="utf8").stdout
digits = edge("digits.html", f"<style>{faces}</style><body>{DRAW}</body>", "--dump-dom").split("DIGITS")[-1].split("END")[0].split()
assert len(digits) == 10, digits[:1]
pages = re.sub(r"<img class=d(\d)>", lambda m: f'<img src="{digits[int(m[1])]}">', "".join(body))
edge("krug.html", f"<style>{css}</style><body>{pages}</body>", f"--print-to-pdf={ROOT / 'books/zerbrochne-krug.pdf'}")
print(len(text), "chapters", sum(len(c["paras"]) for c in text), "paragraphs, last verse", verse)
