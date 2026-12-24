# Repository Guidelines for AI Agents

## 1. Project Overview & Environment
- **App**: Bilingual (English–Bangla) Vocabulary & Expressions mastery app built with **React 18**, **TypeScript 5.7**, and **Vite 6**.
- **Commands**:
  - `npm run dev` — starts the local Vite dev server (never kill or restart an already-running dev server unless explicitly asked).
  - `npm run build` — runs `tsc && vite build`; must exit `0` after every code or dataset change.
- **Shell (Windows PowerShell 5.1)**:
  - Do not use `&&` or `||`; chain commands with `;` and check `$LASTEXITCODE`.
  - Never pass multi-line code directly inside `python -c "..."`; pipe scripts via `@' ... '@ | python -`.
- **Agent Replies (No Bengali Script)**:
  - Never include Bengali Unicode script (`\u0980`–`\u09FF`) when replying to the user, because the terminal cannot render Bengali characters properly; always use Banglish transliteration (e.g., `bagdhara`, `ek kothay prokash`, `biporit shobdo`, `shobdartho`, `somarthok shobdo`, `somoccharito shobdo`) in chat replies while keeping standard Unicode Bengali inside app code and datasets.

---

## 2. Source Confidentiality & Public Hygiene (Strict)
- **Never expose internal source names** (reference books, publishers, prep websites, authors, PDF filenames, or private local folders) anywhere in tracked repository files — including UI strings, code comments, JSON fields/metadata keys, Python/TS script names, documentation, or git commit messages.
- **Keep raw source materials untracked**: Never `git add` raw reference PDFs, extracted transcriptions, or internal source-comparison notes.
- **No exam tags in questions**: Strip exam names and years from practice stems and options.
- **Neutral terminology only**: In scripts, schemas, and metadata, use generic labels such as `coreExam`, `previousExam`, `authored`, or `extended`.
- **Pure Vocabulary Libraries Exception**: Well-known public library/publisher names intentionally shown in the pure English word libraries (`gre333`, `wordsmart1`, `wordsmart2`, e.g., in `src/data/catalog.ts`) are kept intentionally and have no confidentiality restriction. Strict source confidentiality continues to apply to all other sections (Expressions & Usage, Bangla Birochon, internal prep books, websites, PDFs, and local folders).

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
- **Bengali Text**: Use clean standard Unicode Bengali (`\u0980`–`\u09FF`) with `.bangla-text` (Kalpurush font for UI and study cards; Tiro Bangla for Bangla practice cards via `.practice-card.is-bangla-exam`), zero Bijoy conversion artifacts, and no outer wrapping parentheses in `examples[*].bn` (`StudyView.tsx` adds parentheses automatically).
- **Group Verbs & Prepositions Practice**:
  - Sentence Completion only (`4` options A–D, no per-option Bangla breakdown).
  - For Group Verbs MCQs, keep the inflected verb (and separable object where applicable) inside the sentence before `_____` and test only the particle(s)/preposition(s) in the 4 options (allow only minimal genuine non-particle exceptions, and preserve existing previous-exam items as-is).
  - Never include interchangeable option pairs (`on/upon`, `round/around`, `toward/towards`) together as distractors.
  - Deterministically balance MCQ `correctIndex` across `0..3` via SHA-256 hashing.
  - Multi-meaning Group Verbs have `1` dedicated question per sense (`sentenceCompletions`) with exact `senseMeaningEn` / `senseMeaningBn` explanations and round-robin anti-adjacency ordering in `SentenceCompletionMode.tsx`.
- **Pipeline & Validation Scripts**:
  - Pure Vocabulary Libraries: `python scripts/validate_vocab_books.py`
  - Idioms & Foreign: `python scripts/validate_idioms_data.py`
  - Appropriate Preposition: `python scripts/build_prepositions_catalog.py` & `python scripts/validate_prepositions_data.py`
  - Group Verbs: `python scripts/validate_group_verbs.py`, `python scripts/build_group_verbs_catalog.py`, and `python scripts/validate_group_verbs_app.py`
  - One Word Substitution: `python scripts/validate_one_word.py`, `python scripts/build_one_word_catalog.py`, and `python scripts/validate_one_word_app.py`
  - Bagdhara: `python scripts/build_bagdhara_catalog.py` & `python scripts/validate_bagdhara.py`
  - Somoccharito Shobdo: `python scripts/build_somoccharito_catalog.py` & `python scripts/validate_somoccharito.py`
  - Ek Kothay Prokash: `python scripts/build_ekkothay_catalog.py` & `python scripts/validate_ekkothay.py`
  - Somarthok Shobdo: `python scripts/build_somarthok_catalog.py` & `python scripts/validate_somarthok.py`
  - Shobdartho: `python scripts/build_shobdartho_catalog.py` & `python scripts/validate_shobdartho.py`
  - Biporit Shobdo: `python scripts/build_biporit_catalog.py` & `python scripts/validate_biporit.py`
  - Every validator must pass with `0` errors before building or committing.

