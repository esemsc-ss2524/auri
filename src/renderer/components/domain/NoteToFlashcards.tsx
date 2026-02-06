import { useState } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import { EditableField, ActionBar, ComponentHeader } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

interface Flashcard {
  front: string;
  back: string;
  tags?: string[];
}

export interface NoteToFlashcardsProps {
  topic?: string;
  cards: Flashcard[];
  source?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

/**
 * Flashcards component for study notes
 * Uses useTamboComponentState so AI can update through conversation
 */
export function NoteToFlashcards({
  topic: initialTopic,
  cards: initialCards,
  source,
  onAction,
}: NoteToFlashcardsProps) {
  // Use Tambo component state for AI-updatable fields
  const [topic = initialTopic || 'Study Notes', setTopic] = useTamboComponentState<string>('topic', initialTopic || 'Study Notes', initialTopic || 'Study Notes');
  const [cards = initialCards || [], setCards] = useTamboComponentState<Flashcard[]>('cards', initialCards || [], initialCards || []);
  // Local state for navigation (not AI-controlled)
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);

  const actions: Action[] = [
    { id: 'flashcards:export', label: 'Export Flashcards', type: 'primary' },
    { id: 'dismiss', label: 'Close', type: 'secondary' },
  ];

  const currentCard = cards[currentIndex];

  const handlePrevCard = () => {
    setCurrentIndex(prev => Math.max(0, prev - 1));
    setShowAnswer(false);
  };

  const handleNextCard = () => {
    setCurrentIndex(prev => Math.min(cards.length - 1, prev + 1));
    setShowAnswer(false);
  };

  const handleUpdateCard = (field: 'front' | 'back', value: string) => {
    // useTamboComponentState doesn't support function updaters, so compute new value directly
    const newCards = cards.map((card, i) =>
      i === currentIndex ? { ...card, [field]: value } : card
    );
    setCards(newCards);
  };

  const handleDeleteCard = () => {
    if (cards.length > 1) {
      const newCards = cards.filter((_, i) => i !== currentIndex);
      setCards(newCards);
      setCurrentIndex(Math.min(currentIndex, newCards.length - 1));
    }
  };

  const handleAddCard = () => {
    const newCards = [...cards, { front: 'New question?', back: 'Answer here' }];
    setCards(newCards);
    setCurrentIndex(newCards.length - 1);
    setShowAnswer(false);
  };

  const handleAction = (actionId: string) => {
    if (!onAction) {
      if (actionId === 'flashcards:export') {
        runAuriActionFallback(actionId, { topic, cards, source });
        return;
      }

      runAuriActionFallback(actionId);
      return;
    }
    if (actionId === 'flashcards:export') {
      onAction(actionId, { topic, cards, source });
    } else {
      onAction(actionId);
    }
  };

  return (
    <div className="domain-component note-to-flashcards">
      <ComponentHeader
        icon={BookOpen}
        title="Flashcards"
        subtitle={`${cards.length} cards`}
      />

      <div className="component-body">
        <EditableField
          value={topic}
          onChange={setTopic}
          placeholder="Topic"
          className="field-title"
        />

        {currentCard && (
          <div className="flashcard-viewer">
            <div
              className={`flashcard ${showAnswer ? 'flipped' : ''}`}
              onClick={() => setShowAnswer(!showAnswer)}
            >
              <div className="flashcard-inner">
                <div className="flashcard-front">
                  <span className="card-label">Question</span>
                  <textarea
                    value={currentCard.front}
                    onChange={(e) => handleUpdateCard('front', e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="card-content"
                  />
                </div>
                <div className="flashcard-back">
                  <span className="card-label">Answer</span>
                  <textarea
                    value={currentCard.back}
                    onChange={(e) => handleUpdateCard('back', e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="card-content"
                  />
                </div>
              </div>
            </div>

            <div className="flashcard-controls">
              <button
                className="nav-btn"
                onClick={handlePrevCard}
                disabled={currentIndex === 0}
                aria-label="Previous card"
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <span className="card-counter">
                {currentIndex + 1} / {cards.length}
              </span>
              <button
                className="nav-btn"
                onClick={handleNextCard}
                disabled={currentIndex === cards.length - 1}
                aria-label="Next card"
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="card-actions">
              <button className="btn-small" onClick={handleAddCard}>
                + Add Card
              </button>
              <button
                className="btn-small btn-danger"
                onClick={handleDeleteCard}
                disabled={cards.length <= 1}
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {!showAnswer && currentCard && (
          <p className="tap-hint">Click card to reveal answer</p>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}
