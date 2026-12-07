
import { type RefObject, useEffect, useRef, useState } from 'react';

import {
  type CoordinateExtent,
  type Node,
  type ReactFlowInstance,
  useNodesInitialized,
  useStoreApi,
} from '@xyflow/react';

/**
 * Zoom-out floor for the user's own zooming, and the zoom the graph opens at.
 * Below this the card text is unreadable; the minimap handles the overview
 * instead.
 */
export const MIN_READABLE_ZOOM = 0.54;

/** How far past the drawing the canvas can be panned, in flow units. */
const PAN_MARGIN = 80;

/** Screen gap between the pane's left/top edge and an anchored graph. */
const ANCHOR_GAP = 16;

/** The extent of everything drawn — cards or racks plus any cable runs. */
export interface GraphDrawing {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const DEFAULT_FIT_MIN_ZOOM = 0.85;

/**
 * Bounds for adaptive refits after the initial viewport has been established.
 */
export const FIT_OPTIONS = {
  padding: 0.12,
  minZoom: DEFAULT_FIT_MIN_ZOOM,
  maxZoom: 1.2,
  duration: 250,
} as const;

/** The first render always starts at the same zoom-out floor as the controls. */
export const INITIAL_FIT_OPTIONS = {
  ...FIT_OPTIONS,
  minZoom: MIN_READABLE_ZOOM,
  maxZoom: MIN_READABLE_ZOOM,
} as const;

interface UseGraphViewportParams {
  /** Element to expand when maximised — also the native fullscreen target. */
  containerRef: RefObject<HTMLDivElement | null>;
  nodes: Node[];
  /**
   * Changes whenever the graph should refit — a different node set, not a
   * container resize (that's handled separately, see below).
   */
  fitSignature: string;
  /**
   * Controlled from outside: the Fullscreen button lives in the page header
   * now, not on the canvas itself, so this hook no longer owns the state —
   * it only reacts to it (driving the native Fullscreen API and the Escape
   * key) and reports back when the browser's own UI changes it.
   */
  isMaximised: boolean;
  setIsMaximised: (value: boolean) => void;
  /**
   * Where a graph taller than the viewport (at the zoom floor) is anchored.
   * Centred lanes read best from the middle; top-aligned racks from the top.
   */
  anchor: 'center' | 'top';
}

interface GraphViewport {
  onInit: (instance: ReactFlowInstance) => void;
}

/**
 * Canvas-sizing concerns for the data graph: refitting when the graph or the
 * available space changes, and syncing the full-viewport overlay to the
 * native Fullscreen API.
 */
export function useGraphViewport({
  containerRef,
  nodes,
  fitSignature,
  isMaximised,
  setIsMaximised,
  anchor,
}: UseGraphViewportParams): GraphViewport {
  const [instance, setInstance] = useState<ReactFlowInstance | null>(null);
  const nodesInitialized = useNodesInitialized();
  const store = useStoreApi();
  const lastFittedRef = useRef<string | null>(null);
  const hasInitialViewportRef = useRef(false);

  useEffect(() => {
    if (!instance || !nodesInitialized || nodes.length === 0) return;
    if (lastFittedRef.current === fitSignature) return;

    // React Flow measures cards over several frames after the set changes, and
    // `fitView` uses whatever is measured at the moment it runs. Fitting once
    // catches a partial set and leaves the graph cropped, so fit again after
    // measurement has settled and only then consider this signature done.
    const isInitialViewport = !hasInitialViewportRef.current;
    const fit = () =>
      isInitialViewport
        ? setGraphViewportAtZoom(instance, store, anchor, MIN_READABLE_ZOOM)
        : fitGraph(instance, store, anchor);

    const early = setTimeout(fit, 60);
    const settled = setTimeout(() => {
      fit();
      hasInitialViewportRef.current = true;
      lastFittedRef.current = fitSignature;
    }, 340);

    return () => {
      clearTimeout(early);
      clearTimeout(settled);
    };
  }, [anchor, fitSignature, instance, nodes, nodesInitialized, store]);

  // Entering/leaving fullscreen resizes the container without changing the
  // node set, so `fitSignature` never fires for it. A fixed-delay refit (the
  // same trick the effect above uses) turned out to race React Flow's own
  // ResizeObserver-driven dimension cache: `fitView()` ran, but against the
  // pre-resize size it still had cached, so the graph stayed put. Watching
  // the container directly sidesteps the race — it can only fire once the
  // browser has actually finished the resize.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !instance) return;

    const observer = new ResizeObserver(() => {
      if (hasInitialViewportRef.current) {
        fitGraph(instance, store, anchor);
      } else {
        setGraphViewportAtZoom(instance, store, anchor, MIN_READABLE_ZOOM);
      }
    });
    observer.observe(el);

    return () => observer.disconnect();
  }, [anchor, containerRef, instance, store]);

  // The in-page overlay (`isMaximised`, applied by the caller as a CSS
  // class) is what guarantees a full-viewport canvas regardless of outcome.
  // Native fullscreen is a bonus on top — it also hides the browser's own
  // chrome — but it can be refused outright ("not granted"), so its failure
  // must not change the outcome, and it only runs as a side effect of the
  // controlled state rather than owning it.
  useEffect(() => {
    if (isMaximised) {
      void containerRef.current?.requestFullscreen?.().catch(() => undefined);
    } else if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }, [containerRef, isMaximised]);

  // Leaving native fullscreen (Esc, or the browser's own control) must also
  // drop the in-page overlay, or the canvas stays pinned over the app.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setIsMaximised(false);
    };

    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [setIsMaximised]);

  useEffect(() => {
    if (!isMaximised) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMaximised(false);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMaximised, setIsMaximised]);

  return { onInit: setInstance };
}

