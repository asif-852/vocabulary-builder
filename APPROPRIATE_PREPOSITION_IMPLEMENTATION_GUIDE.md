# Appropriate Preposition — Complete AI Agent Implementation Guide

This document is the self-contained specification, architectural blueprint, extraction guide, and verification checklist for adding the **Appropriate Preposition** (`sourceId: 'prepositions'`) source under the **Expressions & Usage** section of **Vocabulary Pro**.

Follow every rule and file specification below without improvising beyond the locked-in product decisions.

---

## 1. Objective & High-Level Architecture

- **New Source:** Add **`Appropriate Preposition`** (`sourceId: 'prepositions'`) under **`SIDEBAR_SECTIONS`** → **`Expressions & Usage`** in [`src/data/catalog.ts`](src/data/catalog.ts), alongside `Idioms and Phrases`.
- **Navigation Structure (A–Z without Tiers):**
  - Letters **`A` through `T`** are represented individually (omit any letter that has `0` entries).
  - Letters **`U` through `Z`** are bundled into **one single group**: `letter: "U-Z"`, `displayLabel: "Letters U–Z"`.
  - **No tier system.** Within each letter group, partition entries into **strictly fixed sets of `25`** (`25, 25, ..., remainder`), even if the final set has only 1–3 items.
  - **Single-set jump:** If a letter group has `totalSets === 1`, clicking its card on Home navigates **directly to `SetHubView`** (skipping `LetterHubView`), matching `Idioms and Phrases`. Multi-set letter groups open `LetterHubView` with a flat grid (`Set 1`, `Set 2`, …) and no tier headers.
- **Supported Flows:**
  1. **Study Mode (`StudyView`)** — Active-recall cloze headword with `Explanation on / off` (`Space` / `E` / button), zero-jump layout, mobile-first ergonomics, POS pill, English & Bangla meanings, synonymous phrases (when available), related/compare notes, and 2 contextual sentences with sentence-level audio.
  2. **Practice Mode (`PracticeHub` → `SentenceCompletionMode`)** — **Only 1 mode: `Sentence Completion`** with **4 options (A–D)**, no exam tags, and minimal post-answer feedback.
  3. **Progress, Favourites & Backup** — Separate `Favourite Prepositions` bucket, `prepositions-XXXX` ID validation in favourites & backup export/import, and isolated `Reset progress` support.

---

## 2. Locked-In Product & UX Decisions

| # | Area | Finalized Decision |
|---|---|---|
| 1 | **Explanation OFF Mode** | **Inline Cloze Blank + Visible Object Cue** (e.g., `Abhorrence [ ___ ] sth`, `Accuse sb [ ___ ] sth`). **No tap-to-peek micro-feature.** Keep the standard binary `Explanation on / off` toggle (`Space` / `E` / button) and zero-jump top-left headword stability. |
| 2 | **Mobile-First Ergonomics** | Cards, blanks, preposition pills, slot chips, and 4-option MCQs must look clean and readable on narrow mobile screens (`360px`–`430px`) with **zero horizontal overflow** and **no overlap** with the top-right `36px` Favourite star button. |
| 3 | **Word-Family / POS Equivalents (Option 1)** | **Different prepositions → Separate cards:** Always create separate cards when different parts of speech take different prepositions (e.g., `Abhorrence of (sth)` [`noun`] vs `Abhorrent to (sb)` [`adjective`]; `Ambition for` [`noun`] vs `Ambitious of` [`adjective`]; `Hope for` [`verb`/`noun`] vs `Hopeful of` [`adjective`]; `Want of` [`noun`] vs `Wanting in` [`adjective`]; `Advantage of` [`noun`] vs `Advantageous to` [`adjective`]; `Sympathy for` [`noun`] vs `Sympathize with` [`verb`]). Show a subtle POS badge in Explanation ON and link via `relatedForms` (`Compare: Abhorrent to (sb) (adj.)`).<br>**Same preposition & meaning on one PDF row → Merge:** Keep one primary card and list the twin in `relatedForms` (e.g., `Also: Accessible to (adj.)` on `Access to (sth)`; `Also: Invitation to (n.)` on `Invited to (sth)`; `Also: Interested in (adj.)` on `Interest in (sth)`). |
| 4 | **`(sb)` / `(sth)` / Object Cues (Option 1)** | Render as **inline muted slot chips** (`sb`, `sth`, or concrete cues like `rule`, `place`, `disease`, `proposal`, `doing sth`) **always visible** in both Explanation OFF and ON, with hover `title` (`somebody` / `something`) and a 1-line legend `sb = somebody · sth = something` in the Home section and `LetterHubView` headers. |
| 5 | **Dual-Preposition Entries** | Split into separate single-blank cards whenever each preposition stands independently or shifts object/meaning (e.g., `Angry with (sb)` + `Angry at (sth)`; `Account to (sb)` + `Account for (sth)`; `Indebted to (sb)` + `Indebted for (sth)`; `Intrude on/upon (sb)` + `Intrude into (place)`). Cross-link paired siblings via `relatedForms`. Every study card and every MCQ tests one clear preposition slot. |
| 6 | **Alternative Valid Prepositions** | Display combined inside one preposition chip (`Alarmed` **`at / by`** `sth`, `Insist` **`on / upon`** `sth`, `Surrounded` **`by / with`** `sth`). In Practice MCQs, **never** include another valid alternative preposition as a distractor. |
| 7 | **PDF Scope** | **ONLY the A–Z Appropriate Preposition tables** from `Master English sources/Appropriate Preposition Master English.pdf`. Exclude Zero Preposition, Parallel Preposition, `Upon` vs `On` rules, Preposition in Idioms & Phrases, and Miscellaneous grammar items. |
| 8 | **Practice Mode** | **Sentence Completion only**, **4 options (A–D)**, **no exam tags**. Post-answer box is strictly minimal: show ONLY **`✓ Correct!`** or **`✕ Incorrect.`** plus the **targeted appropriate preposition expression and its Bengali meaning** (`word` + `meaningBn`). Do **not** show per-option Bangla meanings next to A–D, English explanation paragraphs, or full Bangla sentence translations. |
| 9 | **Letter Bundling & Set Size** | Bundle **`U`–`Z`** into one group (`U-Z`). **Strictly 25 per set** (remainder in last set, regardless of size). **No tiers.** |
| 10 | **Data Accuracy** | Audit and fix all OCR artifacts, spelling/grammar mistakes, and source PDF typos/wrong answer keys while building `src/data/prepositions.json`. |
| 11 | **Audio (TTS)** | **No header/expression audio button** on the Study Card (matching `Idioms and Phrases`). Keep only the existing sentence-level TTS buttons on the 2 example sentences inside Explanation ON. |

