import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar, EditableField } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

interface Ingredient {
  item: string;
  quantity?: string;
  unit?: string;
}

export interface RecipeToShoppingListProps {
  title: string;
  servings?: number;
  prepTime?: string;
  cookTime?: string;
  ingredients: Ingredient[];
  instructions: string[];
  tags?: string[];
  sourceUrl?: string;
  calories?: number;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function RecipeToShoppingList({
  title: initialTitle,
  ingredients: initialIngredients,
  instructions: initialInstructions,
  servings: initialServings,
  prepTime: initialPrepTime,
  cookTime: initialCookTime,
  sourceUrl: initialSourceUrl,
  tags: initialTags,
  onAction,
}: RecipeToShoppingListProps) {
  const [title = initialTitle, setTitle] = useTamboComponentState<string>('title', initialTitle, initialTitle);
  const [ingredients = initialIngredients] = useTamboComponentState<Ingredient[]>(
    'ingredients',
    initialIngredients,
    initialIngredients,
  );
  const [instructions = initialInstructions] = useTamboComponentState<string[]>(
    'instructions',
    initialInstructions,
    initialInstructions,
  );
  const [servings = initialServings] = useTamboComponentState<number | undefined>(
    'servings',
    initialServings,
    initialServings,
  );
  const [prepTime = initialPrepTime || '', setPrepTime] = useTamboComponentState<string>(
    'prepTime',
    initialPrepTime || '',
    initialPrepTime || '',
  );
  const [cookTime = initialCookTime || '', setCookTime] = useTamboComponentState<string>(
    'cookTime',
    initialCookTime || '',
    initialCookTime || '',
  );
  const [sourceUrl = initialSourceUrl || '', setSourceUrl] = useTamboComponentState<string>(
    'sourceUrl',
    initialSourceUrl || '',
    initialSourceUrl || '',
  );
  const [tags = initialTags || []] = useTamboComponentState<string[]>(
    'tags',
    initialTags || [],
    initialTags || [],
  );

  const actions: Action[] = [
    { id: 'tasks:create', label: 'Create Shopping List', type: 'primary' },
    { id: 'recipe-book:add', label: 'Save Recipe', type: 'secondary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const payloads = useMemo(() => {
    const normalizeIngredient = (ing: Ingredient): string => {
      const qty = typeof ing.quantity === 'string' && ing.quantity.trim() ? ing.quantity.trim() : '';
      const unit = typeof ing.unit === 'string' && ing.unit.trim() ? ing.unit.trim() : '';
      const item = ing.item.trim();
      return [qty, unit, item].filter(Boolean).join(' ');
    };

    const items = ingredients
      .filter((ing) => typeof ing.item === 'string' && ing.item.trim())
      .slice(0, 50)
      .map((ing) => ({ text: normalizeIngredient(ing), completed: false }));

    return {
      tasks: {
        title: `Shopping list: ${title.trim()}`,
        items,
      },
      recipe: {
        title: title.trim(),
        servings,
        prepTime: prepTime.trim() || undefined,
        cookTime: cookTime.trim() || undefined,
        ingredients,
        instructions,
        tags,
        sourceUrl: sourceUrl.trim() || undefined,
      },
    };
  }, [cookTime, ingredients, instructions, prepTime, servings, sourceUrl, tags, title]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'tasks:create'
      ? payloads.tasks
      : actionId === 'recipe-book:add'
        ? payloads.recipe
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
    <div className="domain-component recipe-to-shopping-list">
      <header className="component-header">
        <span className="type-icon">R</span>
        <div className="type-info">
          <h2>Recipe</h2>
          <span className="hint">Create a shopping list or save it for later</span>
        </div>
      </header>

      <div className="component-body">
        <EditableField
          value={title}
          onChange={setTitle}
          placeholder="Recipe title"
          className="field-title"
        />

        <div className="field-grid">
          <EditableField
            value={prepTime}
            onChange={setPrepTime}
            label="Prep"
            placeholder=""
          />
          <EditableField
            value={cookTime}
            onChange={setCookTime}
            label="Cook"
            placeholder=""
          />
        </div>

        <EditableField
          value={sourceUrl}
          onChange={setSourceUrl}
          label="Source"
          placeholder="Add source URL"
        />

        {ingredients.length > 0 && (
          <div className="recipe-section">
            <h4>Ingredients ({ingredients.length})</h4>
            <ul className="recipe-list">
              {ingredients.slice(0, 8).map((ing, idx) => (
                <li key={idx}>
                  {[ing.quantity, ing.unit, ing.item].filter(Boolean).join(' ')}
                </li>
              ))}
              {ingredients.length > 8 && (
                <li className="more-items">+{ingredients.length - 8} more</li>
              )}
            </ul>
          </div>
        )}

        {instructions.length > 0 && (
          <div className="recipe-section">
            <h4>Instructions ({instructions.length})</h4>
            <ol className="recipe-list">
              {instructions.slice(0, 4).map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
              {instructions.length > 4 && (
                <li className="more-items">+{instructions.length - 4} more</li>
              )}
            </ol>
          </div>
        )}

        {tags.length > 0 && (
          <div className="tag-list">
            <h4>Tags</h4>
            <div className="tag-pills">
              {tags.slice(0, 10).map((tag) => (
                <span key={tag} className="tag-pill">{tag}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}
