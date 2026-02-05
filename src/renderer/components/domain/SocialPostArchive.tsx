import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar, EditableField } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

type SocialPlatform = 'twitter' | 'instagram' | 'linkedin' | 'reddit' | 'facebook' | 'other';

export interface SocialPostArchiveProps {
  platform: SocialPlatform;
  author?: string;
  username?: string;
  content: string;
  timestamp?: string;
  hashtags?: string[];
  mentions?: string[];
  postUrl?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function SocialPostArchive({
  platform: initialPlatform,
  author: initialAuthor,
  username: initialUsername,
  content: initialContent,
  timestamp: initialTimestamp,
  hashtags: initialHashtags,
  mentions: initialMentions,
  postUrl: initialPostUrl,
  onAction,
}: SocialPostArchiveProps) {
  const [platform = initialPlatform] = useTamboComponentState<SocialPlatform>(
    'platform',
    initialPlatform,
    initialPlatform,
  );
  const [author = initialAuthor || '', setAuthor] = useTamboComponentState<string>(
    'author',
    initialAuthor || '',
    initialAuthor || '',
  );
  const [username = initialUsername || '', setUsername] = useTamboComponentState<string>(
    'username',
    initialUsername || '',
    initialUsername || '',
  );
  const [content = initialContent, setContent] = useTamboComponentState<string>(
    'content',
    initialContent,
    initialContent,
  );
  const [timestamp = initialTimestamp || '', setTimestamp] = useTamboComponentState<string>(
    'timestamp',
    initialTimestamp || '',
    initialTimestamp || '',
  );
  const [postUrl = initialPostUrl || '', setPostUrl] = useTamboComponentState<string>(
    'postUrl',
    initialPostUrl || '',
    initialPostUrl || '',
  );
  const [hashtags = initialHashtags || []] = useTamboComponentState<string[]>(
    'hashtags',
    initialHashtags || [],
    initialHashtags || [],
  );
  const [mentions = initialMentions || []] = useTamboComponentState<string[]>(
    'mentions',
    initialMentions || [],
    initialMentions || [],
  );

  const actions: Action[] = [
    { id: 'bookmark:save', label: 'Save Bookmark', type: 'primary' },
    { id: 'copy', label: 'Copy', type: 'secondary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const payloads = useMemo(() => {
    const cleanContent = content.trim();
    return {
      bookmark: {
        platform,
        author: author.trim() || undefined,
        username: username.trim() || undefined,
        content: cleanContent,
        timestamp: timestamp.trim() || undefined,
        hashtags,
        mentions,
        postUrl: postUrl.trim() || undefined,
      },
      copy: {
        text: [
          `${platform}${username.trim() ? ` (@${username.trim()})` : ''}`,
          cleanContent,
          postUrl.trim() && `URL: ${postUrl.trim()}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
      },
    };
  }, [author, content, hashtags, mentions, platform, postUrl, timestamp, username]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'bookmark:save'
      ? payloads.bookmark
      : actionId === 'copy'
        ? payloads.copy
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
    <div className="domain-component social-post-archive">
      <header className="component-header">
        <span className="type-icon">S</span>
        <div className="type-info">
          <h2>Social post</h2>
          <span className="hint">Archive it for later</span>
        </div>
      </header>

      <div className="component-body">
        <div className="field-grid">
          <EditableField
            value={author}
            onChange={setAuthor}
            label="Author"
            placeholder="Add author"
          />
          <EditableField
            value={username}
            onChange={setUsername}
            label="Username"
            placeholder="Add username"
          />
        </div>

        <EditableField
          value={timestamp}
          onChange={setTimestamp}
          label="Timestamp"
          placeholder="Add timestamp"
        />

        <EditableField
          value={postUrl}
          onChange={setPostUrl}
          label="URL"
          placeholder="Add URL"
        />

        <EditableField
          value={content}
          onChange={setContent}
          label="Content"
          placeholder="Add post content"
          multiline
        />

        {(hashtags.length > 0 || mentions.length > 0) && (
          <div className="tag-list">
            <h4>Entities</h4>
            <div className="tag-pills">
              {hashtags.slice(0, 10).map((tag) => (
                <span key={`h-${tag}`} className="tag-pill">#{tag}</span>
              ))}
              {mentions.slice(0, 10).map((tag) => (
                <span key={`m-${tag}`} className="tag-pill">@{tag}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}