---

## 3. Source PDF Map & Extraction Rules

**Source File:** [`Master English sources/Appropriate Preposition Master English.pdf`](Master%20English%20sources/Appropriate%20Preposition%20Master%20English.pdf) (72 pages, scanned via CamScanner).

> **Important Technical Note:** Embedded text extraction via `fitz` / `pypdf` only returns `"CamScanner"`. You **must** render pages to PNGs (recommended: 150–200 DPI using PyMuPDF `fitz`) and read/transcribe them visually in letter batches (e.g., `A–C`, `D–G`, `H–M`, `N–P`, `Q–T`, `U–Z`).

### 3.1 Exact Page Map

| PDF Pages | Book Pages | Content | Action |
|---|---|---|---|
| **pp. 1–2** | 277–278 | Zero/No Preposition rules, Parallel Preposition, `Upon` vs `On` + Q1–Q20 | **EXCLUDE** from entry list |
| **pp. 3–44** | 279–320 | **Main A–Z Appropriate Preposition Tables** + ~530 exam MCQs (Q1 on p. 4 through Q550 on p. 44; `U, V, W, Z` table is on p. 43 / book p. 319) | **PRIMARY AUTHORITATIVE SOURCE** for all entries and exam questions |
| **pp. 45–56** | 321–332 | *Synonym Order* summary boxes + Q551–Q691 | **SECONDARY REFERENCE ONLY:** Mine synonymous prepositional phrases (e.g., `abstain / refrain / desist + from`, `absorbed / engrossed / immersed + in`, `analogous / akin / similar + to`) and extra exam sentences for existing A–Z entries. Do **not** add standalone grammar-rule entries. |
| **pp. 56–62** | 332–338 | *Preposition in idioms and phrases* & *At and With Confusion* (Q692–Q778) | **EXCLUDE** from entry list (avoids duplicating `Idioms & Phrases`) |
| **pp. 62–72** | 338–348 | *Miscellaneous* past exam MCQs (Q779–Q937) | **EXCLUDE** from entry list (may optionally borrow a clean real sentence only if an A–Z entry lacked one in pp. 3–44) |

### 3.2 Known PDF Typos & Errors to Audit and Fix

Do **not** copy source mistakes blindly. Known issues already spotted in the PDF:
1. **Q511 (p. 42):** *"Thanks — his timely rescue, the child escaped death."* PDF prints `Ans:b` (`for`), which is wrong — the correct appropriate preposition is **`to`** (*Thanks to*).
2. **Q548 (p. 44):** *"You are zealous — my success."* The PDF prints `zealous` where the exam intended `jealous` (and adds a footnote admitting the error). Do not reuse the broken sentence for `Zealous for`; author or select a clean sentence for `Zealous for` (e.g., eager/enthusiastic for).
3. **Q820 (p. 66):** *"I cannot stop — meanness."* Typo in exam question (`stop` should be `stoop` for `Stoop to`).
4. **Table p. 26 (`Infested with`):** PDF writes `"infected with"` as a synonym — distinguish clearly or use accurate synonyms like `"overrun with"`, `"plagued by"`.
5. **Exam spelling & OCR glitches:** Fix typos such as `everbody` → `everybody`, `dioixide` → `dioxide`, `countenace` → `countenance`, and broken spacing/punctuation.
6. **Clean Unicode Bangla:** Output proper standard Unicode Bengali (`\u0980`–`\u09FF`) with zero Bijoy conversion artifacts or stray parentheses.
7. **Abhorrence vs Abhorrent (p. 3 & p. 4 Q1–Q2):** Maintain exact book prepositions: **`Abhorrence {{of}} (sth)`** (`noun`) vs **`Abhorrent {{to}} (sb)`** (`adjective`).

### 3.3 Content Standards per Entry

1. **`pattern` and `word`:**
   - `pattern` encodes the expression with preposition(s) wrapped in `{{...}}` and object slot(s) wrapped in `(...)`:
     - Simple: `"Abhorrence {{of}} (sth)"`, `"Abide {{by}} (rule)"`
     - Transitive: `"Accuse (sb) {{of}} (sth)"`, `"Accord (sth) {{to}} (sb)"`, `"Waste (sth) {{on}} (sth)"`
     - Alternative valid prepositions: `"Alarmed {{at/by}} (sth)"`, `"Insist {{on/upon}} (sth)"`
     - Optional leading context (keep minimal): `"Arrive {{in}} (large place)"`, `"Arrive {{at}} (small place)"`
   - `word` is the exact plain-text equivalent obtained by removing `{{` and `}}` (e.g., `"Accuse (sb) of (sth)"`, `"Alarmed at/by (sth)"`). Keep `word` consistent so sorting, Set Hub chips, Favourites, and Missed Words work cleanly.
2. **Preventing Ambiguous Collisions in Explanation OFF:**
   - Prefer concrete slot cues already used by Master English (`(rule)`, `(place)`, `(disease)`, `(proposal)`, `(a point)`, `(food)`, `(doing sth)`) so cards like `Abide ___ (sb)` vs `Abide ___ (rule)` vs `Abide ___ (place)` are immediately distinguishable.
   - If two cards still share the exact same visible headword + slot when `{{...}}` is blanked (for example, `Admit {{of}} (sth)` = allow/have room for vs `Admit {{to}} (place)` = enroll/enter, or `Agree {{on}} (a point)` vs `Agree {{to}} (a proposal)`), add concrete slots AND/OR populate `disambiguator` (a 1–3 word muted cue, e.g. `"allow / have room for"`), shown **only** when needed on colliding cards.
