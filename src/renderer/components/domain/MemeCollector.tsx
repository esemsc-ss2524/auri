import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar, EditableField } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

type MemeCategory = 'reaction' | 'relatable' | 'wholesome' | 'cursed' | 'other';

export interface MemeCollectorProps {
  caption?: string;
  template?: string;
  tags?: string[];
  source?: string;
  category?: MemeCategory;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function MemeCollector({
  caption: initialCaption,
  template: initialTemplate,
  tags: initialTags,
  source: initialSource,
  category: initialCategory,
  onAction,
}: MemeCollectorProps) {
  const [caption = initialCaption || '', setCaption] = useTamboComponentState<string>(
    'caption',
    initialCaption || '',
    initialCaption || '',
  );
  const [template = initialTemplate || '', setTemplate] = useTamboComponentState<string>(
    'template',
    initialTemplate || '',
    initialTemplate || '',
  );
  const [source = initialSource || '', setSource] = useTamboComponentState<string>(
    'source',
    initialSource || '',
    initialSource || '',
  );
  const [category = initialCategory || 'other', setCategory] = useTamboComponentState<MemeCategory>(
    'category',
    initialCategory || 'other',
    initialCategory || 'other',
  );
  const [tags = initialTags || []] = useTamboComponentState<string[]>(
    'tags',
    initialTags || [],
    initialTags || [],
  );

  const actions: Action[] = [
    { id: 'file:save', label: 'Save', type: 'primary' },
    { id: 'copy', label: 'Copy caption', type: 'secondary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const payloads = useMemo(() => {
    const copyText = [caption, template && `Template: ${template}`, source && `Source: ${source}`]
      .filter(Boolean)
      .join('\n');

    return {
      copy: { text: copyText },
      save: {
        folder: 'Memes',
        subfolder: category,
      },
    };
  }, [caption, category, source, template]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'copy'
      ? payloads.copy
      : actionId === 'file:save'
        ? payloads.save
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
    <div className="domain-component meme-collector">
      <header className="component-header">
        <span className="type-icon">M</span>
        <div className="type-info">
          <h2>Meme</h2>
          <span className="hint">Save it, copy the caption, or refine the tags</span>
        </div>
      </header>

      <div className="component-body">
        <EditableField
          value={caption}
          onChange={setCaption}
          label="Caption"
          placeholder="Add caption"
        />

        <EditableField
          value={template}
          onChange={setTemplate}
          label="Template"
          placeholder="Add template"
        />

        <EditableField
          value={source}
          onChange={setSource}
          label="Source"
          placeholder="Add source"
        />

        <div className="field-grid">
          <div className="category-select">
            <label>Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MemeCategory)}
            >
              <option value="reaction">Reaction</option>
              <option value="relatable">Relatable</option>
              <option value="wholesome">Wholesome</option>
              <option value="cursed">Cursed</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        {tags.length > 0 && (
          <div className="tag-list">
            <h4>Tags</h4>
            <div className="tag-pills">
              {tags.slice(0, 10).map((tag) => (
                <span key={tag} className="tag-pill">{tag}</span>
              ))}
              {tags.length > 10 && (
                <span className="tag-pill">+{tags.length - 10} more</span>
              )}
            </div>
          </div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}
