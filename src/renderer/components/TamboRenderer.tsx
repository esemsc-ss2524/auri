import { registry, getComponentForType } from '../tambo/registry';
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
  const registration = registry.get(componentName);

  if (!registration) {
    console.error(`Component ${componentName} not found in registry`);
    // Fallback to GenericContent
    const fallback = registry.get('GenericContent');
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

  // Validate props against schema
  const validation = registry.validateProps(componentName, analysis.props);

  if (!validation.success) {
    console.warn(`Props validation failed for ${componentName}:`, validation.errors);
    // Still render with original props, let component handle defaults
  }

  const Component = registration.component;
  const props = validation.success ? validation.data : analysis.props;

  return (
    <Component
      {...(props as Record<string, unknown>)}
      onAction={onAction}
    />
  );
}