3. **`partOfSpeech`:** Concise lowercase (`"noun"`, `"verb"`, `"adjective"`, `"adverb"`, `"phrase"`).
4. **`meaningBn` & `meaningEn`:** Concise, accurate Unicode Bangla meaning and clear English definition.
5. **`synonyms`:** Array of synonymous phrases **with their appropriate prepositions** when natural (e.g., `["stick to", "cling to"]` for `Adhere to`, `["refrain from", "desist from"]` for `Abstain from`, `["akin to", "analogous to"]` for `Similar to`). Use `[]` if no natural prepositional synonym fits (the Study card hides the row when empty).
6. **`relatedForms`:** Optional array of 1-line cross-references:
   - Different preposition siblings: `["Compare: Abhorrent to (sb) (adj.)"]`, `["Compare: Angry at (sth)"]`
   - Merged same-preposition twin: `["Also: Accessible to (adj.)"]`
   - Omit the field if there is no related form.
7. **`examples`:** Strictly 2 clear, natural contextual sentences (`{ en, bn }`) using the target appropriate preposition accurately.
8. **`sentenceCompletion`:**
   - `sentenceWithBlank`: Clean exam-standard sentence containing `"_____"`. Use real exam questions from pp. 3–44 (or secondary pp. 45–72) wherever available—stripping `[DU ...]`, `Ans:a`, inline Bangla translations, and fixing typos. Author clean exam-grade sentences for remaining entries.
   - `options`: Exactly **4** distinct lowercase preposition strings (e.g., `["of", "to", "for", "in"]`).
     - **CRITICAL:** Never include a second acceptable preposition from `pattern` as a distractor (e.g., if `pattern` is `"Insist {{on/upon}} (sth)"`, `options` may contain `"on"` OR `"upon"`, never both; if `pattern` is `"Alarmed {{at/by}} (sth)"`, never include both `"at"` and `"by"`).
   - `correctIndex`: `0 | 1 | 2 | 3`, balanced (~25% each across the full dataset).
   - **Omit** `optionMeaningsBn`, `explanationEn`, and `sentenceTranslationBn` for `prepositions` entries.

---

## 4. TypeScript Schema & Data Examples

### 4.1 Updates to `src/data/vocabSchema.ts`

```ts
export type VocabSourceId =
  | 'gre333'
  | 'wordsmart1'
  | 'wordsmart2'
  | 'idioms'
  | 'foreign'
  | 'prepositions';

export interface SentenceCompletionQuestion {
  sentenceWithBlank: string;
  options: string[];             // 5 options (A-E) for vocab books; 4 options (A-D) for prepositions
  correctIndex: number;          // 0 to options.length - 1
  optionMeaningsBn?: string[];   // Present for vocab books; omitted for prepositions
  explanationEn?: string;        // Present for vocab books; omitted for prepositions
  sentenceTranslationBn?: string;// Present for vocab books; omitted for prepositions
}

export interface VocabWord {
  id: string;                    // e.g., "gre333-006", "idioms-0001", "prepositions-0001"
  source: VocabSourceId;
  setNumber: number;             // 1-based global set index within source
  indexInSource: number;         // 1-based global item index within source
  word: string;                  // Plain text, e.g. "Accuse (sb) of (sth)"
  partOfSpeech?: string;
  pronunciationEn?: string;
  pronunciationBn?: string;
  origin?: string;
  letter?: string;               // "A" .. "T" or "U-Z" (for prepositions); "A" .. "Z" (for idioms)
  tier?: IdiomTier;              // idioms only
  tierSetNumber?: number;        // idioms only
  letterSetNumber?: number;      // 1-based set index within letter group (for prepositions)
  pattern?: string;              // e.g. "Accuse (sb) {{of}} (sth)" (for prepositions)
  disambiguator?: string;        // Optional muted hint in Explanation OFF when headword+slot collide
  relatedForms?: string[];       // Optional 1-line notes, e.g. ["Compare: Abhorrent to (sb) (adj.)"]
  meaningBn: string;
  meaningEn: string;
  synonyms: string[];
  antonyms?: string[];
  examples: [ExampleSentence, ExampleSentence];
  sentenceCompletion?: SentenceCompletionQuestion;
  multiSynonyms?: MultiSynonymData;
}
```

> **Backwards-compatibility check:** Existing `gre333.json`, `wordsmart1.json`, `wordsmart2.json`, `idioms.json`, and `foreign.json` continue to satisfy this schema without any changes. In `SentenceCompletionMode.tsx`, simply guard optional fields (`sc.optionMeaningsBn?.[optIdx]`, `sc.explanationEn`, `sc.sentenceTranslationBn`) so TypeScript compiles cleanly with strict checks.

### 4.2 Concrete JSON Entry Examples (`src/data/prepositions.json`)

**Example 1 — Noun entry with POS-family `Compare:` link:**
```json
{
  "id": "prepositions-0001",
  "source": "prepositions",
  "letter": "A",
  "letterSetNumber": 1,
  "setNumber": 1,
  "indexInSource": 1,
  "word": "Abhorrence of (sth)",
  "pattern": "Abhorrence {{of}} (sth)",
  "partOfSpeech": "noun",
  "meaningBn": "কোনো কিছুর প্রতি তীব্র ঘৃণা",
  "meaningEn": "A feeling of intense hatred or disgust toward something.",
  "synonyms": ["hatred of", "loathing of", "aversion to"],
  "relatedForms": ["Compare: Abhorrent to (sb) (adj.)"],
  "examples": [
    {
      "en": "He felt a deep abhorrence of violence in all its forms.",
      "bn": "সকল ধরনের সহিংসতার প্রতি তিনি তীব্র ঘৃণা অনুভব করতেন।"
    },
    {
      "en": "Her abhorrence of dishonesty made her an exemplary judge.",
      "bn": "অসততার প্রতি তাঁর ঘৃণা তাঁকে একজন আদর্শ বিচারকে পরিণত করেছিল।"
    }
  ],
  "sentenceCompletion": {
    "sentenceWithBlank": "He has an utter abhorrence _____ war and bloodshed.",
    "options": ["of", "to", "for", "in"],
    "correctIndex": 0
  }
}
```

