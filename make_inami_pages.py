"""Build the static RIZIV-INAMI pages: the list of published CareSets and the glossary, in FR and NL.

Plain HTML, no JavaScript, styled with the RIZIV-INAMI stylesheet
(inami-pages/vendor/riziv-inami/) plus inami-pages/caresets.css. The pages
point to the CareSets site for the current, dynamic version.

    python make_inami_pages.py [--out _site_inami] [--zip inami-pages.zip] [--dev]

Sources:
  inami-pages/fr.html, nl.html   page text (edit these); {{overview}} and
                                 {{as_of}} are filled in here
  inami-pages/caresets.json      the CareSets, their guide and main model
  _resources/models-publications.json   published versions per model
  imports/ehealth-models/index.json     when the models were last fetched
  _resources/glossary/           the clinical and operational glossaries
"""
import argparse
import html
import io
import json
import os
import re
import shutil
import sys
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "inami-pages")
SITE = "https://caresets.github.io/caresets"
EHEALTH = "https://www.ehealth.fgov.be/standards/fhir"

MONTHS = {
    "fr": ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
           "septembre", "octobre", "novembre", "décembre"],
    "nl": ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus",
           "september", "oktober", "november", "december"],
}

T = {
    "fr": {
        "list_file": "fr.html", "list_title": "Liste des CareSets publiés",
        "gl_file": "glossaire-fr.html", "gl_title": "Glossaire des CareSets",
        "other": ("nl", "NL", "nl.html", "woordenlijst-nl.html"),
        "colon": "&nbsp;:",
        "ov_cols": ("CareSet (document métier)", "Guide d'implémentation FHIR", "Dernière version IG publiée", "Date"),
        "back": "Retour à la liste des CareSets publiés",
        "gl_intro": "Définitions des concepts cliniques et opérationnels utilisés dans les CareSets. "
                    "Cette page est une copie statique de la version {v} du glossaire.",
        "cycle_h": "Cycle de publication",
        "cycle": "Le glossaire évolue selon un cycle de publication. Les modifications sont d'abord "
                 "visibles dans la version de travail, puis publiées sous forme de versions numérotées. "
                 "Seules les versions publiées font référence ; cette page est mise à jour à chaque publication.",
        "gl_links": [("Glossaire publié (version de référence actuelle)", SITE + "/fr/glossary/"),
                     ("Version de travail (en cours de révision, non publiée)", SITE + "/dev/fr/glossary/"),
                     ("Historique des versions et notes de publication", SITE + "/versions/")],
        "toc": "Sur cette page",
        "clinical": ("Glossaire clinique", "Concepts cliniques communs aux CareSets."),
        "operational": ("Glossaire opérationnel", "Concepts liés à la spécification et à la publication des CareSets."),
        "col_term": "Terme", "col_def": "Définition", "note": "Note",
        "footer": "Version statique, CareSets {v}, générée le {d}. Version actuelle&nbsp;: "
                  "<a href=\"" + SITE + "/fr/\">site CareSets</a>.",
    },
    "nl": {
        "list_file": "nl.html", "list_title": "Overzicht van gepubliceerde CareSets",
        "gl_file": "woordenlijst-nl.html", "gl_title": "Woordenlijst van de CareSets",
        "other": ("fr", "FR", "fr.html", "glossaire-fr.html"),
        "colon": ":",
        "ov_cols": ("CareSet (zakelijke documentatie)", "FHIR-implementatiegids", "Laatste gepubliceerde IG-versie", "Datum"),
        "back": "Terug naar het overzicht van gepubliceerde CareSets",
        "gl_intro": "Definities van de klinische en operationele begrippen die in de CareSets gebruikt worden. "
                    "Deze pagina is een statische kopie van versie {v} van de woordenlijst.",
        "cycle_h": "Publicatiecyclus",
        "cycle": "De woordenlijst evolueert volgens een publicatiecyclus. Wijzigingen zijn eerst zichtbaar "
                 "in de werkversie en worden daarna gepubliceerd als genummerde versies. Alleen de "
                 "gepubliceerde versies gelden als referentie; deze pagina wordt bij elke publicatie bijgewerkt.",
        "gl_links": [("Gepubliceerde woordenlijst (huidige referentieversie)", SITE + "/nl/glossary/"),
                     ("Werkversie (in herziening, niet gepubliceerd)", SITE + "/dev/nl/glossary/"),
                     ("Versiegeschiedenis en publicatienotities", SITE + "/versions/")],
        "toc": "Op deze pagina",
        "clinical": ("Klinische woordenlijst", "Klinische begrippen die de CareSets gemeen hebben."),
        "operational": ("Operationele woordenlijst", "Begrippen rond de specificatie en publicatie van de CareSets."),
        "col_term": "Term", "col_def": "Definitie", "note": "Opmerking",
        "footer": "Statische versie, CareSets {v}, gegenereerd op {d}. Huidige versie: "
                  "<a href=\"" + SITE + "/nl/\">CareSets-site</a>.",
    },
}

