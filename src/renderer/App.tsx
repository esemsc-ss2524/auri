import { useState, useEffect, useMemo } from 'react';
import { TamboProvider, useTamboThreadInput, useTamboThread } from '@tambo-ai/react';
import type { ContextHelpers } from '@tambo-ai/react';
import type { ScreenshotData, OverlayStatus, AnalysisResult, NextStep, UIWindowData } from '../shared/types';
import {
  tamboComponents,
  InteractableEvent,
  InteractableChecklist,
  InteractableReceipt,
  InteractableFlashcards,
  InteractableGeneric,
  InteractableMeme,
  InteractableBook,
  InteractableMath,
  InteractableRecipe,
  InteractableProduct,
  InteractableSocialPost,
  InteractableQRCode,
  InteractableHandwriting,
} from './tambo/registry';
import { TamboRenderer } from './components/TamboRenderer';
import { EmptyState, KeyboardShortcuts } from './components/shared';
import { MapWindow } from './windows/MapWindow';
import { UIWindow } from './windows/UIWindow';
import { useSharedState } from './contexts/SharedStateContext';
import { useChatDrivenWindowResize } from './hooks/useChatDrivenWindowResize';
import {
  buildDefaultNextStepActionPayload,
  sanitizeNextStepPayload,
} from '../shared/nextStepPayload';
import {
  ArrowRight,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Sparkles,
  X,
} from 'lucide-react';

// Tambo API key from environment (injected via preload or vite env)
const TAMBO_API_KEY = (window as any).__TAMBO_API_KEY__ || import.meta.env.VITE_TAMBO_API_KEY || '';

// Check if Tambo is configured
const TAMBO_ENABLED = Boolean(TAMBO_API_KEY);
if (import.meta.env.DEV) {
  console.log('Tambo enabled:', TAMBO_ENABLED);
}

const EMPTY_CONTEXT_HELPERS: ContextHelpers = {};

const ANALYSIS_STATUS_MESSAGES = [
  'Analyzing screenshot…',
  'Detecting content type…',
  'Extracting details…',
  'Almost done…',
];

/**
 * Minimized chat input for refinements
 */
