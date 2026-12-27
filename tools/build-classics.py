"""Builds data/classics/de.json and en.json from Project Gutenberg's own catalogue file.
Usage: python tools/build-classics.py pg_catalog.csv.gz   (https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv.gz)
Each row: [id, title, author, known]. known = 1 if Gutenberg's readers put it on a bookshelf."""
import csv, gzip, io, json, os, re, sys
csv.field_size_limit(10**8)
rows = list(csv.DictReader(io.TextIOWrapper(gzip.open(sys.argv[1]), encoding="utf8")))
LIT = {"PR", "PS", "PZ", "PT", "PQ", "PG", "PA", "PN"}
def author(s):
    out = []
    for a in s.split(";"):
        a = a.strip()
        if not a or re.search(r"\[(?!Author)", a): continue  # translators, illustrators
        a = re.sub(r"\s*\([^)]*\)|\s*\[[^\]]*\]|,\s*(?:active |approximately )?(?:\d{1,4}\??(?: BCE)?-?|-\d).*$", "", a).strip(" ,")
        p = [x.strip() for x in a.split(",")]
        out.append(f"{p[1]} {p[0]}" if len(p) >= 2 and p[1] else a)
    return ", ".join(out[:2])
os.makedirs("data/classics", exist_ok=True)
for lang in ("de", "en"):
    out = []
    for r in rows:
        if r["Type"] != "Text" or lang not in [x.strip() for x in r["Language"].split(";")]: continue
        if lang == "en" and not any(x.strip()[:2] in LIT for x in r["LoCC"].split(";")): continue
        title = re.sub(r"\s*[\r\n]+\s*", ": ", r["Title"].strip())
        title = re.sub(r"\s+", " ", title)
        if not title: continue
        known = any(x.strip() and not x.strip().startswith("Category") for x in r["Bookshelves"].split(";"))
        out.append([int(r["Text#"]), title[:140], author(r["Authors"]), int(known)])
    with open(f"data/classics/{lang}.json", "w", encoding="utf8", newline="\n") as f:
        f.write("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in out) + "\n]\n")
    print(lang, len(out), os.path.getsize(f"data/classics/{lang}.json"))
