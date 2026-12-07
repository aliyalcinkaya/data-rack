/**
 * Shared visual contract for controls and their floating surfaces.
 *
 * Actions deliberately do not use the field classes. A control should opt
 * into `field` styling only when it represents a value, filter, picker, or
 * menu trigger.
 */
const fieldBaseClassName =
  'border-input border shadow-none transition-[color,box-shadow]';

/**
 * The one focus look for every control that is not a list row:
 * on :focus-visible only, one 2px solid --ring line drawn
 * inside the control's edge. An outline (not a ring-inset box-shadow) so it
 * survives Windows forced colours, and inside so overflow never clips it.
 * `outline-solid` restores the style a base `outline-none` clears. Bases use
 * `outline-none`, never a bare `outline-hidden`: Tailwind turns that into a
 * transparent outline that Windows forced colours paint on every control.
 * List rows show focus with their hover shade instead, never a line.
 */
const controlFocusClassName =
  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:-outline-offset-2';

/**
 * Checkbox, Radio item, Switch and Slider thumb only: the same line, drawn
 * outside the edge with no offset, so it never covers the mark.
 * Every other control, icon-only
 * glyph buttons included, uses `controlFocusClassName`.
 */
const compactControlFocusClassName =
  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-0';

/** A field trigger keeps the focus line while its menu or picker is open. */
const fieldOpenClassName =
  'data-[state=open]:outline-2 data-[state=open]:outline-solid data-[state=open]:outline-ring data-[state=open]:-outline-offset-2';

/** InputGroup: the group draws the line while its own text control has focus. */
const fieldGroupFocusClassName =
  'has-[[data-slot=input-group-control]:focus-visible]:outline-2 has-[[data-slot=input-group-control]:focus-visible]:outline-solid has-[[data-slot=input-group-control]:focus-visible]:outline-ring has-[[data-slot=input-group-control]:focus-visible]:-outline-offset-2';

/**
 * A field wrapper around a bare input or textarea (a composer, a tag input)
 * draws the line for the text control inside it.
 */
const fieldFocusWithinClassName =
  'has-[input:focus-visible,textarea:focus-visible]:outline-2 has-[input:focus-visible,textarea:focus-visible]:outline-solid has-[input:focus-visible,textarea:focus-visible]:outline-ring has-[input:focus-visible,textarea:focus-visible]:-outline-offset-2';

const floatingSurfaceClassName = 'border-border border shadow-none';

export {
  compactControlFocusClassName,
  controlFocusClassName,
  fieldBaseClassName,
  fieldFocusWithinClassName,
  fieldGroupFocusClassName,
  fieldOpenClassName,
  floatingSurfaceClassName,
};