**Example 2 — Transitive `(sb)/(sth)` verb + merged same-preposition or sibling `relatedForms`:**
```json
{
  "id": "prepositions-0018",
  "source": "prepositions",
  "letter": "A",
  "letterSetNumber": 1,
  "setNumber": 1,
  "indexInSource": 18,
  "word": "Accuse (sb) of (sth)",
  "pattern": "Accuse (sb) {{of}} (sth)",
  "partOfSpeech": "verb",
  "meaningBn": "কাউকে কোনো কিছুর জন্য অভিযুক্ত করা",
  "meaningEn": "To charge someone with an offense, wrongdoing, or fault.",
  "synonyms": ["charge with", "indict for"],
  "relatedForms": ["Also: Accused of (adj.)"],
  "examples": [
    {
      "en": "The prosecutor accused the official of embezzling public funds.",
      "bn": "রাষ্ট্রপক্ষের আইনজীবী ওই কর্মকর্তাকে সরকারি অর্থ আত্মসাতের অভিযোগে অভিযুক্ত করেন।"
    },
    {
      "en": "Do not accuse him of carelessness without checking the facts first.",
      "bn": "আগে তথ্য যাচাই না করে তাকে অসতর্কতার জন্য অভিযুক্ত কোরো না।"
    }
  ],
  "sentenceCompletion": {
    "sentenceWithBlank": "The witness accused the driver _____ ignoring the red traffic signal.",
    "options": ["for", "with", "of", "by"],
    "correctIndex": 2
  }
}
```

**Example 3 — Alternative valid prepositions (`at/by`) + empty `synonyms`:**
```json
{
  "id": "prepositions-0049",
  "source": "prepositions",
  "letter": "A",
  "letterSetNumber": 2,
  "setNumber": 2,
  "indexInSource": 49,
  "word": "Alarmed at/by (sth)",
  "pattern": "Alarmed {{at/by}} (sth)",
  "partOfSpeech": "adjective",
  "meaningBn": "কোনো কিছুতে শঙ্কিত, ভীত বা উদ্বিগ্ন",
  "meaningEn": "Frightened, anxious, or disturbed by a sudden threat or news.",
  "synonyms": [],
  "examples": [
    {
      "en": "Residents were alarmed at the rapid rise in river water levels.",
      "bn": "নদীর পানির স্তর দ্রুত বৃদ্ধি পাওয়ায় বাসিন্দারা শঙ্কিত হয়ে পড়েছিলেন।"
    },
    {
      "en": "Doctors are alarmed by the steady increase in seasonal flu cases.",
      "bn": "মৌসুমি ফ্লু রোগীর সংখ্যা ক্রমাগত বাড়ায় চিকিৎসকরা উদ্বিগ্ন।"
    }
  ],
  "sentenceCompletion": {
    "sentenceWithBlank": "The committee was alarmed _____ the sudden drop in attendance.",
    "options": ["with", "from", "at", "for"],
    "correctIndex": 2
  }
}
```
*(Notice `"by"` is excluded from `options` in Example 3 so there is only one valid choice.)*

### 4.3 Metadata Schema (`src/data/prepositionsMeta.ts`)

Auto-generate `src/data/prepositionsMeta.ts` via `scripts/build_prepositions_catalog.py`:

```ts
// Auto-generated by scripts/build_prepositions_catalog.py. Do not edit by hand.

export interface PrepositionSetMeta {
  setNumber: number;       // 1-based global set index within prepositions
  letter: string;          // "A" .. "T" or "U-Z"
  letterSetNumber: number; // 1-based set index within this letter group
  wordCount: number;       // 25 for full sets, 1..25 for the final set of a letter group
  startWordIndex: number;  // 1-based global indexInSource start
  endWordIndex: number;    // 1-based global indexInSource end
  wordIds: string[];       // ["prepositions-0001", ...]
}

export interface PrepositionLetterMeta {
  letter: string;          // "A" .. "T" or "U-Z"
  displayLabel: string;    // "Letter A" .. "Letter T" or "Letters U–Z"
  totalWords: number;
  totalSets: number;
  sets: PrepositionSetMeta[];
}

export const PREPOSITIONS_TOTAL_WORDS = /* N */;
export const PREPOSITIONS_LETTERS_META: PrepositionLetterMeta[] = [ /* ... */ ];
export const PREPOSITIONS_SETS_META: PrepositionSetMeta[] = [ /* ... */ ];
```

---

## 5. UI / UX & Mobile-First Specification

### 5.1 Pattern Parser Utility (`src/utils/prepositionPattern.ts`)

Create a tiny, pure utility to parse `pattern` strings cleanly:
- Token types:
  - `{{...}}` → `{ type: 'prep', value: '...' }`
  - `(...)` → `{ type: 'slot', value: '...' }`
  - plain words → `{ type: 'text', value: '...' }`
- Helper `formatPrepositionDisplay(raw: string): string` → replaces `/` with ` / ` (e.g. `"at/by"` → `"at / by"`).
- Helper `getSlotTooltip(slot: string): string | undefined` → maps:
  - `'sb'` → `'somebody'`
  - `'sth'` → `'something'`
  - `'sb/sth'` or `'sth/sb'` → `'somebody or something'`
  - `'doing sth'` → `'doing something'`
  - fallback → `undefined`
- Fallback: If `pattern` is somehow absent, render `word` as a single `{ type: 'text', value: word }` token.

### 5.2 Study View (`src/components/StudyView.tsx`)

1. **Top Bar:**
   - Center info uses `{setLabel} · Item {currentIndex + 1} of {words.length}` (or `Entry {currentIndex + 1} of {words.length}`).
