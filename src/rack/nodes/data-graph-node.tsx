
import type { NodeProps } from '@xyflow/react';
import { Database, Fingerprint, GitBranch, Send, Shuffle } from 'lucide-react';

import { IntegrationIcon } from '../../ui/integration-icon';

import type { GraphCardNode as GraphNode } from '../lib/collapse-siblings';

export interface DataGraphNodeData {
  node: GraphNode;
  [key: string]: unknown;
}

export type DataGraphNodeProps = NodeProps & { data: DataGraphNodeData };

/**
 * Real platform logo wherever the node stands for a customer connection —
 * that is what makes a source instantly recognisable. Vendo's own functions
 * have no logo, so they keep a glyph.
 */
export function NodeIcon({
  node,
  size = 28,
}: {
  node: GraphNode;
  size?: number;
}) {
  if (node.iconUrl) {
    return (
      <IntegrationIcon
        src={node.iconUrl}
        srcDark={node.iconUrlDark ?? undefined}
        alt={node.name}
        size={size}
        className="rounded"
      />
    );
  }

  return (
    <span
      className="bg-muted flex shrink-0 items-center justify-center rounded"
      style={{ width: size, height: size }}
    >
      {glyphFor(node.nodeType, node.modelType)}
    </span>
  );
}

/**
 * Returns the rendered glyph rather than the component type: selecting a
 * component during render remounts it on every change (`static-components`).
 */
function glyphFor(nodeType: string, modelType: string | null) {
  const className = 'text-muted-foreground size-4';

  if (nodeType === 'source') return <Database className={className} />;
  if (nodeType === 'identity') return <Fingerprint className={className} />;
  if (nodeType === 'integration' || nodeType === 'export') {
    return <Send className={className} />;
  }
  if (modelType === 'grouping') {
    return <Shuffle className={className} />;
  }
  return <GitBranch className={className} />;
}

export function describeKind(node: GraphNode): string {
  const kind = node.nodeType.replace(/_/g, ' ');
  const platform = node.platformLabel ?? node.appTypeId ?? null;

  const label = kind.charAt(0).toUpperCase() + kind.slice(1);
  return platform ? `${label} · ${platform}` : label;
}
