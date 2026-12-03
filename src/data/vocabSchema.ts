export type VocabSourceId = 'gre333' | 'wordsmart1' | 'wordsmart2' | 'idioms' | 'foreign' | 'prepositions';

export type PracticeModeId = 'meaning' | 'sentence' | 'multi_synonym' | 'single_synonym' | 'single_antonym';

export type IdiomTier = 1 | 2 | 3;

export interface ExampleSentence {
  en: string; // e.g., "Teachers often admonish students who arrive late."
  bn: string; // e.g., "দেরিতে আসা শিক্ষার্থীদের শিক্ষকরা প্রায়ই সতর্ক করেন।"
}

export interface SentenceCompletionQuestion {
  sentenceWithBlank: string; // Exam-standard sentence with "_____"
  options: string[]; // 5 options (A-E) for vocab books; 4 options (A-D) for prepositions
  correctIndex: number; // 0 to options.length - 1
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

export interface VocabWord {
  id: string;                 // e.g., "gre333-006", "idioms-0001", "foreign-001", "prepositions-0001"
  source: VocabSourceId;      // "gre333" | "wordsmart1" | "wordsmart2" | "idioms" | "foreign" | "prepositions"
  setNumber: number;          // 1-based set index
  indexInSource: number;      // 1-based index within the source
  word: string;               // e.g., "Admonish", "At daggers drawn", "Prima facie", "Accuse (sb) of (sth)"
  partOfSpeech?: string;      // e.g., "verb" | "noun" | "adjective" (omitted for idioms/foreign)
  pronunciationEn?: string;   // e.g., "ad-MON-ish" (omitted for idioms/foreign/prepositions)
  pronunciationBn?: string;   // e.g., "অ্যাড-মনিশ" (omitted for idioms/foreign/prepositions)
  origin?: string;            // e.g., "Latin" | "French" (for foreign phrases)
  letter?: string;            // e.g., "A" .. "Z" (for idioms) or "A" .. "T", "U-Z" (for prepositions)
  tier?: IdiomTier;           // 1 | 2 | 3 (for idioms)
  tierSetNumber?: number;     // 1-based set index within letter tier (for idioms)
  letterSetNumber?: number;   // 1-based set index within letter group (for prepositions)
  pattern?: string;           // e.g., "Accuse (sb) {{of}} (sth)" (for prepositions)
  disambiguator?: string;     // Optional short cue shown in Explanation OFF when headword+slot collide
  relatedForms?: string[];    // Optional 1-line notes, e.g. ["Compare: Abhorrent to (sb) (adj.)"]
  meaningBn: string;          // e.g., "সতর্ক করা বা মৃদু তিরস্কার করা"
  meaningEn: string;          // Concise source meaning
  synonyms: string[];         // 3-4 for vocab books; 0+ for idioms/foreign/prepositions
  antonyms?: string[];        // 3-4 for vocab books; omitted for idioms/foreign/prepositions
  examples: [ExampleSentence, ExampleSentence]; // 2 contextual demo sentences with Bangla translations
  sentenceCompletion?: SentenceCompletionQuestion; // Sentence completion question (vocab books & prepositions)
  multiSynonyms?: MultiSynonymData; // High-caliber multi-synonym question options (vocab books)
}

export interface VocabSet {
  sourceId: VocabSourceId;
  setNumber: number;
  wordCount: number;
  startWordIndex: number;
  endWordIndex: number;
  words: VocabWord[];
}