2. **Card Header Row (Zero-Jump Top-Left Anchor, `paddingRight: '48px'` for Favourite Star clearance):**
   - Render `<h2 className="prep-expression-heading">` using parsed `pattern` tokens:
     - `text` tokens: plain bold dark text (`var(--text-primary)`).
     - `prep` tokens when **`!explanationOn`**:
       `<span className="prep-blank" aria-label="hidden preposition">&nbsp;</span>`
       *(Strictly non-interactive — NO `onClick`, NO `cursor: pointer`, NO tap-to-peek.)*
     - `prep` tokens when **`explanationOn`**:
       `<span className="prep-revealed-pill">{formatPrepositionDisplay(token.value)}</span>`
     - `slot` tokens (**always visible** in both OFF and ON):
       `<span className="prep-slot-chip" title={getSlotTooltip(token.value)}>{token.value}</span>`
   - When `explanationOn && currentWord.meaningBn`, render inline beside the heading:
     `<span className="bangla-text prep-bangla-inline">({currentWord.meaningBn})</span>`
3. **Explanation OFF Body:**
   - If `currentWord.disambiguator` exists, show a subtle muted cue line directly under the heading (`className="prep-disambiguator"`): e.g. `Sense: {currentWord.disambiguator}`.
   - Below it, keep the standard muted prompt:
     `(Explanation is off · Press Space or E or toggle button to reveal meaning)`
4. **Explanation ON Body:**
   - **Metadata Sub-header:** Render ONLY a compact POS pill if `currentWord.partOfSpeech` is present (e.g., `noun`, `adjective`, `verb`) — **NO pronunciation, NO audio button**.
   - **Meaning:** `<strong>Meaning: </strong><span>{currentWord.meaningEn}</span>`
   - **Synonymous Phrases:** Render ONLY if `currentWord.synonyms.length > 0`:
     `<strong style={{ color: '#166534' }}>Synonymous Phrases: </strong><span>{currentWord.synonyms.join(', ')}</span>`
   - **Related / Compare Note:** Render ONLY if `currentWord.relatedForms && currentWord.relatedForms.length > 0`:
     Compact muted row (`font-size: 0.88rem; color: var(--text-secondary)`) displaying `currentWord.relatedForms.join(' · ')`.
   - **Examples (2 contextual sentences):** Exact same layout as `idioms` (top hairline border `1px solid #f1f5f9`, sentence audio toggle button + English sentence + Bangla translation in parentheses).

### 5.3 Mobile-First CSS Specification (`src/index.css`)

Add dedicated classes in [`src/index.css`](src/index.css) with desktop defaults and `@media (max-width: 640px)` refinements so long transitive patterns like `Accuse (sb) [ ___ ] (sth)` + Bangla meaning wrap cleanly without overflowing `360px` viewports or colliding with the top-right Favourite star button:

```css
/* Appropriate Preposition Study Card Tokens */
.prep-expression-heading {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  font-size: 1.85rem;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text-primary);
  letter-spacing: -0.02em;
  margin: 0;
  padding: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}

.prep-blank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 58px;
  height: 1.35em;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1.5px dashed #94a3b8;
  background-color: #f8fafc;
  vertical-align: middle;
  user-select: none;
}

.prep-revealed-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 10px;
  border-radius: var(--radius-sm);
  background-color: var(--accent-light);
  border: 1px solid #bfdbfe;
  color: var(--accent-primary-hover);
  font-weight: 700;
  line-height: 1.3;
}

.prep-slot-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background-color: #f1f5f9;
  border: 1px solid #e2e8f0;
  color: var(--text-secondary);
  font-size: 0.85rem;
  font-weight: 500;
  letter-spacing: 0;
  line-height: 1.3;
}

.prep-bangla-inline {
  font-size: 1.25rem;
  color: #334155;
  font-weight: 500;
  line-height: 1.4;
}

.prep-disambiguator {
  margin-top: 8px;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.prep-legend {
  font-size: 0.78rem;
  color: var(--text-muted);
}

@media (max-width: 640px) {
  .prep-expression-heading {
    font-size: 1.38rem;
    line-height: 1.4;
    gap: 5px 6px;
  }

  .prep-blank {
    min-width: 44px;
    height: 1.4em;
    padding: 0 8px;
  }

  .prep-revealed-pill {
    font-size: 1.2rem;
    padding: 1px 8px;
  }

  .prep-slot-chip {
    font-size: 0.76rem;
    padding: 1px 6px;
  }

  .prep-bangla-inline {
    font-size: 1.05rem;
  }
}
```

> **Verify on `375px` viewport:** Ensure `.study-card` has no horizontal scrollbar (`scrollWidth <= clientWidth`), the header row keeps `paddingRight: '48px'` away from the absolute-positioned star button, and `.prep-blank` + `.prep-slot-chip` wrap gracefully onto a second line without clipping.

### 5.4 Practice Mode (`PracticeHub.tsx` & `SentenceCompletionMode.tsx`)

1. **`PracticeHub.tsx`:**
   - Use capability helper `getSourcePracticeModes(sourceId)` from `catalog.ts`:
     - `gre333`, `wordsmart1`, `wordsmart2` → `['meaning', 'sentence', 'multi_synonym', 'single_synonym', 'single_antonym']`
     - `idioms`, `foreign` → `['meaning']`
     - `prepositions` → `['sentence']`
   - Number visible mode cards dynamically (`${idx + 1}. ...`) so for `prepositions` the card displays **`1. Sentence Completion`** (not `2. Sentence Completion`), with:
     - Description: `'Fill in the blank with the appropriate preposition among 4 options.'`
     - Badge: `'4 Options'`
   - Subtitle on `PracticeHub`:
     - Normal set: `${wordCount} question${wordCount === 1 ? '' : 's'} · Test your mastery with Sentence Completion`
     - Favourites set: `${favouriteWordCount} favourite ${...} · Test your mastery with interactive practice drills`
   - **Important Performance Fix:** In `PracticeHub.tsx`'s `useEffect`, do **NOT** call `loadAllCorpusWords()` when `sourceId === 'prepositions'` (check `if (!isPhraseSource(sourceId) && sourceId !== 'prepositions' && ...)`). Calling `loadAllCorpusWords()` unnecessarily downloads ~8.5 MB of GRE/Word Smart JSONs during Favourites practice.

