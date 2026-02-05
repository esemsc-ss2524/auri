import type { AnalysisResult, NextStep } from './types';

export type NextStepActionId = Extract<NextStep, { kind: 'action' }>['actionId'];

export const NEXT_STEP_PAYLOAD_LIMITS = {
  maxDepth: 4,
  maxObjectKeys: 30,
  maxArrayItems: 20,
  maxStringLength: 512,
} as const;

export const NEXT_STEP_PAYLOAD_SAFE_KEY_RE = /^[a-zA-Z0-9_.-]{1,64}$/;

/**
* Sanitizes a payload so it is safe to send across IPC and into action handlers.
*
* This helper is used in both the renderer and the main process, so changes here
* should be treated as part of the LLM trust boundary.
*
* Limits are defined by `NEXT_STEP_PAYLOAD_LIMITS` and `NEXT_STEP_PAYLOAD_SAFE_KEY_RE`.
*/
export function sanitizeNextStepPayload(value: unknown, depth = 0): unknown {
  if (depth > NEXT_STEP_PAYLOAD_LIMITS.maxDepth) return undefined;
  if (value === null) return null;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    return value.slice(0, NEXT_STEP_PAYLOAD_LIMITS.maxStringLength);
  }

  const isSafeKey = (key: string) => NEXT_STEP_PAYLOAD_SAFE_KEY_RE.test(key);

  if (Array.isArray(value)) {
    const out = value
      .slice(0, NEXT_STEP_PAYLOAD_LIMITS.maxArrayItems)
      .map((item) => sanitizeNextStepPayload(item, depth + 1))
      .filter((item) => item !== undefined);
    return out.length > 0 ? out : undefined;
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};

    for (const [k, v] of Object.entries(obj)) {
      if (!isSafeKey(k)) continue;
      const sanitized = sanitizeNextStepPayload(v, depth + 1);
      if (sanitized !== undefined) {
        out[k] = sanitized;
      }

      if (Object.keys(out).length >= NEXT_STEP_PAYLOAD_LIMITS.maxObjectKeys) break;
    }

    return Object.keys(out).length > 0 ? out : undefined;
  }

  return undefined;
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

export function buildDefaultNextStepActionPayload(
  actionId: NextStepActionId,
  analysis: AnalysisResult | null | undefined,
): unknown | undefined {
  const props = analysis?.props;
  if (!props) return undefined;

  switch (actionId) {
    case 'calendar:create': {
      const title = asNonEmptyString(props.title);
      if (!title) return undefined;

      return sanitizeNextStepPayload({
        title,
        date: asNonEmptyString(props.date),
        time: asNonEmptyString(props.time),
        location: asNonEmptyString(props.location),
        description: asNonEmptyString(props.description),
        organizer: asNonEmptyString(props.organizer),
        url: asNonEmptyString(props.url),
      });
    }

    case 'tasks:create': {
      const rawItems = Array.isArray(props.items) ? props.items : [];
      const items = rawItems
        .slice(0, 20)
        .map((item) => {
          if (typeof item === 'string') {
            const text = item.trim();
            return text ? { text, completed: false as const } : null;
          }

          if (!item || typeof item !== 'object') return null;
          const obj = item as Record<string, unknown>;
          const text = asNonEmptyString(obj.text);
          if (!text) return null;

          const completed = typeof obj.completed === 'boolean' ? obj.completed : false;
          const priority = obj.priority === 'low' || obj.priority === 'medium' || obj.priority === 'high'
            ? obj.priority
            : undefined;

          return {
            text,
            completed,
            ...(priority ? { priority } : {}),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      if (items.length === 0) return undefined;

      return sanitizeNextStepPayload({
        title: asNonEmptyString(props.title),
        items,
        dueDate: asNonEmptyString(props.dueDate),
      });
    }

    case 'expense:log': {
      const merchant = asNonEmptyString(props.merchant);
      const total = asOptionalNumber(props.total);
      if (!merchant || total == null) return undefined;

      const rawItems = Array.isArray(props.items) ? props.items : [];
      const items = rawItems
        .slice(0, 20)
        .map((item) => {
          if (!item || typeof item !== 'object') return null;
          const obj = item as Record<string, unknown>;
          const name = asNonEmptyString(obj.name);
          const price = asOptionalNumber(obj.price);
          if (!name || price == null) return null;

          const quantity = asOptionalNumber(obj.quantity);
          return {
            name,
            price,
            ...(quantity !== undefined && quantity > 0 ? { quantity } : {}),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      return sanitizeNextStepPayload({
        merchant,
        total,
        currency: asNonEmptyString(props.currency),
        date: asNonEmptyString(props.date),
        items: items.length > 0 ? items : undefined,
        category: asNonEmptyString(props.category),
        paymentMethod: asNonEmptyString(props.paymentMethod),
      });
    }

    case 'flashcards:export': {
      const rawCards = Array.isArray(props.cards) ? props.cards : [];
      const cards = rawCards
        .slice(0, 20)
        .map((card) => {
          if (!card || typeof card !== 'object') return null;
          const obj = card as Record<string, unknown>;
          const front = asNonEmptyString(obj.front);
          const back = asNonEmptyString(obj.back);
          if (!front || !back) return null;

          const rawTags = Array.isArray(obj.tags) ? obj.tags : [];
          const tags = rawTags
            .slice(0, 20)
            .map(asNonEmptyString)
            .filter((t): t is string => Boolean(t));

          return {
            front,
            back,
            ...(tags.length > 0 ? { tags } : {}),
          };
        })
        .filter((card): card is NonNullable<typeof card> => card !== null);

      if (cards.length === 0) return undefined;

      return sanitizeNextStepPayload({
        topic: asNonEmptyString(props.topic),
        cards,
        source: asNonEmptyString(props.source),
      });
    }

    default:
      return undefined;
  }
}
