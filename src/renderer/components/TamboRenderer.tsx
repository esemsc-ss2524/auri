import { tamboComponents, getComponentForType } from '../tambo/registry';
import type { AnalysisResult } from '../../shared/types';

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
  if (schema && typeof (schema as { safeParse?: unknown }).safeParse === 'function') {
    const validation = (schema as { safeParse: (value: unknown) => { success: boolean; data?: unknown; error?: unknown } }).safeParse(analysis.props);
    if (!validation.success) {
      console.warn(`Props validation failed for ${componentName}`);
    } else {
      props = (validation.data ?? analysis.props) as Record<string, unknown>;
    }
  }

  return (
    <Component
      {...(props as Record<string, unknown>)}
      onAction={onAction}
    />
  );
}
