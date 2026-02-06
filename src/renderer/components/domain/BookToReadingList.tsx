import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar, EditableField } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

export interface BookToReadingListProps {
  title: string;
  author?: string;
  isbn?: string;
  genre?: string[];
  publicationYear?: number;
  synopsis?: string;
  sourceLink?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function BookToReadingList({
  title: initialTitle,
  author: initialAuthor,
  isbn: initialIsbn,
  synopsis: initialSynopsis,
  sourceLink: initialSourceLink,
  genre: initialGenre,
  publicationYear: initialPublicationYear,
  onAction,
}: BookToReadingListProps) {
  const [title = initialTitle, setTitle] = useTamboComponentState<string>(
    'title',
    initialTitle,
    initialTitle,
  );
  const [author = initialAuthor || '', setAuthor] = useTamboComponentState<string>(
    'author',
    initialAuthor || '',
    initialAuthor || '',
  );
  const [isbn = initialIsbn || '', setIsbn] = useTamboComponentState<string>(
    'isbn',
    initialIsbn || '',
    initialIsbn || '',
  );
  const [synopsis = initialSynopsis || '', setSynopsis] = useTamboComponentState<string>(
    'synopsis',
    initialSynopsis || '',
    initialSynopsis || '',
  );
  const [sourceLink = initialSourceLink || '', setSourceLink] = useTamboComponentState<string>(
    'sourceLink',
    initialSourceLink || '',
    initialSourceLink || '',
  );
  const [genre = initialGenre || []] = useTamboComponentState<string[]>(
    'genre',
    initialGenre || [],
    initialGenre || [],
  );

  const actions: Action[] = [
    { id: 'reading-list:add', label: 'Add to Reading List', type: 'primary' },
    { id: 'search', label: 'Search', type: 'secondary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const payloads = useMemo(() => {
    const searchText = isbn.trim() || [title.trim(), author.trim()].filter(Boolean).join(' ');
    return {
      add: {
        title: title.trim(),
        author: author.trim() || undefined,
        isbn: isbn.trim() || undefined,
        sourceLink: sourceLink.trim() || undefined,
      },
      search: {
        text: searchText,
      },
    };
  }, [author, isbn, sourceLink, title]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'reading-list:add'
      ? payloads.add
      : actionId === 'search'
        ? payloads.search
        : undefined;

    if (!onAction) {
      runAuriActionFallback(actionId, payload);
      return;
    }

    if (payload) {
      onAction(actionId, payload);
      return;
    }

    onAction(actionId);
  };

  return (
    <div className="domain-component book-to-reading-list">
      <header className="component-header">
        <span className="type-icon">B</span>
        <div className="type-info">
          <h2>Book</h2>
          <span className="hint">Review details before saving</span>
        </div>
      </header>

      <div className="component-body">
        <EditableField
          value={title}
          onChange={setTitle}
          placeholder="Book title"
          className="field-title"
        />

        <EditableField
          value={author}
          onChange={setAuthor}
          label="Author"
          placeholder="Add author"
        />

        <div className="field-grid">
          <EditableField
            value={isbn}
            onChange={setIsbn}
            label="ISBN"
            placeholder="Add ISBN"
          />
          <div className="static-field">
            <div className="static-field-label">Year</div>
            <div className="static-field-value">
              {typeof initialPublicationYear === 'number' && Number.isFinite(initialPublicationYear)
                ? initialPublicationYear
                : '—'}
            </div>
          </div>
        </div>

        <EditableField
          value={sourceLink}
          onChange={setSourceLink}
          label="Source link"
          placeholder="Add source link"
        />

        {genre.length > 0 && (
          <div className="tag-list">
            <h4>Genre</h4>
            <div className="tag-pills">
              {genre.slice(0, 8).map((tag) => (
                <span key={tag} className="tag-pill">{tag}</span>
              ))}
              {genre.length > 8 && (
                <span className="tag-pill">+{genre.length - 8} more</span>
              )}
            </div>
          </div>
        )}

        <EditableField
          value={synopsis}
          onChange={setSynopsis}
          label="Synopsis"
          placeholder="Add synopsis"
          multiline
        />
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}
