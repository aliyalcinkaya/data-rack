/**
 * Derive display edges for the compiled asset graph.
 *
 * The DAG is never authored — it is a projection of the asset bindings the
 * compiler writes onto each node. An edge exists wherever one
 * node's `output` binding satisfies another node's `input` binding.
 */

export type AssetRole = 'input' | 'output';

export type AssetOrigin = 'lineage' | 'binding' | 'manual' | 'lineage_via_view';

export interface AssetBinding {
  pipeline_node_id: string;
  subject_id: string;
  role: AssetRole;
  required: boolean;
  origin: AssetOrigin;
}

export interface DerivedEdge {
  producerNodeId: string;
  consumerNodeId: string;
  origin: AssetOrigin;
  /** Every input subject that produced this edge, for display. */
  subjectIds: string[];
}

export interface DeriveEdgesOptions {
  /**
   * `lineage_via_view` bindings are collapsed wake shortcuts the compiler adds
   * so readiness skips over logical views. They duplicate paths that
   * are already drawn through the view, so they stay hidden unless asked for.
   */
  includeCollapsedWakeEdges?: boolean;
}

/**
 * A source node's guaranteed output is its root completion asset
 * (`source:<id>`), while lineage compiles model inputs at table granularity
 * (`source:<id>/table:<stream>`). The root therefore satisfies its own
 * table-granular inputs.
 */
function getSourceRootSubject(subjectId: string): string | null {
  if (!subjectId.startsWith('source:')) return null;

  const separatorIndex = subjectId.indexOf('/');
  if (separatorIndex === -1) return null;

  return subjectId.slice(0, separatorIndex);
}

export function deriveEdges(
  bindings: AssetBinding[],
  options: DeriveEdgesOptions = {},
): DerivedEdge[] {
  const producersBySubject = new Map<string, Set<string>>();

  for (const binding of bindings) {
    if (binding.role !== 'output') continue;

    const producers = producersBySubject.get(binding.subject_id);
    if (producers) producers.add(binding.pipeline_node_id);
    else
      producersBySubject.set(
        binding.subject_id,
        new Set([binding.pipeline_node_id]),
      );
  }

  // Keyed by producer + consumer + origin so the same pair can still show a
  // distinct line per provenance.
  const edgesByKey = new Map<string, DerivedEdge>();

  for (const binding of bindings) {
    if (binding.role !== 'input') continue;
    if (
      binding.origin === 'lineage_via_view' &&
      !options.includeCollapsedWakeEdges
    ) {
      continue;
    }

    const producerIds = new Set<string>(
      producersBySubject.get(binding.subject_id) ?? [],
    );

    const rootSubject = getSourceRootSubject(binding.subject_id);
    if (rootSubject) {
      for (const producerId of producersBySubject.get(rootSubject) ?? []) {
        producerIds.add(producerId);
      }
    }

    for (const producerNodeId of producerIds) {
      if (producerNodeId === binding.pipeline_node_id) continue;

      const key = `${producerNodeId}→${binding.pipeline_node_id}→${binding.origin}`;
      const existing = edgesByKey.get(key);

      if (existing) {
        if (!existing.subjectIds.includes(binding.subject_id)) {
          existing.subjectIds.push(binding.subject_id);
        }
        continue;
      }

      edgesByKey.set(key, {
        producerNodeId,
        consumerNodeId: binding.pipeline_node_id,
        origin: binding.origin,
        subjectIds: [binding.subject_id],
      });
    }
  }

  return [...edgesByKey.values()];
}
