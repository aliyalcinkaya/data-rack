import { type FocusEvent, type KeyboardEvent, useRef } from 'react';

/**
 * Keyboard use of a read-only React Flow canvas, attached to the element
 * around it. React Flow makes each node a tab stop, but Enter and Space only
 * toggle its internal selection and never reach `onNodeClick`, and its focus
 * outline is off. These handlers open a node with Enter or Space and report
 * which node has keyboard focus, so the canvas can light its lineage the way
 * hover does.
 */
export function graphNodeKeyboardHandlers({
  onOpen,
  onKeyboardFocus,
}: {
  onOpen: (nodeId: string) => void;
  onKeyboardFocus: (nodeId: string | null) => void;
}) {
  return {
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const nodeId = focusedNodeId(event.target);
      if (!nodeId) return;
      // Space would otherwise scroll the page or start React Flow's pan.
      event.preventDefault();
      onOpen(nodeId);
    },
    onFocus(event: FocusEvent<HTMLElement>) {
      const nodeId = focusedNodeId(event.target);
      // Pointer focus is left to the hover and click handlers.
      if (nodeId && (event.target as Element).matches(':focus-visible')) {
        onKeyboardFocus(nodeId);
      }
    },
    onBlur(event: FocusEvent<HTMLElement>) {
      if (!focusedNodeId(event.relatedTarget)) onKeyboardFocus(null);
    },
  };
}

/** The id of a React Flow node wrapper, or null for any other element. */
function focusedNodeId(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  if (!target.classList.contains('react-flow__node')) return null;
  return target.getAttribute('data-id');
}

/**
 * Sheet props that give focus back to whatever had it when the sheet opened.
 * The graph's detail sheets open from a node, not a Radix trigger, so Radix
 * has nothing to return focus to and keyboard users land at the top of the
 * page.
 */
export function useSheetReturnFocus() {
  const openerRef = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus() {
      openerRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    },
    onCloseAutoFocus(event: Event) {
      const opener = openerRef.current;
      openerRef.current = null;
      if (!opener?.isConnected) return;
      event.preventDefault();
      // React Flow pans to a focused node itself; a browser scroll would
      // shift its pane.
      opener.focus({ preventScroll: true });
    },
  };
}