# terms used in nearly every definition: linking them would only add noise
NO_LINK = {"CareSet", "FHIRSpecification"}
e = html.escape


def read_json(*parts):
    with io.open(os.path.join(ROOT, *parts), encoding="utf-8-sig") as fh:
        return json.load(fh)


def long_date(iso, lang):
    y, m, d = (int(x) for x in iso[:10].split("-"))
    return "%d%s %s %d" % (d, "er" if (lang == "fr" and d == 1) else "", MONTHS[lang][m - 1], y)


def short_date(iso):
    return "%s/%s/%s" % (iso[8:10], iso[5:7], iso[:4]) if iso else ""


def shell(lang, title, body, other_href, footer):
    o = T[lang]["other"]
    return "\n".join([
        "<!DOCTYPE html>",
        '<html lang="%s">' % lang,
        "<head>",
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        "<title>%s</title>" % e(title),
        '<link rel="stylesheet" href="css/index.css">',
        '<link rel="stylesheet" href="css/caresets.css">',
        "</head>",
        "<body>",
        '<main class="container py-4" id="page-content">',
        '<p class="lang-switch"><a lang="%s" hreflang="%s" href="%s">%s</a></p>' % (o[0], o[0], other_href, o[1]),
        "<h1>%s</h1>" % e(title),
        body,
        '<hr class="mt-5">',
        '<p class="small text-muted">%s</p>' % footer,
        "</main>",
        "</body>",
        "</html>",
        "",
    ])


# ---- list of CareSets ----

def business_docs(lang, body):
    """{CareSet id: address of its business documentation on the eHealth site},
    read from the links in each CareSet's own section."""
    docs = {}
    for section in re.split(r'(?=<h2\b)', body):
        cid = re.match(r'<h2 id="([^"]+)"', section)
        link = re.search(r'href="(https://www\.ehealth\.fgov\.be/%s/page/caresets-[^"]+)"' % lang, section)
        if cid and link:
            docs[cid.group(1)] = link.group(1)
    return docs


def overview(lang, caresets, pubs, docs):
    t = T[lang]
    rows = []
    for c in caresets:
        if c["id"] not in docs:
            sys.exit("inami-pages/%s.html: no business documentation link for %s" % (lang, c["id"]))
        latest = (pubs.get(c["model"]) or {}).get("latest") or {}
        rows.append('    <tr><td><a href="%s">%s</a></td><td><a href="%s/%s/">%s</a></td><td>%s</td><td>%s</td></tr>'
                    % (docs[c["id"]], e(c["name"]), EHEALTH, c["guide"], e(c["guide"]),
                       e(latest.get("version") or "–"), short_date(latest.get("date") or "")))
    head = "".join('<th scope="col">%s</th>' % e(h) for h in t["ov_cols"])
    return "\n".join(['<table class="table table-bordered table-sm">',
                      "  <thead><tr>%s</tr></thead>" % head,
                      "  <tbody>"] + rows + ["  </tbody>", "</table>"])


# ---- glossary ----

def entries(cs, lang):
    out = []
    for c in cs.get("concept", []):
        status = next((p.get("valueCode") for p in c.get("property", []) if p.get("code") == "status"), None)
        if status in ("draft", "deprecated"):
            continue
        definition = next((d["value"] for d in c.get("designation", []) if d.get("language") == lang and d.get("value")), "")
        if not definition.strip():
            continue
        note = next((p.get("valueString") for p in c.get("property", []) if p.get("code") == "note-" + lang), "")
        out.append((c.get("display") or c["code"], c["code"], definition.strip(), (note or "").strip()))
    return sorted(out, key=lambda x: x[0].lower())


