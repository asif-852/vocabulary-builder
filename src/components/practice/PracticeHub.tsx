import React, { useEffect, useState } from 'react';
import { PracticeModeId, VocabSourceId } from '../../data/vocabSchema';
import {
  SOURCES_INFO,
  getForeignSetMeta,
  getGroupVerbSetMeta,
  getSetWordRange,
  getSomarthokSetMeta,
  getSourcePracticeModes,
  getWordSentenceQuestions,
  isPhraseSource,
  isPrepositionSource,
  isGroupVerbSource,
  isOneWordSource,
  isBanglaSource,
  isEkkothaySource,
  isBiporitSource,
  isShobdarthoSource,
  isSomarthokSource,
  isSomoccharitoSource
} from '../../data/catalog';
import {
  loadSourceWords,
  loadAllCorpusWords,
  getFavouriteSetWords,
  isSourceLoaded,
  setNeedsAllCorporaForMeaning,
  prefetchBanglaFont
} from '../../data/index';
import { ArrowLeft, BookOpen, FileText, CheckSquare, Sparkles, Split } from 'lucide-react';

export type { PracticeModeId };

interface PracticeHubProps {
  sourceId: VocabSourceId;
  setNumber: number;
  setLabel: string;
  favouriteWordCount?: number;
  favouriteIds?: string[];
  onBackToSet: () => void;
  onSelectMode: (mode: PracticeModeId) => void;
}

