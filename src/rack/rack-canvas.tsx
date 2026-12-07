
import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  MiniMap,
  type Node,
  type NodeMouseHandler,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useStore,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { cn } from '../ui/cn';

import { CATEGORY_LABELS } from './lib/categorize';
import { deriveEdges } from './lib/derive-edges';
import { downloadReactFlowImage } from './lib/download-flow-image';

// Shared data-flow styling (themed zoom controls, edge-flow keyframes).
import './react-flow-custom.css';
import { routeCables } from './lib/cable-routing';
import { collapseSiblings } from './lib/collapse-siblings';
import { FocusProvider, type FocusState } from './lib/focus-context';
import {
  type FocusSet,
  type LayoutEdgeRef,
  RACK_METRICS,
  collectLineage,
  edgeKey,
  layoutLanes,
} from './lib/graph-layout';
import { HEALTH_COLORS, HEALTH_LABELS, hasIssue } from './lib/node-health';
import { graphNodeKeyboardHandlers } from './lib/node-keyboard';
import type {
  DataGraphData,
  DataGraphNode,
} from './types';
import {
  type GraphDrawing,
  INITIAL_FIT_OPTIONS,
  MIN_READABLE_ZOOM,
  graphTranslateExtent,
  useGraphViewport,
} from './lib/use-graph-viewport';
import './rack-canvas.css';
import { CableEdge } from './edges/cable-edge';
import { GraphHeaderActions } from './graph-header-actions';
import { GraphLegend, LEGEND_ORDER } from './graph-legend';
import { NodeDetailPanel } from './node-detail-panel';
import { RackLane } from './nodes/rack-lane';
import { RackUnit } from './nodes/rack-unit';

/** Each data node is drawn as a rack unit inside its category's cabinet. */
const NODE_TYPES = { asset: RackUnit, lane: RackLane };

const EDGE_TYPES = { cable: CableEdge };

/** White space around the graph in an exported image. */
const EXPORT_PADDING = 32;

export interface RackCanvasProps {
  data: DataGraphData;
  /**
   * Search / issues-only / fullscreen are controlled from the row above the
   * canvas (`DataRackOverview` owns the state and renders `GraphHeaderActions`
   * beside the Rack / Data Graph tabs). The setters are threaded through
   * too, not just the values: fullscreen makes this canvas
   * `position: fixed`, covering that row underneath it, so this
   * component re-renders the same controls as a floating overlay while
   * maximised — otherwise there would be no way to reach them (Escape
   * still exits, but a mouse user would be stuck).
   */
  issuesOnly: boolean;
  onIssuesOnlyChange: (value: boolean) => void;
  query: string;
  onQueryChange: (value: string) => void;
  issueCount: number;
  issueSeverity: 'failing' | 'warning';
  isMaximised: boolean;
  setIsMaximised: (value: boolean) => void;
  /** Filled in by the canvas: downloads the whole graph as PNG or PDF. */
  exportRef: RefObject<GraphExporter | null>;
  /** Text in the footer of PNG/PDF exports. */
  exportFooterText?: string;
}

export type GraphExporter = (format: 'png' | 'pdf') => Promise<void>;

