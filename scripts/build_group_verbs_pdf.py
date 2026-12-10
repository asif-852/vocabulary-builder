#!/usr/bin/env python3
"""Generate and compile the monochrome Group Verbs & Phrasal Verbs PDF via XeLaTeX."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT / "group_verbs_enhanced.json"
TEX_PATH = ROOT / "group_verbs_enhanced.tex"
BUILD_PDF_PATH = ROOT / "group_verbs_enhanced.pdf"
FINAL_PDF_PATH = ROOT.parent / "Group Verbs - Enhanced Edition.pdf"

LATEX_SPECIAL_MAP = {
    "\\": r"\textbackslash{}",
    "&": r"\&",
    "%": r"\%",
    "$": r"\$",
    "#": r"\#",
    "_": r"\_",
    "{": r"\{",
    "}": r"\}",
    "~": r"\textasciitilde{}",
    "^": r"\textasciicircum{}",
}

LATEX_ESCAPE_RE = re.compile(r"([\\&%$#_{}~^])")
BN_SPAN_RE = re.compile(r"([\u0980-\u09FF]+(?:\s+[\u0980-\u09FF।॥]+)*)")


def escape_latex(text: str) -> str:
    """Escape LaTeX special characters in plain Latin text."""
    return LATEX_ESCAPE_RE.sub(lambda m: LATEX_SPECIAL_MAP[m.group(1)], text)


def tex_format(text: str) -> str:
    """Escape LaTeX specials and wrap contiguous Bengali Unicode spans in \\bn{...}."""
    parts: list[str] = []
    pos = 0
    for m in BN_SPAN_RE.finditer(text):
        if m.start() > pos:
            parts.append(escape_latex(text[pos : m.start()]))
        bn_chunk = m.group(1)
        parts.append(rf"\bn{{{bn_chunk}}}")
        pos = m.end()
    if pos < len(text):
        parts.append(escape_latex(text[pos:]))
    return "".join(parts)


def main() -> int:
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    meta = data["metadata"]
    entries = data["entries"]
    notes = data["notes"]

    notes_by_key: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for n in notes:
        notes_by_key[(n["letter"].upper(), n["baseVerb"].lower())].append(n)

    # Group entries by letter, then by baseVerb preserving canonical order
    by_letter: dict[str, list[dict]] = defaultdict(list)
    for e in entries:
        by_letter[e["letter"].upper()].append(e)

    # Collect major families (>= 3 entries) for the front-matter index
    family_groups_global: dict[tuple[str, str], int] = defaultdict(int)
    for e in entries:
        family_groups_global[(e["letter"].upper(), e["baseVerb"].lower())] += 1
    major_families = sorted(
        [(bv, letter, cnt) for (letter, bv), cnt in family_groups_global.items() if cnt >= 3],
        key=lambda x: (x[1], x[0]),
    )

    lines: list[str] = []
    w = lines.append

    # Preamble
    w(r"\documentclass[10pt,a4paper]{article}")
    w(r"\usepackage[top=16.5mm,bottom=16.5mm,left=14.5mm,right=14.5mm,headsep=5mm,footskip=7mm]{geometry}")
    w(r"\usepackage{fontspec}")
    w(r"\usepackage{xcolor}")
    w(r"\usepackage{fancyhdr}")
    w(r"\usepackage{lastpage}")
    w(r"\usepackage{needspace}")
    w(r"\usepackage{enumitem}")
    w(r"\usepackage{multicol}")
    w(r"\usepackage{tabularx}")
    w(r"\usepackage{booktabs}")
    w(r"\usepackage[hidelinks,pdftitle={Group Verbs and Phrasal Verbs - Enhanced Edition},pdfauthor={Vocabulary Builder}]{hyperref}")
    w("")
    w(r"\setmainfont{Roboto}")
    w(r"\setsansfont{Roboto}")
    w(r"\setmonofont{Roboto Mono}")
    w(r"\newfontfamily\bnfont[Script=Bengali,Scale=1.04]{Kalpurush}")
    w(r"\newcommand{\bn}[1]{{\bnfont #1}}")
    w("")
    w(r"\setlength{\parindent}{0pt}")
    w(r"\setlength{\parskip}{0pt}")
    w(r"\renewcommand{\arraystretch}{1.15}")
    w(r"\emergencystretch=1.5em")
    w("")
    w(r"\pagestyle{fancy}")
    w(r"\fancyhf{}")
    w(r"\fancyhead[L]{\small\textit{Group Verbs \& Phrasal Verbs --- Enhanced Edition}}")
    w(r"\fancyhead[R]{\small\textbf{\rightmark}}")
    w(r"\renewcommand{\headrulewidth}{0.4pt}")
    w(r"\fancyfoot[C]{\small Page \thepage\ of \pageref{LastPage}}")
    w(r"\renewcommand{\footrulewidth}{0pt}")
    w("")
    w(r"\fancypagestyle{plain}{%")
    w(r"  \fancyhf{}%")
    w(r"  \fancyfoot[C]{\small Page \thepage\ of \pageref{LastPage}}%")
    w(r"  \renewcommand{\headrulewidth}{0pt}%")
    w(r"}")
    w("")
    # Clean reusable macros
    w(r"\newcommand{\entryrule}{\par\vspace{2.5pt}\noindent{\color{gray!35}\rule{\linewidth}{0.3pt}}\par\vspace{3pt}}")
    w(r"\newcommand{\letterbanner}[2]{%")
    w(r"  \needspace{10\baselineskip}%")
    w(r"  \markright{Letter #1}%")
    w(r"  \vspace{6pt}%")
    w(r"  \noindent\begin{tabularx}{\linewidth}{@{}Xr@{}}")
    w(r"    {\Large\textbf{LETTER #1}} & {\small #2} \\")
    w(r"  \end{tabularx}%")
    w(r"  \par\vspace{-2pt}\noindent\rule{\linewidth}{1.1pt}\par\vspace{5pt}%")
    w(r"}")
    w(r"\newcommand{\familybanner}[3]{%")
    w(r"  \phantomsection\label{fam:#1}% ")
    w(r"  \needspace{6\baselineskip}%")
    w(r"  \vspace{4pt}%")
    w(r"  \noindent\colorbox{gray!10}{\parbox{\dimexpr\linewidth-2\fboxsep\relax}{%")
    w(r"    \textbf{\MakeUppercase{#2}} \hfill {\small (#3 entries)}%")
    w(r"  }}%")
    w(r"  \par\vspace{-1pt}\noindent\rule{\linewidth}{0.6pt}\par\vspace{4pt}%")
    w(r"}")
    w(r"\newcommand{\notebox}[2]{%")
    w(r"  \needspace{6\baselineskip}%")
    w(r"  \vspace{3pt}%")
    w(r"  \noindent\fbox{\colorbox{gray!6}{\parbox{\dimexpr\linewidth-2\fboxsep-2\fboxrule\relax}{%")
    w(r"    {\small\textbf{#1}}\par\vspace{2pt}% ")
    w(r"    {\footnotesize #2}%")
    w(r"  }}}\par\vspace{5pt}%")
    w(r"}")
    w("")
    w(r"\begin{document}")
    w(r"\thispagestyle{plain}")
    w("")

    # Front Matter / Title Block
    w(r"\begin{center}")
    w(r"  {\LARGE\textbf{GROUP VERBS \& PHRASAL VERBS}}\\[3pt]")
    w(r"  {\large\textbf{Enhanced Exam \& Everyday Reference Edition}}\\[4pt]")
    w(r"  {\small Comprehensive Bilingual (English -- Bangla) Compilation Built on \textit{Master English} + Modern Exam \& Everyday Corpus}")
    w(r"\end{center}")
    w(r"\vspace{2pt}\noindent\rule{\linewidth}{1.2pt}\par\vspace{6pt}")
    w("")

    # Summary Table
    w(r"\noindent\begin{tabularx}{\linewidth}{@{}l X l X@{}}")
    w(r"\toprule")
    w(rf"\textbf{{Total Group Verbs:}} & {meta['totalEntries']} & \textbf{{Master English Core:}} & {meta['masterEnglishCoreEntries']} (100\% preserved) \\")
    w(rf"\textbf{{Total Numbered Senses:}} & {meta['totalSenses']} & \textbf{{Newly Added Entries:}} & {meta['newlyAddedEntries']} (practical \& exam verbs) \\")
    w(rf"\textbf{{Multi-Meaning Entries:}} & {meta['multiSenseEntries']} & \textbf{{Major Verb Families:}} & {meta['majorVerbFamilies']} (≥ 3 entries each) \\")
    w(r"\bottomrule")
    w(r"\end{tabularx}")
    w(r"\vspace{6pt}")
    w("")

    # Notation & How to Use Box
    w(r"\noindent\fbox{\colorbox{gray!6}{\parbox{\dimexpr\linewidth-2\fboxsep-2\fboxrule\relax}{%")
    w(r"  {\small\textbf{How to Use This Reference \& Notation Guide}}\par\vspace{2pt}%")
    w(r"  {\footnotesize ")
    w(r"  \textbf{Organization:} Arranged strictly A--Z by base verb. Verbs with 3 or more forms appear under a shaded family banner; smaller verbs appear seamlessly in exact alphabetical order.\quad ")
    w(r"  \textbf{Multiple Meanings:} Polysemous verbs list senses \textbf{1, 2, 3\dots} from most frequent/exam-critical first, each with its own English definition, Bangla meaning, and example sentence.\quad ")
    w(r"  \textbf{Abbreviations:} \textbf{sb} = somebody; \textbf{sth} = something; \textbf{(/)} = interchangeable particles; \textbf{(word)} = optional complement.")
    w(r"  }%")
    w(r"}}}\par\vspace{8pt}")
    w("")

    # Quick Index of Major Verb Families
    idx_cols = 5 if len(major_families) > 132 else 4
    idx_size = r"\scriptsize" if idx_cols == 5 else r"\footnotesize"
    idx_itemsep = "0.5pt" if len(major_families) > 116 else "1pt"
    w(r"{\normalsize\textbf{Quick Index of Major Verb Families}} {\small (clickable page references)}\par\vspace{2pt}")
    w(r"\noindent\rule{\linewidth}{0.6pt}\par\vspace{2pt}")
    w(rf"\begin{{multicols}}{{{idx_cols}}}")
    w(idx_size)
    w(rf"\begin{{itemize}}[leftmargin=0pt,itemsep={idx_itemsep},parsep=0pt,label={{}}]")
    for bv, _letter, cnt in major_families:
        label_id = re.sub(r"[^a-z0-9]", "", bv)
        w(rf"  \item \textbf{{\MakeUppercase{{{escape_latex(bv)}}}}} ({cnt}) \dotfill\ p.\pageref{{fam:{label_id}}}")
    w(r"\end{itemize}")
    w(r"\end{multicols}")
    w(r"\newpage")
    w("")

    # Body A-Z
    for letter in sorted(by_letter.keys()):
        letter_entries = by_letter[letter]
        letter_senses = sum(len(e["senses"]) for e in letter_entries)
        e_word = "entry" if len(letter_entries) == 1 else "entries"
        s_word = "sense" if letter_senses == 1 else "senses"
        w(rf"\letterbanner{{{letter}}}{{{len(letter_entries)} {e_word} · {letter_senses} {s_word}}}")

        # Group by baseVerb in order
        ordered_families: list[tuple[str, list[dict]]] = []
        fam_map: dict[str, list[dict]] = defaultdict(list)
        for e in letter_entries:
            bv = e["baseVerb"].lower()
            if bv not in fam_map:
                ordered_families.append((bv, fam_map[bv]))
            fam_map[bv].append(e)

        for bv, fam_entries in ordered_families:
            is_major = len(fam_entries) >= 3
            if is_major:
                label_id = re.sub(r"[^a-z0-9]", "", bv)
                w(rf"\familybanner{{{label_id}}}{{{escape_latex(bv)}}}{{{len(fam_entries)}}}")

            for e_idx, entry in enumerate(fam_entries):
                hw = tex_format(entry["headword"])
                senses = entry["senses"]
                if len(senses) == 1:
                    s = senses[0]
                    en = tex_format(s["meaningEn"])
                    bn = tex_format(s["meaningBn"])
                    ex = tex_format(s["example"])
                    w(r"\needspace{3\baselineskip}%")
                    w(rf"\noindent\textbf{{{hw}}} --- {en} ({bn})\\")
                    w(rf"\hspace*{{1.1em}}{{\small\textit{{Ex:}} {ex}}}")
                else:
                    w(r"\needspace{5\baselineskip}%")
                    w(rf"\noindent\textbf{{{hw}}}")
                    w(r"\begin{enumerate}[leftmargin=1.6em,topsep=1.5pt,itemsep=1.5pt,parsep=0pt,label=\textbf{\arabic*.}]")
                    for s in senses:
                        en = tex_format(s["meaningEn"])
                        bn = tex_format(s["meaningBn"])
                        ex = tex_format(s["example"])
                        w(rf"  \item {en} ({bn}) --- \textit{{{ex}}}")
                    w(r"\end{enumerate}")

                w(r"\entryrule")

            # Render any contrast notes attached to this baseVerb
            for note in notes_by_key.get((letter, bv), []):
                ntitle = tex_format(note["title"])
                nbody = tex_format(note["body"])
                w(rf"\notebox{{{ntitle}}}{{{nbody}}}")

    w(r"\end{document}")

    TEX_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote LaTeX source: {TEX_PATH}")

    # Compile twice via XeLaTeX for accurate \pageref and LastPage
    for pass_num in (1, 2):
        print(f"Running xelatex pass {pass_num}/2...")
        proc = subprocess.run(
            ["xelatex", "-interaction=nonstopmode", "-halt-on-error", TEX_PATH.name],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if proc.returncode != 0:
            print(f"XeLaTeX failed on pass {pass_num} with code {proc.returncode}")
            print(proc.stdout[-2500:])
            print(proc.stderr[-1000:])
            return proc.returncode

    shutil.copy2(BUILD_PDF_PATH, FINAL_PDF_PATH)
    print(f"Copied final PDF to: {FINAL_PDF_PATH}")

    # Log inspection
    log_path = ROOT / "group_verbs_enhanced.log"
    if log_path.exists():
        log_text = log_path.read_text(encoding="utf-8", errors="replace")
        missing_chars = [ln for ln in log_text.splitlines() if "Missing character" in ln]
        undef_refs = [ln for ln in log_text.splitlines() if "undefined" in ln.lower() and "reference" in ln.lower()]
        overfull = [ln for ln in log_text.splitlines() if "Overfull \\hbox" in ln]
        print(f"Log summary -> Missing chars: {len(missing_chars)}, Undefined refs: {len(undef_refs)}, Overfull hboxes: {len(overfull)}")
        if missing_chars:
            for mc in missing_chars[:10]:
                print("  Missing:", mc)
        if overfull:
            bad = []
            for ov in overfull:
                m = re.search(r"\(([0-9.]+)pt too wide\)", ov)
                if m and float(m.group(1)) > 12.0:
                    bad.append(ov)
            print(f"  Overfull >12pt: {len(bad)}")
            for b in bad[:10]:
                print("   ", b)

    # Clean intermediate LaTeX artifacts in scripts/
    for ext in (".aux", ".log", ".out"):
        p = ROOT / f"group_verbs_enhanced{ext}"
        if p.exists():
            p.unlink()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