2. **`SentenceCompletionMode.tsx`:**
   - Pass `sourceId` into `SentenceCompletionContent`.
   - Prompt header:
     - For `prepositions`: `'Fill in the blank with the most appropriate preposition:'`
     - For vocab books: `'Fill in the blank with the most appropriate word:'`
   - Option list (`sc.options.map(...)`):
     - Dynamically supports 4 options (`A–D`) or 5 options (`A–E`).
     - Ensure comfortable mobile tap targets (`minHeight: '46px'`, clean padding).
     - When `sourceId !== 'prepositions'`, keep existing inline Bangla hint `(sc.optionMeaningsBn?.[optIdx])`.
     - When `sourceId === 'prepositions'`, do **NOT** display per-option Bangla hints or exam tags.
   - Post-answer box (`currentState.isAnswered`):
     - Always show the Result row (`✓ Correct!` or `✕ Incorrect.`).
     - **If `sourceId === 'prepositions'`:** Show **ONLY** the targeted expression and its Bengali meaning:
       ```tsx
       <div style={{ fontSize: '0.95rem', color: '#0f172a', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'baseline' }}>
         <strong>{currentWord.word}</strong>
         {currentWord.meaningBn && (
           <span className="bangla-text" style={{ color: '#475569' }}>
             ({currentWord.meaningBn})
           </span>
         )}
       </div>
       ```
       *(No `Explanation:` paragraph, no `বঙ্গানুবাদ:` sentence translation, no exam source tag.)*
     - **If `sourceId !== 'prepositions'`:** Keep the existing `sc.explanationEn` and `sc.sentenceTranslationBn` blocks untouched.
   - Completion summary screen: pass `pluralLabel="Expressions"` (or `"Prepositions"`) to `MissedWordsPanel` when `sourceId === 'prepositions'`.

### 5.5 Home, LetterHub, SetHub & FavouritesHub Views

1. **Sidebar (`HomeView.tsx`):**
   - `Expressions & Usage` renders buttons for `Idioms and Phrases` and `Appropriate Preposition`.
   - Check sidebar layout (`240px` fixed width on desktop): `.sidebar-source-name` uses `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`. Verify in a browser at `1280×800` that `"Appropriate Preposition"` plus its `0/XXX` count badge fits without truncation! If the count badge squeezes `"Appropriate Preposition"` into ellipsis, tighten `.sidebar-source-btn` horizontal padding slightly (e.g., `9px 10px`) or font-size (`0.86rem`) so the full title `"Appropriate Preposition"` displays cleanly.
2. **Home Body (`activeTab === 'prepositions'`):**
   - Source header & progress bar (`Study Progress: X / Y entries`).
   - Section header:
     - Title: `Appropriate Preposition (A–Z)`
     - Subtitle: `{PREPOSITIONS_TOTAL_WORDS} total entries · sets of 25 · sb = somebody · sth = something`
   - `.home-set-grid` of letter cards (`PREPOSITIONS_LETTERS_META`):
     - Card title: `meta.displayLabel` (`Letter A` … `Letter T`, `Letters U–Z`)
     - Subtitle: `{meta.totalWords} entry/entries` (and optionally `{meta.totalSets} set(s)`)
     - Status badge: `Completed (X/Y)` / `In progress (X/Y)` / `Not started (Y)`
   - Amber `Favourite Prepositions` card at the end of the grid.
3. **`LetterHubView.tsx`:**
   - Accept `sourceId: 'idioms' | 'prepositions'` and `letter: string`.
   - When `sourceId === 'idioms'`: existing tiered rendering remains unchanged.
   - When `sourceId === 'prepositions'`:
     - Back button: `Back to Appropriate Preposition`
     - Eyebrow: `Appropriate Preposition`
     - Heading: `meta.displayLabel` (`Letter A` or `Letters U–Z`)
     - Subtitle: `{meta.totalWords} entries · {meta.totalSets} sets · sb = somebody · sth = something`
     - Progress bar: `Letter Progress: X / Y entries`
     - Flat `.home-set-grid` of `Set 1`, `Set 2`, … (`s.letterSetNumber`), showing `{s.wordCount} entries` and status badge.
4. **`SetHubView.tsx` & `FavouritesHubView.tsx`:**
   - Update `SetHubView` copy for `prepositions`:
     - Subtitle: `{displayedWordCount} {displayedWordCount === 1 ? 'entry' : 'entries'} in this set`
     - Study card copy: `'Learn appropriate prepositions with active-recall blanks, object cues (sb/sth), meanings, and contextual sentences.'`
     - Practice card copy: `'Test your mastery of this set with Sentence Completion practice mode.'`
     - Preview list header: `'Entries in {setLabel} ({displayedWordCount})'`
   - Update `FavouritesHubView` for `prepositions`:
     - Title: `'Favourite Prepositions'`
     - Back button: `'Back to Appropriate Preposition'`
     - Description: `'Keep tricky or frequently missed prepositions here for focused review. Each set works with Study cards and Sentence Completion practice mode.'`

---

## 6. Exact File-by-File Implementation Checklist

### New Files to Create
1. **`src/data/prepositions.json`** — Complete, audited dataset extracted from `Appropriate Preposition Master English.pdf` (pp. 3–44 primary tables + exam MCQs, cross-checked against pp. 45–56 synonyms, typos fixed).
2. **`src/data/prepositionsMeta.ts`** — Auto-generated metadata (`PREPOSITIONS_TOTAL_WORDS`, `PREPOSITIONS_LETTERS_META`, `PREPOSITIONS_SETS_META`).
3. **`src/utils/prepositionPattern.ts`** — Tokenizer for `{{prep}}` and `(slot)` markers + tooltip & display helpers.
4. **`scripts/build_prepositions_catalog.py`** — Assigns contiguous IDs (`prepositions-0001`, …), partitions each letter group (`A`–`T`, `U-Z`) into strictly 25-item sets (`25, 25, ..., remainder`), assigns `setNumber`, `letterSetNumber`, `indexInSource`, and writes both `src/data/prepositions.json` and `src/data/prepositionsMeta.ts`.
5. **`scripts/validate_prepositions_data.py`** — Full automated data & distractor validator (see Section 7).