function RackCanvasInner({
  data,
  issuesOnly,
  onIssuesOnlyChange,
  query,
  onQueryChange,
  issueCount,
  issueSeverity,
  isMaximised,
  setIsMaximised,
  exportRef,
  exportFooterText,
}: RackCanvasProps) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  // ── Graph model ──────────────────────────────────────────────────────────
  // Edges come from the same binding projection the Overview uses; only the
  // presentation differs.
  const rawEdges = useMemo<LayoutEdgeRef[]>(
    () =>
      data.edges
        ? data.edges.map(({ source, target }) => ({ source, target }))
        : deriveEdges(data.bindings ?? []).map((edge) => ({
            source: edge.producerNodeId,
            target: edge.consumerNodeId,
          })),
    [data.bindings, data.edges],
  );

  // Exports that deliver to one destination collapse into a single card
  // before anything else looks at the graph, so filtering, layout and focus
  // all operate on what is actually drawn.
  const { nodes: cardNodes, edges: cardEdges } = useMemo(
    () => collapseSiblings(data.nodes, rawEdges),
    [data.nodes, rawEdges],
  );

  const nodeById = useMemo(
    () => new Map(cardNodes.map((node) => [node.id, node])),
    [cardNodes],
  );

  const visibleNodes = useMemo(() => {
    if (!issuesOnly) return cardNodes;

    // Keep the *direct* neighbours of a problem node so a filtered graph
    // still shows what the problem affects rather than a row of orphans.
    // Membership is tested against the fixed seed set, not the growing
    // `keep` set — testing against `keep` let a neighbour's own neighbour
    // sneak in too, so which nodes survived depended on edge array order.
    const seeds = new Set(
      cardNodes.filter((node) => hasIssue(node.run)).map((node) => node.id),
    );
    const keep = new Set(seeds);
    for (const edge of cardEdges) {
      if (seeds.has(edge.source)) keep.add(edge.target);
      if (seeds.has(edge.target)) keep.add(edge.source);
    }

    return cardNodes.filter((node) => keep.has(node.id));
  }, [cardEdges, cardNodes, issuesOnly]);

  const visibleEdges = useMemo(() => {
    const visibleIds = new Set(visibleNodes.map((node) => node.id));
    return cardEdges.filter(
      (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target),
    );
  }, [cardEdges, visibleNodes]);

  const layout = useMemo(
    () =>
      layoutLanes(
        visibleNodes.map((node) => ({
          id: node.id,
          nodeType: node.nodeType,
          modelType: node.modelType,
          tall: node.run.issues.length > 0,
        })),
        visibleEdges,
        RACK_METRICS,
      ),
    [visibleEdges, visibleNodes],
  );

  // Every cable is routed together so each gets its own manager track and
  // tray level; routing one edge at a time can't keep them parallel.
  const cablePlan = useMemo(
    () => routeCables(layout, visibleEdges),
    [layout, visibleEdges],
  );

  // The drawing's extent — graph plus any cable runs. Panning stops a margin
  // past it, and export captures exactly it.
  const drawing = useMemo<GraphDrawing>(() => {
    const tray = cablePlan.tray;
    const left = Math.min(0, tray?.x ?? 0);
    const top = Math.min(0, tray?.y ?? 0);
    const right = Math.max(layout.width, tray ? tray.x + tray.width : 0);
    return { left, top, right, bottom: layout.height };
  }, [cablePlan, layout]);

  const paneWidth = useStore((state) => state.width);
  const translateExtent = useMemo(
    () => graphTranslateExtent(drawing, paneWidth),
    [drawing, paneWidth],
  );

  useEffect(() => {
    exportRef.current = (format) =>
      downloadReactFlowImage({
        filenamePrefix: 'data-overview-racks',
        format,
        legendItems: LEGEND_ORDER.map((health) => ({
          color: HEALTH_COLORS[health],
          label: HEALTH_LABELS[health],
        })),
        // The whole graph, not just the part on screen.
        region: {
          x: drawing.left - EXPORT_PADDING,
          y: drawing.top - EXPORT_PADDING,
          width: drawing.right - drawing.left + EXPORT_PADDING * 2,
          height: drawing.bottom - drawing.top + EXPORT_PADDING * 2,
        },
        // 4x (the helper's default) of a 2000px graph blows past what a
        // browser canvas can hold.
        pixelRatio: 2,
        footerText: exportFooterText,
      });
    return () => {
      exportRef.current = null;
    };
  }, [drawing, exportFooterText, exportRef]);

  // ── Focus ────────────────────────────────────────────────────────────────
  // Hover is debounced: sweeping the pointer across the canvas would otherwise
  // re-anchor the highlight on every card it crosses, which reads as a flash.
  const [hoverIntent, setHoverIntent] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setHoveredId(hoverIntent), 90);
    return () => clearTimeout(timer);
  }, [hoverIntent]);

  // Keyboard focus lights a lineage the way hover does; a click still pins it.
  const [keyboardId, setKeyboardId] = useState<string | null>(null);

  const activeId = hoveredId ?? keyboardId ?? focusedId;

  const focus = useMemo<FocusSet | null>(
    () => (activeId ? collectLineage(activeId, visibleEdges) : null),
    [activeId, visibleEdges],
  );

  const matchedIds = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return null;

    return new Set(
      cardNodes
        .filter((node) => node.name.toLowerCase().includes(term))
        .map((node) => node.id),
    );
  }, [cardNodes, query]);

  // Dimming rides on context rather than node data, so hovering never rebuilds
  // the node array — that rebuild is what made the canvas flash.
  const focusState = useMemo<FocusState>(() => {
    if (!focus && !matchedIds) return { dimmedIds: null, activeId: null };

    const dimmedIds = new Set<string>();
    for (const node of visibleNodes) {
      const offPath = focus ? !focus.nodeIds.has(node.id) : false;
      const unmatched = matchedIds ? !matchedIds.has(node.id) : false;
      if (offPath || unmatched) dimmedIds.add(node.id);
    }

    return { dimmedIds, activeId };
  }, [activeId, focus, matchedIds, visibleNodes]);

  const flowNodes = useMemo<Node[]>(() => {
    const laneNodes: Node[] = layout.lanes.map((lane) => ({
      id: `lane-${lane.category}`,
      type: 'lane',
      position: { x: lane.x, y: lane.y },
      data: { label: CATEGORY_LABELS[lane.category], count: lane.count },
      style: { width: lane.width, height: lane.height },
      draggable: false,
      selectable: false,
      // A cabinet background, not something to reach with Tab.
      focusable: false,
      zIndex: -1,
    }));

    const cards: Node[] = layout.nodes.map((positioned) => {
      const node = nodeById.get(positioned.id)!;
      return {
        id: positioned.id,
        type: 'asset',
        position: { x: positioned.x, y: positioned.y },
        data: { node },
        ariaLabel: `${node.name}, ${HEALTH_LABELS[node.run.health]}`,
        draggable: false,
      };
    });

    // Lanes first so cards paint on top of their background.
    return [...laneNodes, ...cards];
  }, [layout, nodeById]);

  const flowEdges = useMemo<Edge[]>(
    () =>
      visibleEdges.map((edge) => {
        const producer = nodeById.get(edge.source)!;
        // An edge is only as healthy as the node feeding it — that is what
        // "is data actually flowing through here" means.
        const color = HEALTH_COLORS[producer.run.health];
        const key = edgeKey(edge.source, edge.target);
        const onPath = focus ? focus.edgeKeys.has(key) : null;

        return {
          id: key,
          source: edge.source,
          target: edge.target,
          sourceHandle: 'out',
          targetHandle: 'in',
          // Orthogonal cables: `routeCables` gives every cable its own track.
          type: 'cable',
          data: { route: cablePlan.routes.get(key) },
          // Hover switches dimming instantly, with no fade, and never changes
          // an edge's z-index: every edge is its own canvas-sized <svg>, and
          // fading or restacking ~150 of them per hover blanked the whole
          // canvas in Chrome.
          style: {
            stroke: color,
            strokeWidth: onPath ? 2.5 : 1.5,
            opacity: onPath === false ? 0.07 : onPath ? 1 : 0.55,
          },
          // Cables plug into the front of the units, so they draw above them.
          zIndex: 1000,
        } satisfies Edge;
      }),
    [cablePlan, focus, nodeById, visibleEdges],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(flowNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(flowEdges);

  useEffect(() => setNodes(flowNodes), [flowNodes, setNodes]);
  useEffect(() => setEdges(flowEdges), [flowEdges, setEdges]);

  // ── Viewport ────────────────────────────────────────────────────────────
  // Entering or leaving fullscreen changes the canvas size, so the graph has
  // to refit to use the space it just gained or lost.
  const { onInit } = useGraphViewport({
    containerRef,
    nodes,
    fitSignature: `${issuesOnly}:${layout.nodes.length}`,
    isMaximised,
    setIsMaximised,
    anchor: 'top',
  });

  // ── Interaction ──────────────────────────────────────────────────────────
  const onNodeMouseEnter: NodeMouseHandler = useCallback((_, node) => {
    if (node.type === 'asset') setHoverIntent(node.id);
  }, []);

  const onNodeMouseLeave: NodeMouseHandler = useCallback(
    () => setHoverIntent(null),
    [],
  );

  const onNodeClick: NodeMouseHandler = useCallback((_, node) => {
    if (node.type !== 'asset') return;
    setFocusedId(node.id);
    setDetailId(node.id);
  }, []);

  const onPaneClick = useCallback(() => {
    setFocusedId(null);
    setDetailId(null);
  }, []);

  const selectFromPanel = useCallback((nodeId: string) => {
    setFocusedId(nodeId);
    setDetailId(nodeId);
  }, []);

  const nodeKeyboard = useMemo(
    () =>
      graphNodeKeyboardHandlers({
        onOpen: (nodeId) => {
          if (!nodeById.has(nodeId)) return;
          setFocusedId(nodeId);
          setDetailId(nodeId);
        },
        onKeyboardFocus: (nodeId) =>
          setKeyboardId(nodeId && nodeById.has(nodeId) ? nodeId : null),
      }),
    [nodeById],
  );

  const detailNode = detailId ? (nodeById.get(detailId) ?? null) : null;
  const neighbours = useMemo(() => {
    if (!detailId) return { upstream: [], downstream: [] };

    const pick = (nodeIds: string[]) =>
      nodeIds
        .map((id) => nodeById.get(id))
        .filter((node): node is DataGraphNode => Boolean(node));

    return {
      upstream: pick(
        cardEdges.filter((e) => e.target === detailId).map((e) => e.source),
      ),
      downstream: pick(
        cardEdges.filter((e) => e.source === detailId).map((e) => e.target),
      ),
    };
  }, [cardEdges, detailId, nodeById]);

  return (
    <div
      ref={containerRef}
      className={cn(
        'bg-content relative flex min-h-0 flex-1 flex-col',
        isMaximised && 'fixed inset-0 z-50 h-screen w-screen',
      )}
    >
      {/* Fullscreen makes this whole card `position: fixed`, which covers
          the page header underneath — including the only Exit control — so
          the same actions float here instead while maximised. Top-left: the
          other three corners are already claimed (Sonner toasts top-right,
          React Flow's own Controls bottom-left, the MiniMap bottom-right). */}
      {isMaximised ? (
        <div className="bg-card absolute top-3 right-3 left-3 z-10 rounded-lg border p-2 shadow-lg sm:right-auto">
          <GraphHeaderActions
            query={query}
            onQueryChange={onQueryChange}
            issuesOnly={issuesOnly}
            onIssuesOnlyChange={onIssuesOnlyChange}
            issueCount={issueCount}
            issueSeverity={issueSeverity}
            isFullscreen={isMaximised}
            onToggleFullscreen={() => setIsMaximised(false)}
            onExport={(format) => exportRef.current?.(format)}
          />
        </div>
      ) : null}

      <div className="data-graph-flow min-h-0 flex-1" {...nodeKeyboard}>
        <FocusProvider value={focusState}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onInit={onInit}
            onNodeClick={onNodeClick}
            onNodeMouseEnter={onNodeMouseEnter}
            onNodeMouseLeave={onNodeMouseLeave}
            onPaneClick={onPaneClick}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            fitView
            fitViewOptions={INITIAL_FIT_OPTIONS}
            minZoom={MIN_READABLE_ZOOM}
            translateExtent={translateExtent}
            maxZoom={1.5}
            nodesDraggable={false}
            nodesConnectable={false}
            edgesReconnectable={false}
            // Cables have no action of their own; Tab moves between units.
            edgesFocusable={false}
            panOnScroll
            proOptions={{ hideAttribution: true }}
          >
            {/* Raised data-centre floor: faint tile seams over a fine grid
                of vent holes. Colours live in data-graph-canvas.css so dark
                mode can override them. */}
            <Background
              id="floor-holes"
              variant={BackgroundVariant.Dots}
              gap={10}
              size={1.2}
              color="var(--rack-floor-hole)"
              bgColor="var(--rack-floor)"
            />
            <Background
              id="floor-seams"
              variant={BackgroundVariant.Lines}
              gap={60}
              lineWidth={1}
              color="var(--rack-floor-seam)"
            />
            <Controls showInteractive={false} />
            <MiniMap
              pannable
              zoomable
              className="!right-4 !bottom-4 hidden md:block"
              nodeColor={(node) =>
                node.type === 'asset'
                  ? HEALTH_COLORS[
                      (node.data as { node: DataGraphNode }).node.run.health
                    ]
                  : 'transparent'
              }
              nodeStrokeWidth={0}
              maskColor="rgb(148 163 184 / 0.12)"
            />
          </ReactFlow>
        </FocusProvider>
      </div>

      <GraphLegend
        nodes={data.nodes}
        cardCount={cardNodes.length}
        edgeCount={cardEdges.length}
        focusedName={focusedId ? (nodeById.get(focusedId)?.name ?? null) : null}
        onClearFocus={() => setFocusedId(null)}
      />

      <NodeDetailPanel
        node={detailNode}
        upstream={neighbours.upstream}
        downstream={neighbours.downstream}
        onClose={() => setDetailId(null)}
        onSelect={selectFromPanel}
      />
    </div>
  );
}

export function RackCanvas(props: RackCanvasProps) {
  return (
    <ReactFlowProvider>
      <RackCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