def linker(terms):
    """Link mentions of other terms to their entry, once per entry."""
    names = {}
    for name, code in terms:
        if code in NO_LINK:
            continue
        for n in {name, code}:
            if len(n) > 3:
                names[n] = code
    pat = re.compile(r"\b(%s)(s?)\b" % "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)))

    def link(text, own, seen):
        out, pos = [], 0
        for m in pat.finditer(text):
            code = names[m.group(1)]
            out.append(e(text[pos:m.start()]))
            if code == own or code in seen:
                out.append(e(m.group(0)))
            else:
                out.append('<a href="#%s">%s</a>' % (code, e(m.group(0))))
                seen.add(code)
            pos = m.end()
        out.append(e(text[pos:]))
        return "".join(out)
    return link


def letter_of(name):
    c = name[:1].upper()
    return c if c.isalpha() else "#"


def gl_section(sec_id, heading, intro, items, t, link):
    letters = {letter_of(n) for n, _, _, _ in items}
    bar = " ".join('<a href="#%s-%s">%s</a>' % (sec_id, c, c) if c in letters
                   else '<span class="text-muted">%s</span>' % c
                   for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ")
    lines = ['<h2 id="%s">%s</h2>' % (sec_id, e(heading)),
             "<p>%s</p>" % e(intro),
             '<p class="az">%s</p>' % bar,
             '<table class="table table-bordered table-sm glossary">',
             '  <thead><tr><th scope="col">%s</th><th scope="col">%s</th></tr></thead>' % (e(t["col_term"]), e(t["col_def"])),
             "  <tbody>"]
    current = None
    for name, code, definition, note in items:
        c = letter_of(name)
        if c != current:
            lines.append('    <tr class="table-primary"><th colspan="2" scope="rowgroup" id="%s-%s">%s</th></tr>' % (sec_id, c, c))
            current = c
        seen = set()
        cell = link(definition, code, seen)
        if note:
            cell += '<span class="small text-muted d-block mt-1"><em>%s%s</em> %s</span>' % (e(t["note"]), t["colon"], link(note, code, seen))
        lines.append('    <tr id="%s"><th scope="row" class="term"><a class="text-body" href="#%s">%s</a></th><td>%s</td></tr>'
                     % (e(code), e(code), e(name), cell))
    lines += ["  </tbody>", "</table>"]
    return "\n".join(lines)


def glossary_body(lang, clinical, operational):
    t = T[lang]
    v = clinical.get("version") or ""
    clin, oper = entries(clinical, lang), entries(operational, lang)
    link = linker([(n, c) for n, c, _, _ in clin + oper])
    links = "\n".join('    <li><a href="%s">%s</a></li>' % (u, e(label)) for label, u in t["gl_links"])
    return "\n".join([
        '<p><a href="%s">&larr; %s</a></p>' % (t["list_file"], e(t["back"])),
        "<p>%s</p>" % e(t["gl_intro"].format(v=v)),
        '<div class="card card-body mb-4">',
        "  <p><strong>%s</strong></p>" % e(t["cycle_h"]),
        "  <p>%s</p>" % e(t["cycle"]),
        '  <ul class="mb-0">',
        links,
        "  </ul>",
        "</div>",
        "<p>%s%s</p>" % (e(t["toc"]), t["colon"]),
        "<ul>",
        '  <li><a href="#clinique">%s</a> (%d)</li>' % (e(t["clinical"][0]), len(clin)),
        '  <li><a href="#operationnel">%s</a> (%d)</li>' % (e(t["operational"][0]), len(oper)),
        "</ul>",
        gl_section("clinique", t["clinical"][0], t["clinical"][1], clin, t, link),
        gl_section("operationnel", t["operational"][0], t["operational"][1], oper, t, link),
    ]), len(clin), len(oper)


# ---- build ----

def write(path, text):
    with io.open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def build(out):
    caresets = read_json("inami-pages", "caresets.json")
    pubs = read_json("_resources", "models-publications.json")
    fetched = read_json("imports", "ehealth-models", "index.json").get("fetchedAt", "")[:10]
    clinical = read_json("_resources", "glossary", "CodeSystem-glossary.json")
    operational = read_json("_resources", "glossary", "CodeSystem-operational-glossary.json")
    with io.open(os.path.join(ROOT, "VERSION"), encoding="utf-8") as fh:
        version = fh.read().strip()
    today = os.environ.get("INAMI_BUILD_DATE") or __import__("datetime").date.today().isoformat()

    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(os.path.join(out, "css"))
    vendor = os.path.join(SRC, "vendor", "riziv-inami")
    shutil.copy(os.path.join(vendor, "css", "index.css"), os.path.join(out, "css", "index.css"))
    shutil.copytree(os.path.join(vendor, "media"), os.path.join(out, "media"))
    shutil.copy(os.path.join(SRC, "caresets.css"), os.path.join(out, "css", "caresets.css"))

    for lang in ("fr", "nl"):
        t = T[lang]
        footer = t["footer"].format(v=e(version), d=long_date(today, lang))
        with io.open(os.path.join(SRC, lang + ".html"), encoding="utf-8") as fh:
            body = fh.read()
        for key in ("{{overview}}", "{{as_of}}"):
            if key not in body:
                sys.exit("inami-pages/%s.html: %s is missing" % (lang, key))
        body = body.replace("{{overview}}", overview(lang, caresets, pubs, business_docs(lang, body)))
        body = body.replace("{{as_of}}", long_date(fetched or today, lang).replace(" ", "&nbsp;"))
        write(os.path.join(out, t["list_file"]), shell(lang, t["list_title"], body.strip(), t["other"][2], footer))

        gbody, nc, no = glossary_body(lang, clinical, operational)
        write(os.path.join(out, t["gl_file"]), shell(lang, t["gl_title"], gbody, t["other"][3], footer))
        print("%s: %s, %s (%d clinical, %d operational terms)" % (lang, t["list_file"], t["gl_file"], nc, no))

    write(os.path.join(out, "index.html"), "\n".join([
        "<!DOCTYPE html>", '<html lang="fr">', "<head>", '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        "<title>CareSets – BeSafeShare</title>",
        '<link rel="stylesheet" href="css/index.css">', '<link rel="stylesheet" href="css/caresets.css">',
        "</head>", "<body>", '<main class="container py-4" id="page-content">',
        "<h1>CareSets</h1>",
        '<ul>',
        '  <li lang="fr"><a href="fr.html">%s</a> · <a href="glossaire-fr.html">%s</a></li>' % (T["fr"]["list_title"], T["fr"]["gl_title"]),
        '  <li lang="nl"><a href="nl.html">%s</a> · <a href="woordenlijst-nl.html">%s</a></li>' % (T["nl"]["list_title"], T["nl"]["gl_title"]),
        "</ul>", "</main>", "</body>", "</html>", ""]))

    for dirpath, _, files in os.walk(out):
        for f in files:
            if f.endswith(".html"):
                with io.open(os.path.join(dirpath, f), encoding="utf-8") as fh:
                    if re.search(r"<script|\son[a-z]+=|javascript:", fh.read(), re.I):
                        sys.exit("%s contains script" % f)


# What RIZIV-INAMI adds to its own site: the pages and the few rules its
# stylesheet lacks. index.html, css/index.css and media/ are their own
# stylesheet and its assets; they stay in the github.io copy only, so the
# pages render there as they will on the RIZIV-INAMI site.
ZIP_FILES = [T["fr"]["list_file"], T["fr"]["gl_file"], T["nl"]["list_file"], T["nl"]["gl_file"],
             "css/caresets.css"]


def make_zip(out, zip_path):
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for f in ZIP_FILES:
            z.write(os.path.join(out, *f.split("/")), f)
    print("%s: %s (%d KB)" % (zip_path, ", ".join(ZIP_FILES), os.path.getsize(zip_path) // 1024))


# Shown on the copies of the pages that are not the published ones (/dev/ and
# the branch previews). Added after the zip is made, so it is never sent.
DEV_NOTE = {
    "fr": ("Version de développement (build actuel).", "Le contenu peut encore changer.", "Voir la version publiée"),
    "nl": ("Ontwikkelversie (huidige build).", "De inhoud kan nog wijzigen.", "Naar de gepubliceerde versie"),
}


def mark_dev(out):
    for lang in ("fr", "nl"):
        strong, text, link = DEV_NOTE[lang]
        for name in (T[lang]["list_file"], T[lang]["gl_file"]):
            path = os.path.join(out, name)
            with io.open(path, encoding="utf-8") as fh:
                page = fh.read()
            note = ('<div class="alert alert-warning text-center rounded-0 mb-0" role="note"><strong>%s</strong> %s '
                    '<a class="alert-link" href="%s/inami/%s">%s</a></div>' % (strong, text, SITE, name, link))
            page = page.replace("</head>", '<meta name="robots" content="noindex, nofollow">\n</head>', 1)
            write(path, page.replace("<body>", "<body>\n" + note, 1))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default=os.path.join(ROOT, "_site_inami"))
    ap.add_argument("--zip", help="also write the pages to this zip file")
    ap.add_argument("--dev", action="store_true",
                    help="mark the pages in --out (not those in the zip) as a development version")
    args = ap.parse_args(argv)
    sys.stdout.reconfigure(encoding="utf-8")
    build(args.out)
    if args.zip:
        make_zip(args.out, args.zip)
    if args.dev:
        mark_dev(args.out)


if __name__ == "__main__":
    main()