### Existing Files to Modify
6. **`src/data/vocabSchema.ts`** — Add `'prepositions'` to `VocabSourceId`; make `optionMeaningsBn`, `explanationEn`, `sentenceTranslationBn` optional on `SentenceCompletionQuestion` and change `options` to `string[]`; add optional `letterSetNumber`, `pattern`, `disambiguator`, `relatedForms` to `VocabWord`.
7. **`src/data/catalog.ts`** —
   - Add `'prepositions'` to `SIDEBAR_SECTIONS` under `'Expressions & Usage'`: `['idioms', 'prepositions']`.
   - Import `PREPOSITIONS_LETTERS_META`, `PREPOSITIONS_SETS_META`, `PREPOSITIONS_TOTAL_WORDS` from `./prepositionsMeta`.
   - Add `SOURCES_INFO.prepositions`:
     ```ts
     prepositions: {
       id: 'prepositions',
       title: 'Appropriate Preposition',
       shortTitle: 'Appropriate Preposition',
       totalWords: PREPOSITIONS_TOTAL_WORDS,
       totalSets: PREPOSITIONS_SETS_META.length,
       wordsPerSet: 25,
       lastSetWords: PREPOSITIONS_SETS_META[PREPOSITIONS_SETS_META.length - 1]?.wordCount ?? 0,
       description: 'Essential A–Z appropriate prepositions with usage patterns (sb/sth) & practice'
     }
     ```
   - Add `getPrepositionLetterMeta`, `getPrepositionSetMeta`, `getPrepositionLetterWordIds`.
   - Update `formatSourceSetLabel`:
     - If `sourceId === 'prepositions'`, return `letterMeta.displayLabel` if `totalSets === 1`, else `${letterMeta.displayLabel} · Set ${setMeta.letterSetNumber}`.
   - Update `getSetWordRange`, `getSourceSetsMeta`, `getSetWordIds`, `getSourceWordIds` to handle `'prepositions'`.
   - Add capability helpers: `isPrepositionSource(sourceId)` and `getSourcePracticeModes(sourceId)`. Keep `isPhraseSource(sourceId)` strictly for `'idioms' | 'foreign'` (do **not** conflate prepositions with `Meaning`-only phrase sources).
8. **`src/data/index.ts`** —
   - Import `prepositionsUrl from './prepositions.json?url'`.
   - Add `prepositions: prepositionsUrl` to `SOURCE_URLS` and `'prepositions'` to `ALL_SOURCES`.
   - In `wordsNeedAllCorporaForMeaning`: return `false` if `isPhraseSource(sourceId) || sourceId === 'prepositions'`.
9. **`src/warmup.ts`** — Add `'prepositions'` to `ALL_SOURCES`.
10. **`src/data/favourites.ts`** — Update `isValidWordId` regex:
    ```ts
    export const isValidWordId = (id: unknown): id is string =>
      typeof id === 'string' &&
      /^(gre333|wordsmart1|wordsmart2|foreign)-\d{3}$|^(idioms|prepositions)-\d{4}$/.test(id);
    ```
    *(Critical: both `useFavourites.ts` and `utils/backup.ts` filter IDs through `isValidWordId`.)*
11. **`src/hooks/useFavourites.ts`** — Add `prepositions: []` to `groups` in `bySource`.
12. **`src/App.tsx`** —
    - Update `AppView` `letter_hub` variant to `{ type: 'letter_hub'; sourceId: 'idioms' | 'prepositions'; letter: string }` and `getViewKey` to `letter_hub_${v.sourceId}_${v.letter}`.
    - Add `'prepositions'` to the `localStorage.getItem('vocab_builder_active_source')` restore check.
    - Generalize `handleSelectLetter(sourceId: 'idioms' | 'prepositions', letter: string)` so single-set letters navigate directly to `set_hub`, and multi-set letters navigate to `letter_hub`.
    - Update `set_hub` back-navigation logic and `backLabel`:
      - For `prepositions`: if multi-set letter → `Back to ${letterMeta.displayLabel}` → `navigateTo({ type: 'letter_hub', sourceId: 'prepositions', letter: letterMeta.letter })`; if single-set letter → `Back to Appropriate Preposition` → `handleSelectSource('prepositions'); handleGoHome();`.
13. **`src/components/HomeView.tsx`** —
    - Update `onSelectLetter` prop to `(sourceId: 'idioms' | 'prepositions', letter: string) => void`.
    - Add `activeTab === 'prepositions'` branch rendering progress wording (`entries`), `Appropriate Preposition (A–Z)` header with `sb = somebody · sth = something` note, A–T + `U–Z` letter grid, and `Favourite Prepositions` card.
    - Ensure `warmSource()` calls `prefetchSourceWords('prepositions')` when `activeTab === 'prepositions'`.
14. **`src/components/LetterHubView.tsx`** — Support `sourceId: 'idioms' | 'prepositions'` and `letter: string`, rendering tiered sets for `idioms` and flat 25-item sets for `prepositions`.
15. **`src/components/SetHubView.tsx`** — Support `prepositions` labels, nouns (`entry`/`entries`), descriptions, and preview count wording.
16. **`src/components/FavouritesHubView.tsx`** — Support `prepositions` title (`Favourite Prepositions`), back label (`Back to Appropriate Preposition`), singular/plural nouns, and Sentence Completion copy.
17. **`src/components/StudyView.tsx`** — Render cloze blank (`!explanationOn`) / revealed pill (`explanationOn`) + always-visible slot chips, optional `disambiguator`, POS-only sub-header (no audio button), `Meaning`, `Synonymous Phrases` (when non-empty), `relatedForms` (when present), and 2 example sentences with sentence audio.
18. **`src/components/practice/PracticeHub.tsx`** — Filter via `getSourcePracticeModes(sourceId)`, dynamically number visible mode cards (`1. Sentence Completion`), show `4 Options` badge for `prepositions`, and skip `loadAllCorpusWords()` for `prepositions`.
19. **`src/components/practice/SentenceCompletionMode.tsx`** — Pass `sourceId` into `SentenceCompletionContent`, adapt prompt text, render 4 options cleanly (no per-option Bangla hints for `prepositions`), render minimal post-answer box (`Correct!/Incorrect.` + targeted `word` + `meaningBn` only), and pass `pluralLabel="Entries"` (or `"Prepositions"`) to `MissedWordsPanel`.
20. **`src/components/practice/MissedWordsPanel.tsx`** — Add optional `pluralLabel?: string` prop (`const label = pluralLabel ?? (isPhrase ? 'Phrases' : 'Words')`).
21. **`src/index.css`** — Add desktop & `@media (max-width: 640px)` styles for `.prep-expression-heading`, `.prep-blank`, `.prep-revealed-pill`, `.prep-slot-chip`, `.prep-bangla-inline`, `.prep-disambiguator`, `.prep-legend`, and check `.sidebar-source-btn` fit for `"Appropriate Preposition"`.

