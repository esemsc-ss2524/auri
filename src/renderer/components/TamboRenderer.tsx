import type { StandardSchemaV1 } from '@standard-schema/spec';
import { tamboComponents, getComponentForType } from '../tambo/registry';
import type { AnalysisResult } from '../../shared/types';

function isStandardSchema(schema: unknown): schema is StandardSchemaV1<unknown, unknown> {
  if (!schema || typeof schema !== 'object') return false;
  const standard = (schema as { ['~standard']?: unknown })['~standard'];
  return Boolean(standard) && typeof (standard as { validate?: unknown }).validate === 'function';
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return typeof value === 'object' && value !== null && typeof (value as PromiseLike<unknown>).then === 'function';
}

interface TamboRendererProps {
  analysis: AnalysisResult;
  onAction: (actionId: string, payload?: unknown) => void;
}

/**
 * Dynamic component renderer using Tambo registry
 * Renders the appropriate component based on LLM classification
 */
export function TamboRenderer({ analysis, onAction }: TamboRendererProps) {
  // Get component name from analysis or map from classification type
  const componentName = analysis.component || getComponentForType(analysis.classification.type);

  // Look up component in registry
  const registration = tamboComponents.find(c => c.name === componentName);

  if (!registration) {
    console.error(`Component ${componentName} not found in registry`);
    // Fallback to GenericContent
    const fallback = tamboComponents.find(c => c.name === 'GenericContent');
    if (fallback) {
      const Component = fallback.component;
      return (
        <Component
          extractedText={JSON.stringify(analysis.props)}
          summary={`Unknown component: ${componentName}`}
          onAction={onAction}
        />
      );
    }
    return <div className="error">Component not found: {componentName}</div>;
  }

  const Component = registration.component;
  let props: Record<string, unknown> = analysis.props;

  const schema = registration.propsSchema;
  if (schema && isStandardSchema(schema)) {
    const standard = schema['~standard'];
    try {
      const result = standard.validate(analysis.props);

      if (isPromiseLike(result)) {
        console.warn(`Props validation skipped for ${componentName}: async schemas are not supported here.`);
      } else if ('value' in result) {
        props = result.value as Record<string, unknown>;
      } else {
        console.warn(`Props validation failed for ${componentName}:`, result.issues);
      }
    } catch (error) {
      console.warn(`Props validation failed for ${componentName}:`, error);
    }
  }

  return (
    <Component
      {...(props as Record<string, unknown>)}
      onAction={onAction}
    />
  );
}
