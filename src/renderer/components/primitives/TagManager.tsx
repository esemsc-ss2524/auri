import { useMemo, useState } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { Tags } from 'lucide-react';
import { ActionBar, ComponentHeader } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export interface TagManagerProps {
  title?: string;
  tags: string[];
  suggestedTags?: string[];
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function TagManager({
  title: initialTitle,
  tags: initialTags,
  suggestedTags: initialSuggestedTags,
  onAction,
}: TagManagerProps) {
  const [title = initialTitle || 'Tags'] = useTamboComponentState<string>(
    'title',
    initialTitle || 'Tags',
    initialTitle || 'Tags',
  );
  const [tags = initialTags, setTags] = useTamboComponentState<string[]>(
    'tags',
    initialTags,
    initialTags,
  );
  const [suggestedTags = initialSuggestedTags || []] = useTamboComponentState<string[]>(
    'suggestedTags',
    initialSuggestedTags || [],
    initialSuggestedTags || [],
  );
  const [newTag, setNewTag] = useState('');

  const actions: Action[] = [
    { id: 'copy', label: 'Copy Tags', type: 'primary' },
    { id: 'dismiss', label: 'Close', type: 'secondary' },
  ];

  const copyPayload = useMemo(() => ({ text: tags.join(', ') }), [tags]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'copy' ? copyPayload : undefined;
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

  const addTag = (tag: string) => {
    const normalized = tag.trim();
    if (!normalized) return;
    if (tags.includes(normalized)) return;
    setTags([...tags, normalized]);
  };

  const removeTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  };

  return (
    <div className="domain-component tag-manager">
      <ComponentHeader
        icon={Tags}
        title={title}
        subtitle="Add or remove tags"
      />

      <div className="component-body">
        <div className="tag-pills">
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              className="tag-pill"
              onClick={() => removeTag(tag)}
              aria-label={`Remove ${tag}`}
              title="Remove"
            >
              {tag}
            </button>
          ))}
        </div>

        <div className="tag-adder">
          <input
            type="text"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            placeholder="Add tag"
          />
          <button
            type="button"
            className="btn-small"
            onClick={() => {
              addTag(newTag);
              setNewTag('');
            }}
          >
            Add
          </button>
        </div>

        {suggestedTags.length > 0 && (
          <div className="tag-suggestions">
            <h4>Suggestions</h4>
            <div className="tag-pills">
              {suggestedTags.slice(0, 20).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="tag-pill"
                  onClick={() => addTag(tag)}
                  aria-label={`Add ${tag}`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}