function RefinementChat({
  nextSteps,
  onNextStep,
}: {
  nextSteps?: NextStep[];
  onNextStep: (step: NextStep) => void;
}) {
  const { value, setValue, submit, isPending } = useTamboThreadInput();
  const { thread } = useTamboThread();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim() && !isPending) {
      submit();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  // Get conversation messages (skip any initial seeded messages)
  const conversationMessages = thread.messages || [];

  return (
    <div className="refinement-chat">
      {/* Chat header */}
      <div className="chat-header">
        <span>Chat to refine</span>
      </div>

      {Array.isArray(nextSteps) && nextSteps.length > 0 && (
        <div className="next-steps">
          <div className="next-steps-title">Next steps</div>
          <div className="next-steps-buttons">
            {nextSteps.slice(0, 3).map((step) => (
              <button
                key={step.id}
                type="button"
                className="next-step-btn"
                onClick={() => onNextStep(step)}
                disabled={isPending}
              >
                {step.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Conversation history - always present to push input to bottom */}
      <div className="chat-history">
        {conversationMessages.length === 0 ? (
          <div className="chat-empty">
            <p>Ask me to change any details</p>
          </div>
        ) : (
          conversationMessages.map((message) => (
            <div
              key={message.id}
              className={`chat-bubble ${message.role === 'user' ? 'user' : 'assistant'}`}
            >
              {Array.isArray(message.content) ? (
                message.content.map((part, i) =>
                  part.type === 'text' ? <span key={i}>{part.text}</span> : null
                )
              ) : (
                <span>{String(message.content)}</span>
              )}
            </div>
          ))
        )}
      </div>

      {/* Input area - at bottom */}
      <form className="refinement-input" onSubmit={handleSubmit}>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g., 'change the date to tomorrow'"
          disabled={isPending}
        />
        <button type="submit" disabled={!value.trim() || isPending}>
          {isPending ? '...' : <ArrowRight size={14} aria-hidden="true" />}
        </button>
      </form>
    </div>
  );
}

/**
 * Render the appropriate interactable component based on analysis type
 */
function InteractableContent({
  analysis,
  onAction,
}: {
  analysis: AnalysisResult;
  onAction: (actionId: string, payload?: unknown) => void;
}) {
  const classificationType = analysis.classification.type;
  const props = analysis.props;
  const interactableId = `auri-${classificationType}`;

  const asMemeCategory = (value: unknown) => {
    return value === 'reaction'
      || value === 'relatable'
      || value === 'wholesome'
      || value === 'cursed'
      ? value
      : 'other';
  };

  const asAvailability = (value: unknown) => {
    return value === 'in-stock' || value === 'out-of-stock' || value === 'limited'
      ? value
      : undefined;
  };

  const asSocialPlatform = (value: unknown) => {
    return value === 'twitter'
      || value === 'instagram'
      || value === 'linkedin'
      || value === 'reddit'
      || value === 'facebook'
      ? value
      : 'other';
  };

  const asQrType = (value: unknown) => {
    return value === 'url'
      || value === 'wifi'
      || value === 'contact'
      || value === 'text'
      ? value
      : 'other';
  };

  const asHandwritingType = (value: unknown) => {
    return value === 'meeting-notes'
      || value === 'ideas'
      || value === 'todo'
      || value === 'sketch'
      || value === 'reminder'
      ? value
      : undefined;
  };

  // Render the appropriate interactable component
  switch (classificationType) {
    case 'event':
      return (
        <InteractableEvent
          interactableId={interactableId}
          title={(props.title as string) || 'Untitled Event'}
          date={props.date as string}
          time={props.time as string}
          location={props.location as string}
          description={props.description as string}
          onAction={onAction}
        />
      );
    case 'checklist':
      return (
        <InteractableChecklist
          interactableId={interactableId}
          title={props.title as string}
          items={(props.items as Array<{ text: string; completed: boolean }>) || []}
          dueDate={props.dueDate as string}
          onAction={onAction}
        />
      );
    case 'receipt':
      return (
        <InteractableReceipt
          interactableId={interactableId}
          merchant={(props.merchant as string) || 'Unknown'}
          total={(props.total as number) || 0}
          currency={props.currency as string}
          date={props.date as string}
          items={props.items as Array<{ name: string; price: number; quantity?: number }>}
          category={props.category as 'food' | 'transport' | 'shopping' | 'entertainment' | 'utilities' | 'health' | 'other'}
          onAction={onAction}
        />
      );
    case 'note':
      return (
        <InteractableFlashcards
          interactableId={interactableId}
          topic={props.topic as string}
          cards={(props.cards as Array<{ front: string; back: string }>) || []}
          source={props.source as string}
          onAction={onAction}
        />
      );

    case 'meme':
      return (
        <InteractableMeme
          interactableId={interactableId}
          caption={props.caption as string}
          template={props.template as string}
          tags={(props.tags as string[]) || []}
          source={props.source as string}
          category={asMemeCategory(props.category)}
          onAction={onAction}
        />
      );

    case 'book':
      return (
        <InteractableBook
          interactableId={interactableId}
          title={(props.title as string) || 'Untitled book'}
          author={props.author as string}
          isbn={props.isbn as string}
          genre={(props.genre as string[]) || []}
          publicationYear={props.publicationYear as number}
          synopsis={props.synopsis as string}
          sourceLink={props.sourceLink as string}
          onAction={onAction}
        />
      );

    case 'math':
      return (
        <InteractableMath
          interactableId={interactableId}
          equations={(props.equations as any[]) || []}
          context={props.context as string}
          plainText={props.plainText as string}
          onAction={onAction}
        />
      );

    case 'recipe':
      return (
        <InteractableRecipe
          interactableId={interactableId}
          title={(props.title as string) || 'Untitled recipe'}
          servings={props.servings as number}
          prepTime={props.prepTime as string}
          cookTime={props.cookTime as string}
          ingredients={(props.ingredients as any[]) || []}
          instructions={(props.instructions as string[]) || []}
          tags={(props.tags as string[]) || []}
          sourceUrl={props.sourceUrl as string}
          calories={props.calories as number}
          onAction={onAction}
        />
      );

    case 'product': {
      const rawPrice = props.price as any;
      const safeAmount = typeof rawPrice?.amount === 'number' && Number.isFinite(rawPrice.amount)
        ? rawPrice.amount
        : 0;
      const safeCurrency = typeof rawPrice?.currency === 'string' && rawPrice.currency.trim()
        ? rawPrice.currency
        : 'USD';

      return (
        <InteractableProduct
          interactableId={interactableId}
          name={(props.name as string) || 'Untitled product'}
          brand={props.brand as string}
          price={{ amount: safeAmount, currency: safeCurrency, originalPrice: rawPrice?.originalPrice }}
          rating={props.rating as number}
          reviews={props.reviews as number}
          availability={asAvailability(props.availability)}
          merchant={props.merchant as string}
          productUrl={props.productUrl as string}
          features={(props.features as string[]) || []}
          onAction={onAction}
        />
      );
    }

    case 'social-post':
      return (
        <InteractableSocialPost
          interactableId={interactableId}
          platform={asSocialPlatform(props.platform)}
          author={props.author as string}
          username={props.username as string}
          content={(props.content as string) || ''}
          timestamp={props.timestamp as string}
          hashtags={(props.hashtags as string[]) || []}
          mentions={(props.mentions as string[]) || []}
          postUrl={props.postUrl as string}
          onAction={onAction}
        />
      );

    case 'qr-code':
      return (
        <InteractableQRCode
          interactableId={interactableId}
          type={asQrType(props.type)}
          content={(props.content as string) || ''}
          decodedUrl={props.decodedUrl as string}
          onAction={onAction}
        />
      );

    case 'handwriting':
      return (
        <InteractableHandwriting
          interactableId={interactableId}
          transcription={(props.transcription as string) || ''}
          confidence={(props.confidence as number) || 0}
          language={props.language as string}
          containsDiagrams={props.containsDiagrams as boolean}
          containsLists={props.containsLists as boolean}
          suggestedType={asHandwritingType(props.suggestedType)}
          corrections={props.corrections as any}
          onAction={onAction}
        />
      );
    default:
      return (
        <InteractableGeneric
          interactableId={interactableId}
          extractedText={props.extractedText as string}
          summary={props.summary as string}
          onAction={onAction}
        />
      );
  }
}

function OverlayApp() {
  const [screenshot, setScreenshot] = useState<ScreenshotData | null>(null);
  const [status, setStatus] = useState<OverlayStatus>('loading');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const { state: sharedState, windowContext } = useSharedState();

  const windowId = windowContext.windowInfo?.id;
  const activeWindowId = sharedState.activeWindowId;
  const isFocused = typeof document !== 'undefined' && document.hasFocus();
  const isActive = isFocused || !activeWindowId || !windowId || activeWindowId === windowId;
  const canShowChat = TAMBO_ENABLED && status === 'ready';
  const isChatVisible = canShowChat && Boolean(analysis) && isActive;

  useChatDrivenWindowResize({
    enabled: canShowChat,
    isChatVisible,
  });

  useEffect(() => {
    console.log('App mounted, checking for auriAPI...');

    // Check if we have the Auri API (running in Electron)
    if (typeof window.auriAPI !== 'undefined') {
      console.log('Auri overlay ready, waiting for screenshot data...');

      const unsubscribe = window.auriAPI.onScreenshot(async (data) => {
        console.log('Screenshot received:', data);
        setScreenshot(data);
        setStatus('analyzing');
        setError(null);
        setAnalysis(null);
        setActionMessage(null);
        setExecutingActionId(null);
        setAnnouncement('Analyzing screenshot');

        try {
          // Call the AI model for initial analysis
          const result = await window.auriAPI.analyzeScreenshot(data.path);

          if (result.success && result.data) {
            console.log('Analysis result:', result.data);
            setAnalysis(result.data);
            setStatus('ready');
          } else {
            console.error('Analysis failed:', result.error);
            setError(result.error || 'Analysis failed');
            setStatus('error');
          }
        } catch (err) {
          console.error('Analysis error:', err);
          setError(err instanceof Error ? err.message : 'Unknown error');
          setStatus('error');
        }
      });

      const readyTimeoutId = window.setTimeout(() => {
        const rendererReady = window.auriAPI?.window?.rendererReady;
        if (!rendererReady) {
          console.warn('rendererReady API not available; overlay init may be delayed');
          return;
        }
        rendererReady();
      }, 0);

      return () => {
        window.clearTimeout(readyTimeoutId);
        unsubscribe();
      };
    } else {
      console.log('Auri API not available (running in browser)');
      setStatus('ready');
    }
  }, []);

  const handleClose = () => {
    if (typeof window.auriAPI !== 'undefined') {
      window.auriAPI.closeOverlay();
    }
  };

  const handleAction = async (actionId: string, payload?: unknown) => {
    if (!window.auriAPI) return;

    if (actionId === 'journey:plan') {
      const data = payload as { destination?: string; eventTitle?: string; eventDate?: string; eventTime?: string } | undefined;
      let destination = data?.destination;
      const analysisLocation = (analysis?.props as { location?: unknown } | undefined)?.location;
      if (!destination && typeof analysisLocation === 'string') {
        destination = analysisLocation;
      }

      destination = destination || '';
      if (!destination.trim()) {
        setError('Missing destination');
        setStatus('error');
        return;
      }

      await window.auriAPI.window.spawn('map', {
        destination,
        eventTitle: data?.eventTitle,
        eventDate: data?.eventDate,
        eventTime: data?.eventTime,
      });
      return;
    }

    if (actionId === 'dismiss') {
      handleClose();
      return;
    }

    setStatus('executing');
    setActionMessage(null);
    setExecutingActionId(actionId);

    try {
      const screenshotPath = screenshot?.path;
      const basePayload = payload ?? analysis?.props;
      const actionPayload = screenshotPath
        && basePayload
        && typeof basePayload === 'object'
        && !Array.isArray(basePayload)
        ? { ...(basePayload as Record<string, unknown>), screenshotPath }
        : basePayload;
      const result = await window.auriAPI.executeAction(actionId, actionPayload);

      if (result.success) {
        setStatus('success');
        setExecutingActionId(null);
        const message = result.message || (result.data as { message?: string })?.message || 'Action completed!';
        setActionMessage(message);

        // Auto-close after success
        setTimeout(() => {
          handleClose();
        }, 1500);
      } else {
        setError(result.error || 'Action failed');
        setStatus('error');
        setExecutingActionId(null);
      }
    } catch (err) {
      console.error('Action error:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setStatus('error');
      setExecutingActionId(null);
    }
  };

  const handleNextStep = async (step: NextStep) => {
    if (!window.auriAPI) return;

    if (step.kind === 'action') {
      const getStringProp = (key: string): string | undefined => {
        const value = (analysis?.props as Record<string, unknown> | undefined)?.[key];
        return typeof value === 'string' && value.trim() ? value.trim() : undefined;
      };

      const title = getStringProp('title');
      const merchant = getStringProp('merchant');
      const topic = getStringProp('topic');
      const location = getStringProp('location');
      const fallbackText = title || merchant || topic || analysis?.message;

      const defaultPayloadForAction = () => {
        switch (step.actionId) {
          case 'search':
            return { text: fallbackText || '' };
          case 'copy':
            return {
              text: JSON.stringify(
                {
                  title,
                  location,
                  merchant,
                  topic,
                  date: getStringProp('date'),
                  time: getStringProp('time'),
                },
                null,
                2,
              ).slice(0, 2000),
            };
          case 'maps:open':
            return { destination: location || '' };
          case 'calendar:create':
          case 'tasks:create':
          case 'expense:log':
          case 'flashcards:export':
            return (
              buildDefaultNextStepActionPayload(step.actionId, analysis) ??
              analysis?.props
            );
          default:
            return undefined;
        }
      };

      const rawActionPayload = step.payload ?? defaultPayloadForAction();
      const actionPayload = sanitizeNextStepPayload(rawActionPayload);

      // Next-step payloads can come from the LLM or local defaults; either way we sanitize and then
      // normalize into a minimal per-action payload before calling into the main process.

      if (rawActionPayload !== undefined && actionPayload === undefined) {
        console.warn('Next step payload discarded after sanitization', {
          actionId: step.actionId,
          stepId: step.id,
          rawPayloadType: typeof rawActionPayload,
        });
        setActionMessage('The details for that action were invalid and had to be discarded.');
        return;
      }

      if (actionPayload === undefined || actionPayload === null) {
        console.warn('Next step missing action payload', {
          actionId: step.actionId,
          stepId: step.id,
        });
        setActionMessage('Missing details for that action.');
        return;
      }

      const normalizeAndValidateActionPayload = ():
        | { payload: unknown }
        | { error: string } => {
        const asObject = (value: unknown): Record<string, unknown> | null => {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
          return value as Record<string, unknown>;
        };

        const getNonEmptyString = (obj: Record<string, unknown>, key: string): string | undefined => {
          const value = obj[key];
          if (typeof value !== 'string') return undefined;
          const trimmed = value.trim();
          return trimmed ? trimmed.slice(0, 512) : undefined;
        };

        const getOptionalNumber = (obj: Record<string, unknown>, key: string): number | undefined => {
          const value = obj[key];
          if (typeof value === 'number' && Number.isFinite(value)) return value;
          if (typeof value === 'string') {
            const n = Number(value);
            if (Number.isFinite(n)) return n;
          }
          return undefined;
        };

        switch (step.actionId) {
          case 'search': {
            const text = typeof actionPayload === 'string'
              ? actionPayload
              : asObject(actionPayload)?.text;
            if (typeof text !== 'string' || !text.trim()) {
              return { error: 'Nothing to search.' };
            }
            return { payload: { text: text.trim() } };
          }

          case 'maps:open': {
            const destination = typeof actionPayload === 'string'
              ? actionPayload
              : asObject(actionPayload)?.destination;
            if (typeof destination !== 'string' || !destination.trim()) {
              return { error: 'No destination found for maps.' };
            }
            return { payload: { destination: destination.trim() } };
          }

          case 'calendar:create': {
            const obj = asObject(actionPayload);
            const title = typeof actionPayload === 'string'
              ? actionPayload
              : obj?.title;
            if (typeof title !== 'string' || !title.trim()) {
              return { error: 'No event title found.' };
            }

            const payload: Record<string, unknown> = {
              title: title.trim(),
            };

            if (obj) {
              const date = getNonEmptyString(obj, 'date');
              const time = getNonEmptyString(obj, 'time');
              const location = getNonEmptyString(obj, 'location');
              const description = getNonEmptyString(obj, 'description');
              const organizer = getNonEmptyString(obj, 'organizer');
              const url = getNonEmptyString(obj, 'url');

              if (date) payload.date = date;
              if (time) payload.time = time;
              if (location) payload.location = location;
              if (description) payload.description = description;
              if (organizer) payload.organizer = organizer;
              if (url) payload.url = url;
            }

            return { payload };
          }

          case 'tasks:create': {
            const obj = asObject(actionPayload);
            if (!obj) return { error: 'No tasks found to create.' };
            const rawItems = obj?.items;
            if (!Array.isArray(rawItems) || rawItems.length === 0) {
              return { error: 'No tasks found to create.' };
            }

            const normalizePriority = (
              value: unknown,
            ): 'low' | 'medium' | 'high' | undefined => {
              if (typeof value !== 'string') return undefined;
              const trimmed = value.trim().toLowerCase();
              return trimmed === 'low' || trimmed === 'medium' || trimmed === 'high'
                ? trimmed
                : undefined;
            };

            const normalizedItems = rawItems
              .slice(0, 20)
              .map((item) => {
                if (typeof item === 'string') {
                  const text = item.trim();
                  return text ? { text, completed: false } : null;
                }
                if (!item || typeof item !== 'object') return null;
                const entry = item as { text?: unknown; completed?: unknown; priority?: unknown };
                const text = typeof entry.text === 'string' ? entry.text.trim() : '';
                if (!text) return null;
                const priority = normalizePriority(entry.priority);
                return {
                  text,
                  completed: typeof entry.completed === 'boolean' ? entry.completed : false,
                  ...(priority ? { priority } : {}),
                };
              })
              .filter((item): item is NonNullable<typeof item> => item !== null);

            if (normalizedItems.length === 0) {
              return { error: 'No tasks found to create.' };
            }

            const title = getNonEmptyString(obj, 'title');
            const dueDate = getNonEmptyString(obj, 'dueDate');
            const payload: Record<string, unknown> = {
              items: normalizedItems,
            };
            if (title) payload.title = title;
            if (dueDate) payload.dueDate = dueDate;

            return { payload };
          }

          case 'expense:log': {
            const obj = asObject(actionPayload);
            if (!obj) return { error: 'Missing expense details.' };

            const merchant = getNonEmptyString(obj, 'merchant');
            const total = getOptionalNumber(obj, 'total');
            if (!merchant || total == null || total < 0) {
              return { error: 'Missing expense details.' };
            }

            const rawItems = Array.isArray(obj.items) ? obj.items : [];
            const items = rawItems
              .slice(0, 20)
              .map((item) => {
                if (!item || typeof item !== 'object') return null;
                const entry = item as Record<string, unknown>;
                const name = getNonEmptyString(entry, 'name');
                const price = getOptionalNumber(entry, 'price');
                if (!name || price == null || price < 0) return null;

                const quantity = getOptionalNumber(entry, 'quantity');
                return {
                  name,
                  price,
                  ...(quantity !== undefined && Number.isInteger(quantity) && quantity >= 1
                    ? { quantity }
                    : {}),
                };
              })
              .filter((item): item is NonNullable<typeof item> => item !== null);

            const payload: Record<string, unknown> = {
              merchant,
              total,
            };

            const currency = getNonEmptyString(obj, 'currency');
            const date = getNonEmptyString(obj, 'date');
            const category = getNonEmptyString(obj, 'category');
            const paymentMethod = getNonEmptyString(obj, 'paymentMethod');

            if (currency) payload.currency = currency;
            if (date) payload.date = date;
            if (items.length > 0) payload.items = items;
            if (category) payload.category = category;
            if (paymentMethod) payload.paymentMethod = paymentMethod;

            return { payload };
          }

          case 'flashcards:export': {
            const obj = asObject(actionPayload);
            if (!obj) return { error: 'No flashcards found to export.' };
            const rawCards = obj.cards;
            if (!Array.isArray(rawCards) || rawCards.length === 0) {
              return { error: 'No flashcards found to export.' };
            }

            const cards = rawCards
              .slice(0, 20)
              .map((card) => {
                if (!card || typeof card !== 'object') return null;
                const entry = card as Record<string, unknown>;
                const front = getNonEmptyString(entry, 'front');
                const back = getNonEmptyString(entry, 'back');
                if (!front || !back) return null;

                const rawTags = Array.isArray(entry.tags) ? entry.tags : [];
                const tags = rawTags
                  .slice(0, 20)
                  .map((tag) => (typeof tag === 'string' ? tag.trim().slice(0, 128) : ''))
                  .filter(Boolean);

                return {
                  front,
                  back,
                  ...(tags.length > 0 ? { tags } : {}),
                };
              })
              .filter((card): card is NonNullable<typeof card> => card !== null);

            if (cards.length === 0) {
              return { error: 'No flashcards found to export.' };
            }

            const topic = getNonEmptyString(obj, 'topic');
            const source = getNonEmptyString(obj, 'source');

            const payload: Record<string, unknown> = { cards };
            if (topic) payload.topic = topic;
            if (source) payload.source = source;

            return { payload };
          }

          default:
            return { payload: actionPayload };
        }
      };

      const validated = normalizeAndValidateActionPayload();
      if ('error' in validated) {
        setActionMessage(validated.error);
        return;
      }

      await handleAction(step.actionId, validated.payload);
      return;
    }

    if (step.uiType === 'map') {
      const result = await window.auriAPI.window.spawn('map', step.data);
      if (!result.success) {
        setError(result.error || 'Failed to open journey planner');
        setStatus('error');
      }
      return;
    }

    const result = await window.auriAPI.window.spawn('ui', {
      title: step.title ?? step.label,
      instruction: step.instruction,
      seedAnalysis: analysis ?? undefined,
      screenshotPath: screenshot?.path,
    } satisfies UIWindowData);

    if (!result.success) {
      setError(result.error || 'Failed to open task window');
      setStatus('error');
    }
  };

  // Create context helpers to pass analysis to Tambo
  const contextHelpers = useMemo<ContextHelpers>(() => {
    if (!analysis) return EMPTY_CONTEXT_HELPERS;

    const history = Array.isArray(sharedState.analysisHistory)
      ? sharedState.analysisHistory
      : [];

    const analysisContextValue = JSON.stringify({
      type: analysis.classification.type,
      confidence: analysis.classification.confidence,
      component: analysis.component,
      extractedData: analysis.props,
      message: analysis.message,
    });

    return {
      analysis: () => ({
        key: 'analysis',
        value: analysisContextValue,
      }),
      geminiAnalysis: () => ({
        key: 'geminiAnalysis',
        value: analysisContextValue,
      }),
      analysisHistory: () => ({
        key: 'analysisHistory',
        value: JSON.stringify(history),
      }),
      currentComponent: () => ({
        key: 'currentComponent',
        value: `The user is viewing a ${analysis.classification.type} component with the following data: ${JSON.stringify(analysis.props)}. Recent screenshot history: ${JSON.stringify(history.slice(-5))}. Help them refine or modify this data through conversation. When they ask to change something, update the corresponding field in the interactable component.`,
      }),
    };
  }, [analysis, sharedState.analysisHistory]);

  const [analysisMessageIndex, setAnalysisMessageIndex] = useState(0);
  const [executingActionId, setExecutingActionId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    if (status !== 'analyzing') return;
    setAnalysisMessageIndex(0);

    const timeouts = [
      window.setTimeout(() => setAnalysisMessageIndex(1), 1500),
      window.setTimeout(() => setAnalysisMessageIndex(2), 3000),
      window.setTimeout(() => setAnalysisMessageIndex(3), 4500),
    ];

    return () => {
      timeouts.forEach((timeoutId) => window.clearTimeout(timeoutId));
    };
  }, [status]);

  useEffect(() => {
    if (status === 'loading') setAnnouncement('Waiting for screenshot');
    if (status === 'analyzing') setAnnouncement('Analyzing screenshot');
    if (status === 'executing') setAnnouncement('Performing action');
    if (status === 'success') setAnnouncement('Action completed');
    if (status === 'error') setAnnouncement('An error occurred');
    if (status === 'ready') setAnnouncement('Analysis ready');
  }, [status]);

  const formatCaptureTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  };

  const getExecutingMessage = (actionId: string | null) => {
    switch (actionId) {
      case 'calendar:create':
        return 'Creating calendar event…';
      case 'tasks:create':
        return 'Creating tasks…';
      case 'expense:log':
        return 'Logging expense…';
      case 'flashcards:export':
        return 'Exporting flashcards…';
      case 'reading-list:add':
        return 'Adding to reading list…';
      case 'recipe-book:add':
        return 'Saving recipe…';
      case 'wishlist:add':
        return 'Adding to wishlist…';
      case 'bookmark:save':
        return 'Saving bookmark…';
      case 'url:open':
      case 'url:expand':
        return 'Opening link…';
      case 'maps:open':
        return 'Opening Maps…';
      case 'scan:verify':
        return 'Verifying link…';
      case 'file:save':
        return 'Saving file…';
      case 'copy':
        return 'Copying…';
      case 'search':
        return 'Searching…';
      default:
        return 'Working…';
    }
  };

  const getFriendlyError = (raw: string | null) => {
    const errorText = (raw || '').trim();

    if (!errorText) {
      return {
        title: 'Unable to process screenshot',
        description: 'Please try again with a clearer screenshot.',
      };
    }

    if (/GEMINI_API_KEY|not configured|api key/i.test(errorText)) {
      return {
        title: 'AI service unavailable',
        description: 'Please check your settings and try again.',
      };
    }

    if (/rate|quota|too many/i.test(errorText)) {
      return {
        title: 'Too many requests',
        description: 'Please wait a moment and try again.',
      };
    }

    if (/network|fetch|connect|timeout/i.test(errorText)) {
      return {
        title: 'Connection issue',
        description: 'Check your internet connection and try again.',
      };
    }

    return {
      title: 'Unable to analyze screenshot',
      description: 'Please try again with a different screenshot.',
    };
  };

  // Common header component
  const Header = () => (
    <header className="overlay-header">
      <div className="header-title">
        <Sparkles className="logo" aria-hidden="true" />
        <span className="title">Auri</span>
      </div>
      <button className="close-button" onClick={handleClose} aria-label="Close" title="Close (Esc)">
        <X aria-hidden="true" />
      </button>
    </header>
  );

  // Render loading/error states
  if (status !== 'ready' || !analysis) {
    const friendlyError = getFriendlyError(error);

    return (
      <div className="overlay-container">
        <div className="sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
        <Header />
        <main className="overlay-body">
          {status === 'loading' && (
            <div className="status-message">
              <div className="spinner" />
              <p>Waiting for screenshot...</p>
              <span className="caption">Take a screenshot to get started</span>
            </div>
          )}

          {status === 'analyzing' && screenshot && (
            <div className="status-message">
              <div className="spinner" />
              <p>{ANALYSIS_STATUS_MESSAGES[analysisMessageIndex] || 'Analyzing screenshot…'}</p>
              <span className="caption">Captured at {formatCaptureTime(screenshot.timestamp)}</span>
            </div>
          )}

          {status === 'executing' && (
            <div className="status-message">
              <div className="spinner" />
              <p>{getExecutingMessage(executingActionId)}</p>
            </div>
          )}

          {status === 'success' && (
            <div className="status-message success">
              <CheckCircle2 className="icon" aria-hidden="true" />
              <p>{actionMessage || 'Success!'}</p>
            </div>
          )}

          {status === 'ready' && !analysis && screenshot && (
            <EmptyState
              icon={Camera}
              title="No results"
              description="We couldn't extract anything from this screenshot. Try capturing a clearer image."
              action={{ label: 'Close', onClick: handleClose, variant: 'secondary' }}
            />
          )}

          {status === 'error' && (
            <EmptyState
              icon={AlertTriangle}
              title={friendlyError.title}
              description={friendlyError.description}
              action={{ label: 'Close', onClick: handleClose, variant: 'secondary' }}
            />
          )}
        </main>
        <footer className="overlay-footer">
          <KeyboardShortcuts shortcuts={[{ keys: 'Esc', description: 'Close' }]} />
        </footer>
      </div>
    );
  }

  // Render with Tambo when API key is available
  // Layout: Horizontal - component on left, chat on right
  if (TAMBO_ENABLED) {
    return (
      <TamboProvider
        apiKey={TAMBO_API_KEY}
        components={tamboComponents}
        contextHelpers={contextHelpers}
      >
        <div className="overlay-container horizontal-layout">
          <Header />

          {/* Horizontal split: component left, chat right */}
          <div className="horizontal-content">
            {/* Left side - the interactable component */}
            <main className="component-panel">
              <InteractableContent analysis={analysis} onAction={handleAction} />
            </main>

            {/* Right side - chat panel */}
            {isActive && (
              <aside className="chat-panel">
                <RefinementChat nextSteps={analysis.nextSteps} onNextStep={handleNextStep} />
              </aside>
            )}
          </div>

          <footer className="overlay-footer">
            <KeyboardShortcuts
              shortcuts={[
                { keys: 'Enter', description: 'Send' },
                { keys: 'Esc', description: 'Close' },
              ]}
            />
          </footer>
        </div>
      </TamboProvider>
    );
  }

  // Fallback: render without Tambo chat (just component display)
  return (
    <div className="overlay-container">
      <Header />
      <main className="overlay-body">
        {/* Render the component */}
        <TamboRenderer
          analysis={analysis}
          onAction={handleAction}
        />
      </main>
      <footer className="overlay-footer">
        <KeyboardShortcuts shortcuts={[{ keys: 'Esc', description: 'Close' }]} />
      </footer>
    </div>
  );
}

function useHash() {
  const getHash = () => (typeof window !== 'undefined' ? window.location.hash : '');
  const [hash, setHash] = useState(getHash);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return hash;
}

export function App() {
  const hash = useHash();

  if (hash.startsWith('#/map')) {
    return <MapWindow />;
  }

  if (hash.startsWith('#/ui')) {
    return <UIWindow />;
  }

  return <OverlayApp />;
}
