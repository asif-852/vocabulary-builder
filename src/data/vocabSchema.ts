export type VocabSourceId = 'gre333' | 'wordsmart1' | 'wordsmart2' | 'idioms' | 'foreign';

export type IdiomTier = 1 | 2 | 3;

export interface ExampleSentence {
  en: string; // e.g., "Teachers often admonish students who arrive late."
  bn: string; // e.g., "দেরিতে আসা শিক্ষার্থীদের শিক্ষকরা প্রায়ই সতর্ক করেন।"
}

export interface SentenceCompletionQuestion {
  sentenceWithBlank: string; // Exam-standard sentence with "_____"
  options: [string, string, string, string, string]; // 5 options (A-E), 1 correct + 4 plausible same-POS distractors
  correctIndex: number; // 0 to 4
  optionMeaningsBn: [string, string, string, string, string]; // e.g., ["সতর্ক করা", "প্রশংসা করা", ...]
  explanationEn: string; // e.g., "To admonish (v.) means to express warning or disapproval gently."
  sentenceTranslationBn: string; // Full Bangla translation of the completed sentence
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
  id: string;                 // e.g., "gre333-006", "idioms-0001", "foreign-001"
  source: VocabSourceId;      // "gre333" | "wordsmart1" | "wordsmart2" | "idioms" | "foreign"
  setNumber: number;          // 1-based set index
  indexInSource: number;      // 1-based index within the source
  word: string;               // e.g., "Admonish", "At daggers drawn", "Prima facie"
  partOfSpeech?: string;      // e.g., "verb" | "noun" | "adjective" (omitted for idioms/foreign)
  pronunciationEn?: string;   // e.g., "ad-MON-ish" (omitted for idioms/foreign)
  pronunciationBn?: string;   // e.g., "অ্যাড-মনিশ" (omitted for idioms/foreign)
  origin?: string;            // e.g., "Latin" | "French" (for foreign phrases)
  letter?: string;            // e.g., "A" .. "Z" (for idioms)
  tier?: IdiomTier;           // 1 | 2 | 3 (for idioms)
  tierSetNumber?: number;     // 1-based set index within letter tier (for idioms)
  meaningBn: string;          // e.g., "সতর্ক করা বা মৃদু তিরস্কার করা"
  meaningEn: string;          // Concise source meaning
  synonyms: string[];         // 3-4 for vocab books; 0+ for idioms/foreign (empty if none fits)
  antonyms?: string[];        // 3-4 for vocab books; omitted for idioms/foreign
  examples: [ExampleSentence, ExampleSentence]; // 2 contextual demo sentences with Bangla translations
  sentenceCompletion?: SentenceCompletionQuestion; // 5-option sentence completion question (vocab books)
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
