
import { createContext, useContext } from 'react';

/**
 * Which cards are faded, kept OUT of React Flow's node data on purpose.
 *
 * Putting focus state in `node.data` meant every pointer move rebuilt the whole
 * node array, so all 34 cards re-rendered and the canvas visibly flashed.
 * Reading it from context instead keeps the node array stable — it changes only
 * when the layout or the filter does — and lets each card re-render on its own.
 */
export interface FocusState {
  /** Null when nothing is focused, so every card renders at full strength. */
  dimmedIds: Set<string> | null;
  /** The card the focus is anchored on, hovered or locked. */
  activeId: string | null;
}

const EMPTY_FOCUS: FocusState = { dimmedIds: null, activeId: null };

const FocusContext = createContext<FocusState>(EMPTY_FOCUS);

export const FocusProvider = FocusContext.Provider;

export function useFocusState(nodeId: string) {
  const { dimmedIds, activeId } = useContext(FocusContext);

  return {
    dimmed: dimmedIds?.has(nodeId) ?? false,
    isFocusRoot: activeId === nodeId,
  };
}