---

## 7. Validation & Verification Plan

### 7.1 Automated Data Validation (`scripts/validate_prepositions_data.py`)

Run `python scripts/validate_prepositions_data.py` and verify **0 errors** across every check:
1. **IDs & Sequencing:**
   - Every ID matches `^prepositions-\d{4}$`, unique, contiguous `indexInSource` from `1..N`.
   - `source === "prepositions"`.
2. **Forbidden Fields:**
   - Must NOT contain `pronunciationEn`, `pronunciationBn`, `antonyms`, `origin`, `tier`, `tierSetNumber`, `multiSynonyms`.
3. **Pattern & Word Integrity:**
   - `pattern` must contain at least one `{{...}}` token and no unmatched `{` / `}` braces.
   - Removing `{{` and `}}` from `pattern` must equal `word` character-for-character.
   - No duplicate normalized `(headword + preposition + slot)` entries.
   - Collision audit: report any two distinct entries whose `pattern` with `{{...}}` replaced by `[BLANK]` is identical and neither has `disambiguator` set (must be `0` un-disambiguated collisions).
4. **Language & Content Checks:**
   - `meaningBn` and both `examples[0].bn`, `examples[1].bn` contain valid Unicode Bangla (`[\u0980-\u09FF]`) and no Bijoy/Latin mojibake artifacts.
   - `meaningEn`, `partOfSpeech`, and both `examples[0].en`, `examples[1].en` are non-empty clean English.
   - `synonyms` is a list of non-empty strings (may be `[]`); none duplicate `word`.
5. **Sentence Completion MCQ Checks:**
   - `sentenceCompletion` exists on **every** entry.
   - `sentenceWithBlank` contains `"_____"`, has no `[DU ...]`/`[BCS ...]` exam tags, and has no parenthetical Bangla translations.
   - `len(options) == 4`, all 4 strings non-empty, lowercase, and distinct.
   - `0 <= correctIndex <= 3`.
   - `options[correctIndex]` is one of the valid prepositions extracted from `pattern`'s `{{...}}` token (splitting on `/`).
   - **No ambiguous distractors:** None of the other 3 distractors may match any valid alternative preposition listed in `pattern`.
   - `optionMeaningsBn`, `explanationEn`, `sentenceTranslationBn` are **omitted**.
   - Check `correctIndex` distribution across the corpus (no heavy bias toward a single index).
6. **Letter & Set-of-25 Partitioning + Meta Sync:**
   - Allowed letters are only `"A"`..`"T"` and `"U-Z"` (no `"X"` or separate `"U"`/`"V"`/`"W"`/`"Y"`/`"Z"`).
   - For every letter group, every set except the last must have `wordCount === 25`, and the last set must have `1 <= wordCount <= 25`.
   - `PREPOSITIONS_SETS_META` and `PREPOSITIONS_LETTERS_META` in `src/data/prepositionsMeta.ts` match `src/data/prepositions.json` `wordIds`, `setNumber`, `letterSetNumber`, and totals 1-to-1.

### 7.2 Build & TypeScript Verification

- Run `npm run build` (`tsc && vite build`) → must exit with code `0` and zero TypeScript errors.

### 7.3 Desktop (`1280×800`) & Mobile (`375×812`) UI Verification

Verify against the running Vite dev/preview server in a real headless browser (e.g., Playwright/Selenium) or local browser:
1. **Home & Sidebar:**
   - `Expressions & Usage` shows `Idioms and Phrases` and `Appropriate Preposition` (full label readable without ugly clipping).
   - `Appropriate Preposition` Home view shows `A`–`T` + `Letters U–Z` grid, `sb = somebody · sth = something` legend, and `Favourite Prepositions` card.
2. **Letter Hub & Set Hub:**
   - Clicking a multi-set letter opens `LetterHubView` showing flat `Set 1`, `Set 2`, … (no tier headings).
   - Clicking a single-set letter (e.g., `Letters U–Z` if ≤25, or smaller letters) jumps straight to `SetHubView`.
   - Back buttons from `SetHubView` return to `LetterHubView` (multi-set) or Home (single-set).
3. **Study View (Desktop + `375×812` Mobile):**
   - **Explanation OFF:** Shows `[ ___ ]` blank + muted `sb`/`sth`/cue chips, zero tap-to-peek behavior, zero horizontal overflow, zero overlap with top-right Favourite star.
   - **Toggling `Space`/`E` / button:** Headword stays anchored at the same `(X, Y)` coordinates (no layout jump); preposition turns into highlighted pill + Bangla meaning appears; POS pill shown below; **no header TTS audio button**; synonyms hidden cleanly when `[]`; `relatedForms` shown when present; 2 example sentences + sentence audio work.
4. **Practice Flow:**
   - `PracticeHub` displays ONLY `1. Sentence Completion` (`4 Options`).
   - `SentenceCompletionMode` shows `"Fill in the blank with the most appropriate preposition:"`, 4 options (A–D) without per-option Bangla hints, and post-answer box shows ONLY `✓ Correct!` / `✕ Incorrect.` + targeted `word` + `meaningBn`.
   - Completion summary lists missed items with Favourite starring.
5. **Persistence & Regressions:**
   - Starring adds/removes items in `Favourite Prepositions` (`FavouritesHubView`), works in Study & Sentence Completion, and survives `Export` → `Import` backup round-trip.
   - `Reset progress` on `Appropriate Preposition` clears only `prepositions-*` progress.
   - Existing `GRE 333` and `Idioms and Phrases` views & practice modes remain completely unaffected.
