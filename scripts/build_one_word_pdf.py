#!/usr/bin/env python3
"""Generate and compile the monochrome One Word Substitution PDF via XeLaTeX."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT / "one_word_enhanced.json"
TEX_PATH = ROOT / "one_word_enhanced.tex"
BUILD_PDF_PATH = ROOT / "one_word_enhanced.pdf"
FINAL_PDF_PATH = ROOT.parent / "One Word Substitution - Enhanced Edition.pdf"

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
BN_SPAN_RE = re.compile(
    r"([\u0980-\u09FF\u200C\u200D]+(?:\s+[\u0980-\u09FF\u200C\u200D।॥]+)*)"
)


def escape_latex(text: str) -> str:
    """Escape LaTeX special characters in plain Latin text."""
    escaped = LATEX_ESCAPE_RE.sub(lambda m: LATEX_SPECIAL_MAP[m.group(1)], text)
    escaped = escaped.replace("—", "---").replace("–", "--").replace("≥", r"$\ge$")
    return escaped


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
    groups = data["groups"]
    roots = data["rootsAppendix"]

    lines: list[str] = []
    w = lines.append

    # Preamble
    w(r"\documentclass[10pt,a4paper]{article}")
    w(r"\usepackage[top=16.5mm,bottom=16.5mm,left=14.5mm,right=14.5mm,headsep=5mm,footskip=7mm]{geometry}")
    w(r"\usepackage{fontspec}")
    w(r"\usepackage{xcolor}")
    w(r"\usepackage{colortbl}")
    w(r"\usepackage{fancyhdr}")
    w(r"\usepackage{lastpage}")
    w(r"\usepackage{needspace}")
    w(r"\usepackage{enumitem}")
    w(r"\usepackage{multicol}")
    w(r"\usepackage{array}")
    w(r"\usepackage{tabularx}")
    w(r"\usepackage{longtable}")
    w(r"\usepackage{booktabs}")
    w(r"\usepackage[hidelinks,pdftitle={One Word Substitution - Enhanced Edition},pdfauthor={Vocabulary Builder}]{hyperref}")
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
    w(r"\fancyhead[L]{\small\textit{One Word Substitution --- Enhanced Edition}}")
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
    w(r"\newcommand{\entryrule}{\par\vspace{2.4pt}\noindent{\color{gray!35}\rule{\linewidth}{0.3pt}}\par\vspace{2.8pt}}")
    w(r"\newcommand{\groupbanner}[5]{%")
    w(r"  \phantomsection\label{grp:#1}% ")
    w(r"  \needspace{10\baselineskip}%")
    w(r"  \markright{#3}% ")
    w(r"  \vspace{6pt}%")
    w(r"  \noindent\colorbox{gray!10}{\parbox{\dimexpr\linewidth-2\fboxsep\relax}{%")
    w(r"    {\large\textbf{GROUP #2: \MakeUppercase{#3}}} \hfill {\small (#5)}% ")
    w(r"  }}%")
    w(r"  \par\vspace{2pt}{\small\textit{#4}}%")
    w(r"  \par\vspace{1pt}\noindent\rule{\linewidth}{1.0pt}\par\vspace{5pt}%")
    w(r"}")
    w(r"\newcommand{\appbanner}[4]{%")
    w(r"  \phantomsection\label{app:#1}% ")
    w(r"  \needspace{10\baselineskip}%")
    w(r"  \markright{#2}% ")
    w(r"  \vspace{6pt}%")
    w(r"  \noindent\colorbox{gray!10}{\parbox{\dimexpr\linewidth-2\fboxsep\relax}{%")
    w(r"    {\large\textbf{\MakeUppercase{#2}}} \hfill {\small (#4)}% ")
    w(r"  }}%")
    w(r"  \par\vspace{2pt}{\small\textit{#3}}%")
    w(r"  \par\vspace{1pt}\noindent\rule{\linewidth}{1.0pt}\par\vspace{5pt}%")
    w(r"}")
    w(r"\newcommand{\subletter}[1]{%")
    w(r"  \needspace{5\baselineskip}%")
    w(r"  \vspace{3pt}%")
    w(r"  \noindent\colorbox{gray!8}{\parbox{\dimexpr\linewidth-2\fboxsep\relax}{%")
    w(r"    \textbf{LETTER #1}% ")
    w(r"  }}%")
    w(r"  \par\vspace{-1pt}\noindent\rule{\linewidth}{0.5pt}\par\vspace{4pt}%")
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
    w(r"  {\LARGE\textbf{ONE WORD SUBSTITUTION}}\\[3pt]")
    w(r"  {\large\textbf{Enhanced Exam \& Modern Reference Edition}}\\[4pt]")
    w(r"  {\small Comprehensive Bilingual (English -- Bangla) Compilation Built on Core Exam + Modern Competitive Corpus}")
    w(r"\end{center}")
    w(r"\vspace{2pt}\noindent\rule{\linewidth}{1.2pt}\par\vspace{6pt}")
    w("")

    # Summary Table
    w(r"\noindent\begin{tabularx}{\linewidth}{@{}l X l X@{}}")
    w(r"\toprule")
    w(rf"\textbf{{Total Entries:}} & {meta['totalEntries']} & \textbf{{Core Exam Entries:}} & {meta['coreExamEntries']} (100\% preserved) \\")
    w(rf"\textbf{{Thematic Groups:}} & {meta['totalGroups']} & \textbf{{Newly Added Entries:}} & {meta['newlyAddedEntries']} (modern \& exam high-yield) \\")
    w(rf"\textbf{{Contrast Notes:}} & {meta['totalNotes']} & \textbf{{Bonus Roots (Appendix):}} & {meta['totalRoots']} Greek/Latin roots \& affixes \\")
    w(r"\bottomrule")
    w(r"\end{tabularx}")
    w(r"\vspace{6pt}")
    w("")

    # Notation & How to Use Box
    w(r"\noindent\fbox{\colorbox{gray!6}{\parbox{\dimexpr\linewidth-2\fboxsep-2\fboxrule\relax}{%")
    w(r"  {\small\textbf{How to Use This Reference \& Notation Guide}}\par\vspace{2pt}%")
    w(r"  {\footnotesize ")
    w(r"  \textbf{Organization:} Arranged into 18 focused thematic groups --- covering Persons, Medical, Religion, Sciences, Government, -cide, Literature, Places, Marriage, Capability Adjectives, Animals, Phobias/Manias, Time/Numbers/Omni-, Economy/Tech, Miscellaneous (A--Z), Sounds, and Young Ones/Collectives --- plus a Greek/Latin Roots Appendix.\quad ")
    w(r"  \textbf{Entry Format:} Each standard entry lists the bold headword, part of speech (\textit{n.}, \textit{adj.}, \textit{v.}, \textit{adv.}), concise English substitution definition, Bangla meaning, and an illustrative example sentence.\quad ")
    w(r"  \textbf{Contrast Boxes:} Each group concludes with a shaded box highlighting frequently confused pairs and high-trap exam distinctions.")
    w(r"  }%")
    w(r"}}}\par\vspace{8pt}")
    w("")

    # Quick Index of Thematic Groups & Appendix
    w(r"{\normalsize\textbf{Quick Index of Thematic Groups \& Appendix}} {\small (clickable page references)}\par\vspace{2pt}")
    w(r"\noindent\rule{\linewidth}{0.6pt}\par\vspace{2pt}")
    w(r"\begin{multicols}{2}")
    w(r"\footnotesize")
    w(r"\begin{itemize}[leftmargin=0pt,itemsep=1.6pt,parsep=0pt,label={}]")
    for g in groups:
        if g["layout"] == "standard":
            cnt = len(g["entries"])
        else:
            cnt = sum(len(s["rows"]) for s in g["subsections"])
        gid = g["id"]
        gtitle = escape_latex(g["shortTitle"])
        w(rf"  \item \textbf{{{g['order']}. {gtitle}}} ({cnt}) \dotfill\ p.\pageref{{grp:{gid}}}")
    w(rf"  \item \textbf{{App. Greek \& Latin Roots}} ({len(roots)}) \dotfill\ p.\pageref{{app:roots}}")
    w(r"\end{itemize}")
    w(r"\end{multicols}")
    w(r"\newpage")
    w("")

    # Body: 18 Thematic Groups
    for g in groups:
        gid = g["id"]
        order = g["order"]
        title = escape_latex(g["title"])
        short_title = escape_latex(g["shortTitle"])
        subtitle = escape_latex(g["subtitle"])

        if g["layout"] == "standard":
            entries = g["entries"]
            cnt_str = f"{len(entries)} entries"
            w(rf"\groupbanner{{{gid}}}{{{order}}}{{{short_title}}}{{{subtitle}}}{{{cnt_str}}}")
            # Full group title line if shortTitle differs
            if short_title.lower() != title.lower():
                w(rf"{{\small\textbf{{Section Scope:}} {title}}}\par\vspace{{4pt}}")

            use_subletters = gid == "miscellaneous"
            current_letter = ""
            for entry in entries:
                hw_raw = entry["headword"]
                if use_subletters:
                    first_ch = hw_raw[0].upper()
                    if first_ch != current_letter:
                        current_letter = first_ch
                        w(rf"\subletter{{{current_letter}}}")
                hw = tex_format(hw_raw)
                pos = escape_latex(entry["pos"])
                defn = tex_format(entry["definition"])
                bn = tex_format(entry["meaningBn"])
                ex = tex_format(entry["example"])
                w(r"\needspace{3\baselineskip}%")
                w(rf"\noindent\textbf{{{hw}}} {{\footnotesize\textit{{({pos})}}}} --- {defn} ({bn})\\")
                w(rf"\hspace*{{1.1em}}{{\small\textit{{Ex:}} {ex}}}")
                w(r"\entryrule")

        elif g["layout"] == "pair_table":
            total_rows = sum(len(s["rows"]) for s in g["subsections"])
            cnt_str = f"{total_rows} entries"
            if gid == "sounds":
                w(r"\clearpage")
            w(rf"\groupbanner{{{gid}}}{{{order}}}{{{short_title}}}{{{subtitle}}}{{{cnt_str}}}")
            if short_title.lower() != title.lower():
                w(rf"{{\small\textbf{{Section Scope:}} {title}}}\par\vspace{{4pt}}")

            for sub in g["subsections"]:
                stitle = tex_format(sub["title"])
                c1 = escape_latex(sub["col1Header"])
                c2 = escape_latex(sub["col2Header"])
                w(r"\needspace{8\baselineskip}%")
                w(rf"\vspace{{3pt}}\noindent\textbf{{{stitle}}} ({len(sub['rows'])} pairs)\par\vspace{{2pt}}")
                w(r"\begingroup\renewcommand{\arraystretch}{1.05}")
                w(r"\begin{longtable}{@{}>{\raggedright\arraybackslash}p{4.0cm} >{\raggedright\arraybackslash}p{4.2cm} >{\raggedright\arraybackslash}p{3.5cm} >{\raggedright\arraybackslash}p{4.4cm}@{}}")
                w(r"\toprule")
                w(rf"\textbf{{{c1}}} & \textbf{{Bangla}} & \textbf{{{c2}}} & \textbf{{Bangla}} \\")
                w(r"\midrule")
                w(r"\endfirsthead")
                w(r"\toprule")
                w(rf"\textbf{{{c1}}} & \textbf{{Bangla}} & \textbf{{{c2}}} & \textbf{{Bangla}} \\")
                w(r"\midrule")
                w(r"\endhead")
                w(r"\bottomrule")
                w(r"\endfoot")
                rows = sub["rows"]
                for r_idx, row in enumerate(rows):
                    s_en = tex_format(row["subjectEn"])
                    s_bn = tex_format(row["subjectBn"])
                    t_en = tex_format(row["termEn"])
                    t_bn = tex_format(row["termBn"])
                    w(rf"{s_en} & {s_bn} & \textbf{{{t_en}}} & {t_bn} \\")
                    if r_idx < len(rows) - 1:
                        w(r"\arrayrulecolor{gray!25}\hline\arrayrulecolor{black}")
                w(r"\end{longtable}")
                w(r"\endgroup")
                w(r"\vspace{2pt}")

        for note in g.get("notes", []):
            ntitle = tex_format(note["title"])
            nbody = tex_format(note["body"])
            w(rf"\notebox{{{ntitle}}}{{{nbody}}}")

    # Appendix: Greek & Latin Roots
    w(r"\clearpage")
    w(
        rf"\appbanner{{roots}}{{Appendix: Greek \& Latin Roots \& Affixes}}"
        rf"{{High-yield word roots, prefixes, and suffixes for rapid decoding in exams}}"
        rf"{{{len(roots)} roots}}"
    )
    w(r"\begingroup\renewcommand{\arraystretch}{1.07}")
    w(r"\begin{longtable}{@{}>{\raggedright\arraybackslash}p{2.7cm} >{\raggedright\arraybackslash}p{1.5cm} >{\raggedright\arraybackslash}p{5.3cm} >{\raggedright\arraybackslash}p{6.6cm}@{}}")
    w(r"\toprule")
    w(r"\textbf{Root / Affix} & \textbf{Origin} & \textbf{Meaning (English \& Bangla)} & \textbf{Key Exam Examples} \\")
    w(r"\midrule")
    w(r"\endfirsthead")
    w(r"\toprule")
    w(r"\textbf{Root / Affix} & \textbf{Origin} & \textbf{Meaning (English \& Bangla)} & \textbf{Key Exam Examples} \\")
    w(r"\midrule")
    w(r"\endhead")
    w(r"\bottomrule")
    w(r"\endfoot")
    for r_idx, item in enumerate(roots):
        rt = tex_format(item["root"])
        orig = escape_latex(item["origin"])
        m_en = tex_format(item["meaningEn"])
        m_bn = tex_format(item["meaningBn"])
        exs = tex_format(item["examples"])
        w(rf"\textbf{{{rt}}} & {{\small {orig}}} & {m_en} ({m_bn}) & {{\small {exs}}} \\")
        if r_idx < len(roots) - 1:
            w(r"\arrayrulecolor{gray!25}\hline\arrayrulecolor{black}")
    w(r"\end{longtable}")
    w(r"\endgroup")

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
    log_path = ROOT / "one_word_enhanced.log"
    if log_path.exists():
        log_text = log_path.read_text(encoding="utf-8", errors="replace")
        missing_chars = [ln for ln in log_text.splitlines() if "Missing character" in ln]
        undef_refs = [ln for ln in log_text.splitlines() if "undefined" in ln.lower() and "reference" in ln.lower()]
        overfull = [ln for ln in log_text.splitlines() if "Overfull \\hbox" in ln]
        print(f"Log summary -> Missing chars: {len(missing_chars)}, Undefined refs: {len(undef_refs)}, Overfull hboxes: {len(overfull)}")
        if missing_chars:
            for mc in missing_chars[:15]:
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
        p = ROOT / f"one_word_enhanced{ext}"
        if p.exists():
            p.unlink()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