/**
 * Computes the adaptive fit explicitly so the graph can be anchored on its
 * first lane and tall rack layouts can remain pinned to the top.
 */
function fitGraph(
  instance: ReactFlowInstance,
  store: ReturnType<typeof useStoreApi>,
  anchor: 'center' | 'top',
) {
  const { width, height } = store.getState();
  const bounds = instance.getNodesBounds(instance.getNodes());
  const viewport = calculateGraphViewport(width, height, bounds, anchor);
  if (!viewport) return;

  void instance.setViewport(viewport, { duration: FIT_OPTIONS.duration });
}

export function calculateGraphViewport(
  width: number,
  height: number,
  bounds: { x: number; y: number; width: number; height: number },
  anchor: 'center' | 'top',
) {
  if (!width || !height || !bounds.width || !bounds.height) return null;

  const scale = 1 + FIT_OPTIONS.padding * 2;
  const zoom = Math.min(
    FIT_OPTIONS.maxZoom,
    Math.max(
      FIT_OPTIONS.minZoom,
      Math.min(
        width / (bounds.width * scale),
        height / (bounds.height * scale),
      ),
    ),
  );

  return calculateGraphViewportAtZoom(width, height, bounds, anchor, zoom);
}

function setGraphViewportAtZoom(
  instance: ReactFlowInstance,
  store: ReturnType<typeof useStoreApi>,
  anchor: 'center' | 'top',
  zoom: number,
) {
  const { width, height } = store.getState();
  const bounds = instance.getNodesBounds(instance.getNodes());
  const viewport = calculateGraphViewportAtZoom(
    width,
    height,
    bounds,
    anchor,
    zoom,
  );
  if (!viewport) return;

  void instance.setViewport(viewport, { duration: FIT_OPTIONS.duration });
}

function calculateGraphViewportAtZoom(
  width: number,
  height: number,
  bounds: { x: number; y: number; width: number; height: number },
  anchor: 'center' | 'top',
  zoom: number,
) {
  if (!width || !height || !bounds.width || !bounds.height) return null;

  const fitsVertically = bounds.height * zoom <= height;
  return {
    zoom,
    // Always start on the first lane (sources), at every width: the flow
    // reads left to right, and at phone widths a readable graph cannot fit
    // horizontally anyway — the legend tells touch users to drag for the rest.
    x: ANCHOR_GAP - bounds.x * zoom,
    y:
      anchor === 'center' || fitsVertically
        ? (height - bounds.height * zoom) / 2 - bounds.y * zoom
        : ANCHOR_GAP - bounds.y * zoom,
  };
}

/**
 * How far the canvas can be panned: a margin past the drawing on every side,
 * and on the right at least one pane width (at the zoom floor) past the left
 * margin. d3-zoom re-centres content narrower than its pan extent on the
 * first pan, so without that floor a left-anchored graph that fits on screen
 * would jump to the middle as soon as the user scrolled.
 */
export function graphTranslateExtent(
  drawing: GraphDrawing,
  paneWidth: number,
): CoordinateExtent {
  return [
    [drawing.left - PAN_MARGIN, drawing.top - PAN_MARGIN],
    [
      Math.max(
        drawing.right + PAN_MARGIN,
        drawing.left + PAN_MARGIN + paneWidth / MIN_READABLE_ZOOM,
      ),
      drawing.bottom + PAN_MARGIN,
    ],
  ];
}
