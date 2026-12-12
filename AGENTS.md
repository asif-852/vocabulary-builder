# Repository Guidelines for AI Agents

## 1. Project Overview & Environment
- **App**: Bilingual (English–Bangla) Vocabulary & Expressions mastery app built with **React 18**, **TypeScript 5.7**, and **Vite 6**.
- **Commands**:
  - `npm run dev` — starts the local Vite dev server (never kill or restart an already-running dev server unless explicitly asked).
  - `npm run build` — runs `tsc && vite build`; must exit `0` after every code or dataset change.
- **Shell (Windows PowerShell 5.1)**:
  - Do not use `&&` or `||`; chain commands with `;` and check `$LASTEXITCODE`.
  - Never pass multi-line code directly inside `python -c "..."`; pipe scripts via `@' ... '@ | python -`.

---

## 2. Source Confidentiality & Public Hygiene (Strict)
- **Never expose internal source names** (reference books, publishers, prep websites, authors, PDF filenames, or private local folders) anywhere in tracked repository files — including UI strings, code comments, JSON fields/metadata keys, Python/TS script names, documentation, or git commit messages.
- **Keep raw source materials untracked**: Never `git add` raw reference PDFs, extracted transcriptions, or internal source-comparison notes.
- **No exam tags in questions**: Strip exam names and years from practice stems and options.
- **Neutral terminology only**: In scripts, schemas, and metadata, use generic labels such as `coreExam`, `previousExam`, `authored`, or `extended`.

---

## 3. Architecture & Corpus Registration
- **Navigation (`src/data/catalog.ts`)**:
  - **Word Libraries**: `gre333`, `wordsmart1`, `wordsmart2`
  - **Expressions & Usage**: `idioms` (paired with `foreign`), `prepositions`, `groupverbs`, `oneword`
- **Critical ID Invariant**:
  - `VocabSourceId` values must contain **no hyphens** (`src/hooks/useFavourites.ts` groups favourites via `id.split('-')[0]`).
  - Preserve canonical `VocabWord.id` assignments across dataset rebuilds so persisted `localStorage` study progress and favourites remain valid.
- **Source Registration Checklist**:
  1. `src/data/vocabSchema.ts` — `VocabSourceId` and schema types (`VocabWord`, `SentenceCompletionQuestion`).
  2. `src/data/favourites.ts` & `src/hooks/useFavourites.ts` — ID regex validation & favourites bucket.
  3. `src/data/catalog.ts`, `src/data/index.ts`, `src/warmup.ts` — sidebar metadata, set helpers, lazy JSON URLs, and background warmup.
  4. `src/App.tsx`, `src/components/HomeView.tsx`, `src/components/LetterHubView.tsx`, `src/components/SetHubView.tsx`, `src/components/FavouritesHubView.tsx`, `src/components/StudyView.tsx`, `src/components/practice/*` — view navigation and UI integration.

---

## 4. Content, Practice & Validation Standards
- **Bengali Text**: Use clean standard Unicode Bengali (`\u0980`–`\u09FF`) with `.bangla-text` (Kalpurush font), zero Bijoy conversion artifacts, and no outer wrapping parentheses in `examples[*].bn` (`StudyView.tsx` adds parentheses automatically).
- **Group Verbs & Prepositions Practice**:
  - Sentence Completion only (`4` options A–D, no per-option Bangla breakdown).
  - For Group Verbs MCQs, keep the inflected verb (and separable object where applicable) inside the sentence before `_____` and test only the particle(s)/preposition(s) in the 4 options (allow only minimal genuine non-particle exceptions, and preserve existing previous-exam items as-is).
  - Never include interchangeable option pairs (`on/upon`, `round/around`, `toward/towards`) together as distractors.
  - Deterministically balance MCQ `correctIndex` across `0..3` via SHA-256 hashing.
  - Multi-meaning Group Verbs have `1` dedicated question per sense (`sentenceCompletions`) with exact `senseMeaningEn` / `senseMeaningBn` explanations and round-robin anti-adjacency ordering in `SentenceCompletionMode.tsx`.
- **Pipeline & Validation Scripts**:
  - Idioms & Foreign: `python scripts/validate_idioms_data.py`
  - Appropriate Preposition: `python scripts/build_prepositions_catalog.py` & `python scripts/validate_prepositions_data.py`
  - Group Verbs: `python scripts/validate_group_verbs.py`, `python scripts/build_group_verbs_catalog.py`, and `python scripts/validate_group_verbs_app.py`
  - One Word Substitution: `python scripts/validate_one_word.py`, `python scripts/build_one_word_catalog.py`, and `python scripts/validate_one_word_app.py`
  - Every validator must pass with `0` errors before building or committing.

---

## 5. UI & Mobile Styling Guidelines
- **Study Card Zero-Jump Stability**: Keep `.study-card` (`min-height: 380px`) and the top-left headword anchored in place when toggling `Explanation on / off` (`Space` or `E`).
- **Mobile (`<= 640px`) Parity**: Maintain consistent sizing across Expressions & Usage study cards (`.phrase-expression-heading` / `.prep-expression-heading` at `1.38rem`, `.phrase-bangla-inline` / `.prep-bangla-inline` at `1.05rem`, `Meaning:` at `1.05rem`, `.gv-other-item` at `0.95rem`), with zero horizontal overflow or overlap with the top-right favourite button.
- **No Em Dashes on the App**: Never use em dashes (`U+2014`) on any main UI interface, navigation heading, tier/set label, CSS/TSX string, or practice prompt (use `·`, `:`, `|`, or `_____` for blanks instead). Only rare existing prose dashes inside legacy study-card sentences are acceptable; never introduce em dashes into new app UI or data.
