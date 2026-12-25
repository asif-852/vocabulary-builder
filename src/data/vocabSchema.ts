export type AppUniverse = 'english' | 'bangla';

export type BanglaSectionId =
  | 'bagdhara'
  | 'ekkothay'
  | 'somarthok'
  | 'biporit'
  | 'shobdartho'
  | 'somoccharito';

export type VocabSourceId =
  | 'gre333'
  | 'wordsmart1'
  | 'wordsmart2'
  | 'idioms'
  | 'foreign'
  | 'prepositions'
  | 'groupverbs'
  | 'oneword'
  | 'bagdhara'
  | 'ekkothay'
  | 'biporit'
  | 'shobdartho'
  | 'somarthok'
  | 'somoccharito';

export type PracticeModeId =
  | 'meaning'
  | 'sentence'
  | 'multi_synonym'
  | 'single_synonym'
  | 'single_antonym'
  | 'bangla_mcq';

export type IdiomTier = 1 | 2 | 3;

export type PhraseGrammarRole = 'verb' | 'noun' | 'adjective' | 'adverb' | 'clause';

export interface ExampleSentence {
  en: string; // e.g., "Teachers often admonish students who arrive late."
  bn: string; // e.g., "দেরিতে আসা শিক্ষার্থীদের শিক্ষকরা প্রায়ই সতর্ক করেন।"
}

export interface GroupVerbSecondaryMeaning {
  meaningEn: string;
  meaningBn: string;
}

export interface ConfusableTwinItem {
  word: string;
  parts: [string, string, string];
  meaningBn: string;
}

export interface ConfusablePairData {
  first: ConfusableTwinItem;
  second: ConfusableTwinItem;
}

export interface AntonymPairData {
  left: string;
  right: string;
  leftGloss?: string;
  rightGloss?: string;
}

export interface SynonymChipItem {
  word: string;
  hint: string;
  core?: boolean;
}

export interface SynonymGroupData {
  items: SynonymChipItem[];
  trap?: string;
}

export interface SentenceCompletionQuestion {
  sentenceWithBlank: string; // Exam-standard sentence with "_____"
  options: string[]; // 5 options (A-E) for vocab books; 4 options (A-D) for prepositions & groupverbs
  correctIndex: number; // 0 to options.length - 1
  senseMeaningEn?: string; // Exact sense tested by this question (groupverbs multi-meaning)
  senseMeaningBn?: string; // Exact Bangla sense tested by this question (groupverbs)
  optionMeaningsBn?: string[]; // Present for vocab books; omitted for prepositions
  explanationEn?: string; // Present for vocab books; omitted for prepositions
  sentenceTranslationBn?: string; // Present for vocab books; omitted for prepositions
}

export interface MultiSynonymOption {
  word: string;
  isSynonym: boolean;
  meaningBn: string;
}

export interface MultiSynonymData {
  options: MultiSynonymOption[];
}

export interface SingleChoiceLexicalQuestion {
  options: [string, string, string, string];
  correctIndex: number;
  optionMeaningsBn?: [string, string, string, string];
}

export interface VocabWord {
  id: string;                 // e.g., "gre333-006", "idioms-0001", "foreign-001", "prepositions-0001", "groupverbs-0001", "oneword-0001"
  source: VocabSourceId;      // "gre333" | "wordsmart1" | "wordsmart2" | "idioms" | "foreign" | "prepositions" | "groupverbs" | "oneword"
  setNumber: number;          // 1-based set index
  indexInSource: number;      // 1-based index within the source
  word: string;               // e.g., "Admonish", "At daggers drawn", "Prima facie", "Accuse (sb) of (sth)"
  baseVerb?: string;          // Root verb in lowercase for phrasal verbs, e.g., "break"
  partOfSpeech?: string;      // e.g., "verb" | "noun" | "adjective" (omitted for idioms/foreign/oneword)
  isContronym?: boolean;      // True for auto-antonyms (e.g., "Sanction", "Cleave") so opposite-sense traps are omitted in single syn/ant drills
  contronymNote?: string;     // Short study-card note for contronyms (vocab books)
  grammarRole?: PhraseGrammarRole; // Internal-only grammatical bucket for phrase Mode 1 distractor matching (never displayed in UI)
  pronunciationEn?: string;   // e.g., "ad-MON-ish" (omitted for idioms/foreign/prepositions)
  pronunciationBn?: string;   // e.g., "অ্যাড-মনিশ" (omitted for idioms/foreign/prepositions)
  origin?: string;            // e.g., "Latin" | "French" (for foreign phrases)
  genreId?: string;           // e.g., "persons_roles" .. "miscellaneous" (for oneword)
  letter?: string;            // e.g., "A" .. "Z" (for idioms) or "A" .. "T", "U-Z" (for prepositions)
  tier?: IdiomTier;           // 1 | 2 | 3 (for idioms, groupverbs & oneword)
  tierSetNumber?: number;     // 1-based set index within letter/genre tier
  letterSetNumber?: number;   // 1-based set index within letter group (for prepositions)
  bucketId?: string;          // Letter bucket ID for Bangla Birochon sections
  bucketSetNumber?: number;   // 1-based set index within Bangla letter bucket
  themeBn?: string;           // Theme heading for Ek Kothay Prokash entries
  pattern?: string;           // e.g., "Accuse (sb) {{of}} (sth)" (for prepositions)
  disambiguator?: string;     // Optional short cue shown in Explanation OFF when headword+slot collide
  relatedForms?: string[];    // Optional 1-line notes, e.g. ["Compare: Abhorrent to (sb) (adj.)"]
  preferenceNote?: string;    // Short exam-preference note when an alternative preposition is also valid
  meaningBn: string;          // e.g., "সতর্ক করা বা মৃদু তিরস্কার করা"
  meaningEn: string;          // Concise source meaning
  otherMeanings?: GroupVerbSecondaryMeaning[]; // Additional senses (English + Bangla) for multi-meaning phrasal verbs
  synonyms: string[];         // 3-4 for vocab books; 0+ for idioms/foreign/prepositions/groupverbs
  antonyms?: string[];        // 3-4 for vocab books; omitted for idioms/foreign/prepositions/groupverbs
  examples: ExampleSentence[]; // 2 contextual demo sentences (1 primary for multi-meaning group verbs)
  sentenceCompletion?: SentenceCompletionQuestion; // Sentence completion question (vocab books, prepositions & groupverbs)
  sentenceCompletions?: SentenceCompletionQuestion[]; // One question per sense for multi-meaning group verbs
  multiSynonyms?: MultiSynonymData; // High-caliber multi-synonym question options (vocab books)
  singleSynonymQuestion?: SingleChoiceLexicalQuestion; // Curated single-synonym MCQ (vocab books)
  singleAntonymQuestion?: SingleChoiceLexicalQuestion; // Curated single-antonym MCQ (vocab books)
  confusablePair?: ConfusablePairData; // Twin confusable Bengali pair data
  antonymPair?: AntonymPairData; // Aligned Bengali antonym pair data
  synonymGroup?: SynonymGroupData; // Single-headword Bengali synonym chip cloud data
}

export interface VocabSet {
  sourceId: VocabSourceId;
  setNumber: number;
  wordCount: number;
  startWordIndex: number;
  endWordIndex: number;
  words: VocabWord[];
}