---

## 5. UI & Mobile Styling Guidelines
- **Study Card Zero-Jump Stability**: Keep `.study-card` (`min-height: 380px`) and the top-left headword anchored in place when toggling `Explanation on / off` (`Space` or `E`).
- **Mobile (`<= 640px`) Parity**: Maintain consistent sizing across Expressions & Usage study cards (`.phrase-expression-heading` / `.prep-expression-heading` at `1.38rem`, `.phrase-bangla-inline` / `.prep-bangla-inline` at `1.05rem`, `Meaning:` at `1.05rem`, `.gv-other-item` at `0.95rem`), with zero horizontal overflow or overlap with the top-right favourite button.
- **No Em Dashes on the App**: Never use em dashes (`U+2014`) on any main UI interface, navigation heading, tier/set label, CSS/TSX string, or practice prompt (use `·`, `:`, `|`, or `_____` for blanks instead). Only rare existing prose dashes inside legacy study-card sentences are acceptable; never introduce em dashes into new app UI or data.

---

## 6. Bangla Birochon Architecture & UI Preferences
- **Bilingual Universe Switcher & Sidebar Order**:
  - `English` is the default universe. On Web (`> 860px`), show two compact universe cards (`English` / `Bangla`) in the top-right header; on Mobile (`<= 860px`), show a top-right blue triple-square menu with two options (`English` / `Bangla`).
  - Bangla sidebar topics must always follow this exact order regardless of build sequence: `1. bagdhara`, `2. ek kothay prokash`, `3. somarthok shobdo`, `4. biporit shobdo`, `5. shobdartho`, `6. somoccharito bhinnarthok shobdo`.
  - Keep section descriptions in `SOURCES_INFO` as short as possible (e.g., `'Confusable Bengali word pairs'`), avoid faux-bold (`font-weight: 600/700`) on Bengali MCQ stems and options in practice mode, and size Bangla sidebar/heading labels optically so Kalpurush matches English header weights.
- **Navigation & Grouping**:
  - Do not create one hub tile per Bengali letter (the Bengali alphabet has too many letters); instead group multiple consecutive letters into balanced multi-letter buckets (or thematic groups where natural, such as `ek kothay prokash`) so every group holds a reasonable number of entries.
- **Practice Mode & Question Curation**:
  - Build **one dedicated practice mode** per birochon topic, following a consistent topic-specific question structure.
  - Prioritize **previous-exam questions** from curated source materials whenever available (with exam names and years stripped per Section 2), maintaining the topic's fixed question structure as the standard. A small number of genuine structural exceptions from previous-exam questions are acceptable when natural; when a previous-exam question does not match the topic's fixed structure, prefer adapting and reformatting its content (headword, answer, and distractors) into our fixed structure rather than abandoning it. For remaining entries without a matching or adaptable previous-exam item, author questions strictly matching the structure, phrasing, and difficulty vibe of those valid previous-exam questions.
- **Approved Study Card Specs (Zero-Jump, Unidirectional, Web + Mobile `<= 640px`)**:
  1. **`bagdhara`**: 5-entry batch card, unidirectional (`bagdhara -> ortho` only), with optional `bakko` (example sentence) `ON/OFF` toggle pill. Use a 2-column side-by-side split on Web (idiom left, meaning right, no middle void) stacking cleanly to 2 lines on mobile.
  2. **`ek kothay prokash`**: 5-entry thematic batch card (with theme badge pill), unidirectional (`bakyangsho -> ekkotha` only). Use a 2-column side-by-side split on Web (phrase left, highlighted single word pill right, no middle void) stacking cleanly to 2 lines on mobile.
  3. **`biporit shobdo`**: 5-pair aligned split-row card (`mul shobdo <-> biporit shobdo`) side-by-side on both Web and mobile, unidirectional (`mul -> biporit` only), with optional `ortho ingit` (micro-gloss for archaic pairs) `ON/OFF` toggle pill.
  4. **`shobdartho`**: 5-entry responsive lexicon card (2-column split on Web, 2-line stack on mobile), unidirectional (`shobdo -> ortho` only).
  5. **`somarthok shobdo`**: Single-headword chip cloud card with synonym count badge, subtle highlight on high-yield exam synonyms, tap-to-reveal chips with optional `okkhor ingit` (first-letter hint) `ON/OFF` toggle, and optional bottom `bivranti sotorkota` callout only when genuinely relevant and verified (no unrelated distractors).
  6. **`somoccharito bhinnarthok shobdo`**: 5-pair twin-contrast card (Twin A | Twin B side-by-side on both Web and mobile) with grapheme-safe spelling diff highlighting controlled by a simple `parthokko chinho` `ON/OFF` toggle pill.