export const PracticeHub: React.FC<PracticeHubProps> = ({
  sourceId,
  setNumber,
  setLabel,
  favouriteWordCount,
  favouriteIds,
  onBackToSet,
  onSelectMode
}) => {
  const sourceInfo = SOURCES_INFO[sourceId];
  const isPhrase = isPhraseSource(sourceId);
  const isPrep = isPrepositionSource(sourceId);
  const isGroupVerb = isGroupVerbSource(sourceId);
  const isOneWord = isOneWordSource(sourceId);
  const isEkkothay = isEkkothaySource(sourceId);
  const isBiporit = isBiporitSource(sourceId);
  const isShobdartho = isShobdarthoSource(sourceId);
  const isSomarthok = isSomarthokSource(sourceId);
  const isSomoccharito = isSomoccharitoSource(sourceId);
  const isBangla = isBanglaSource(sourceId);
  const { startWordIndex: startIdx, endWordIndex: endIdx, wordCount } = getSetWordRange(sourceId, setNumber);
  const isFav = favouriteWordCount !== undefined;
  const foreignMeta = sourceId === 'foreign' ? getForeignSetMeta(setNumber) : undefined;
  const gvQuestionCount = isGroupVerb && !isFav ? (getGroupVerbSetMeta(setNumber)?.questionCount ?? wordCount) : wordCount;
  const somarthokQuestionCount = isSomarthok && !isFav ? (getSomarthokSetMeta(setNumber)?.questionCount ?? wordCount) : wordCount;
  const singularNoun = isPhrase ? 'phrase' : isBiporit || isSomoccharito ? 'pair' : isPrep || isGroupVerb || isOneWord || isEkkothay ? 'entry' : 'word';
  const pluralNoun = isPhrase ? 'phrases' : isBiporit || isSomoccharito ? 'pairs' : isPrep || isGroupVerb || isOneWord || isEkkothay ? 'entries' : 'words';
  const [sourceLoadedTick, setSourceLoadedTick] = useState(0);

  useEffect(() => {
    prefetchBanglaFont();
    loadSourceWords(sourceId)
      .then(() => {
        setSourceLoadedTick(t => t + 1);
        if (!isPhrase && !isPrep && !isGroupVerb && !isOneWord && !isBangla && (isFav || setNeedsAllCorporaForMeaning(sourceId, setNumber))) {
          return loadAllCorpusWords();
        }
      })
      .catch(() => undefined);
  }, [sourceId, setNumber, isFav, isPhrase, isPrep, isGroupVerb, isOneWord, isBangla]);

  const favQuestionCount = isFav && (isGroupVerb || isSomarthok) && favouriteIds && isSourceLoaded(sourceId) && sourceLoadedTick >= 0
    ? getFavouriteSetWords(sourceId, favouriteIds, setNumber).reduce(
        (sum, w) => sum + getWordSentenceQuestions(w).length,
        0
      )
    : undefined;

  const allModes: {
    id: PracticeModeId;
    title: string;
    description: string;
    icon: React.ReactNode;
    badge: string;
  }[] = [
    {
      id: 'meaning',
      title: 'Find the Meaning',
      description: isPhrase
        ? 'Choose the correct meaning among 4 plausible options.'
        : 'Choose the correct dictionary definition among 4 plausible options.',
      icon: <BookOpen size={20} color="#2563eb" />,
      badge: '4 Options'
    },
    {
      id: 'sentence',
      title: isOneWord ? 'One Word Substitution' : 'Sentence Completion',
      description: isPrep
        ? 'Fill in the blank with the appropriate preposition among 4 options.'
        : isGroupVerb
        ? 'Fill in the blank with the appropriate phrasal verb among 4 options.'
        : isOneWord
        ? 'Choose the single word that best substitutes the given expression among 4 options.'
        : 'Exam-style sentences with blanks and 5 plausible options. Includes full Bangla option breakdowns.',
      icon: <FileText size={20} color="#059669" />,
      badge: isPrep || isGroupVerb || isOneWord ? '4 Options' : '5 Options'
    },
    {
      id: 'multi_synonym',
      title: 'Synonyms Finding (Multiple Options)',
      description: 'Select all correct synonyms among the checkboxes. Comprehensive test of lexical range.',
      icon: <CheckSquare size={20} color="#d97706" />,
      badge: '6-7 Checkboxes'
    },
    {
      id: 'single_synonym',
      title: 'Synonym Finding (One Option)',
      description: 'Single-choice synonym drill: pick the closest synonym among 4 options with trap distractors.',
      icon: <Sparkles size={20} color="#6a4fb3" />,
      badge: '4 Options'
    },
    {
      id: 'single_antonym',
      title: 'Antonym Finding (One Option)',
      description: 'Pick the word most nearly opposite in meaning among 4 options, including synonym trap distractors.',
      icon: <Split size={20} color="#dc2626" />,
      badge: '4 Options (Opposite Meaning)'
    },
    {
      id: 'bangla_mcq',
      title: isEkkothay ? 'One-Word Expression MCQ' : isBiporit ? 'Antonyms MCQ' : isShobdartho ? 'Word Meaning MCQ' : isSomarthok ? 'Synonyms MCQ' : 'Confusable Pairs MCQ',
      description: isEkkothay
        ? 'Choose the exact Bengali one-word expression for each phrase across exam-style MCQs.'
        : isBiporit
        ? 'Choose the exact antonym of Bengali words across exam-style MCQs.'
        : isShobdartho
        ? 'Choose the exact meaning of Bengali words across exam-style MCQs.'
        : isSomarthok
        ? 'Choose the exact synonym or spot the odd one out across exam-style Bengali MCQs.'
        : 'Choose the exact meaning of confusable Bengali word pairs across exam-style MCQs.',
      icon: <FileText size={20} color="#6a4fb3" />,
      badge: '4 Options (ক–ঘ)'
    }
  ];

  const allowedModes = new Set(getSourcePracticeModes(sourceId));
  const modes = allModes
    .filter(m => allowedModes.has(m.id))
    .map((m, idx) => ({
      ...m,
      title: `${idx + 1}. ${m.title}`
    }));

  if (isFav && favouriteWordCount === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div>
          <button
            onClick={onBackToSet}
            className="pill-button"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <ArrowLeft size={16} />
            <span>Back to Set</span>
          </button>
        </div>
        <div style={{
          backgroundColor: '#ffffff',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          padding: '28px 24px',
          textAlign: 'center',
          color: 'var(--text-secondary)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          This favourites set is empty now.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <button
          onClick={onBackToSet}
          className="pill-button"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>
      </div>

      <div style={{
        backgroundColor: '#ffffff',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)',
        padding: '24px',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px'
      }}>
        <div>
          <div
            className={isBangla ? 'bangla-text' : undefined}
            style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}
          >
            {sourceInfo.title}
          </div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
            <span className={isBangla ? 'bangla-text' : undefined}>{setLabel}</span>: Practice Modes
          </h2>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {isFav
              ? isGroupVerb || isSomarthok
                ? favQuestionCount !== undefined
                  ? `${favouriteWordCount} favourite ${favouriteWordCount === 1 ? singularNoun : pluralNoun} (${favQuestionCount} question${favQuestionCount === 1 ? '' : 's'}) · Test your mastery with ${isSomarthok ? 'Synonyms MCQ' : 'Sentence Completion'}`
                  : `${favouriteWordCount} favourite ${favouriteWordCount === 1 ? singularNoun : pluralNoun} · Test your mastery with ${isSomarthok ? 'Synonyms MCQ' : 'Sentence Completion'}`
                : `${favouriteWordCount} favourite ${favouriteWordCount === 1 ? singularNoun : pluralNoun} (${favouriteWordCount} question${favouriteWordCount === 1 ? '' : 's'}) · Test your mastery with interactive practice drills`
              : isPhrase
              ? `${sourceId === 'foreign' && foreignMeta ? `${foreignMeta.rangeLabel} · ` : ''}${wordCount} question${wordCount === 1 ? '' : 's'} · Test your mastery with Find the Meaning`
              : isPrep
              ? `${wordCount} question${wordCount === 1 ? '' : 's'} · Test your mastery with Sentence Completion`
              : isGroupVerb
              ? `${gvQuestionCount} question${gvQuestionCount === 1 ? '' : 's'}${gvQuestionCount !== wordCount ? ` (${wordCount} ${wordCount === 1 ? singularNoun : pluralNoun})` : ''} · Test your mastery with Sentence Completion`
              : isOneWord
              ? `${wordCount} question${wordCount === 1 ? '' : 's'} · Test your mastery with One Word Substitution`
              : isEkkothay
              ? `${wordCount} question${wordCount === 1 ? '' : 's'} · Test your mastery with One-Word Expression MCQ`
              : isShobdartho
              ? `${wordCount} question${wordCount === 1 ? '' : 's'} · Test your mastery with Word Meaning MCQ`
              : isSomarthok
              ? `${somarthokQuestionCount} question${somarthokQuestionCount === 1 ? '' : 's'}${somarthokQuestionCount !== wordCount ? ` (${wordCount} ${wordCount === 1 ? singularNoun : pluralNoun})` : ''} · Test your mastery with Synonyms MCQ`
              : isSomoccharito
              ? `${wordCount} question${wordCount === 1 ? '' : 's'} · Test your mastery with Confusable Pairs MCQ`
              : `Words ${startIdx}-${endIdx} (${wordCount} questions per mode) · Test your mastery with interactive practice drills`}
          </p>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '14px'
        }}>
          {modes.map(m => (
            <div
              key={m.id}
              onClick={() => onSelectMode(m.id)}
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                padding: '18px 16px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                transition: 'all 0.15s ease',
                boxShadow: 'var(--shadow-sm)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--practice-border)';
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = 'var(--shadow-md)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-color)';
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {m.icon}
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {m.title}
                  </h3>
                </div>
              </div>

              <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {m.description}
              </p>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '6px' }}>
                <span
                  className={isBangla ? 'bangla-text' : undefined}
                  style={{
                    fontSize: '0.725rem',
                    fontWeight: 600,
                    backgroundColor: 'var(--practice-bg)',
                    color: 'var(--practice-desc)',
                    padding: '2px 8px',
                    borderRadius: '4px'
                  }}
                >
                  {m.badge}
                </span>
                <span style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--practice-cta)' }}>
                  Start →
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
