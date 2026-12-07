
import * as React from 'react';

import { Cross2Icon } from '@radix-ui/react-icons';
import { type VariantProps, cva } from 'class-variance-authority';
import { Dialog as SheetPrimitive } from 'radix-ui';

import { cn } from './cn';
import { controlFocusClassName } from './control-styles';

/**
 * Set by the app when its Agent chat is docked at the right edge with room
 * beside it: right-side sheets then open to the
 * chat's left (`--ai-panel-right-inset` on the document) and leave the chat
 * usable, so a sheet is non-modal and clicks in the chat do not close it.
 * Without room the sheet opens at the edge, over the chat, as before.
 */
const SheetBesideChatContext = React.createContext(false);
const SheetBesideChatProvider = SheetBesideChatContext.Provider;

/** True inside a sheet: page-level headers (the app's slim header) stay out. */
const SheetInsideContext = React.createContext(false);
const useIsInsideSheet = () => React.useContext(SheetInsideContext);

/** Marks the Agent chat panel; interacting with it keeps a sheet open. */
const SHEET_BESIDE_CHAT_ATTRIBUTE = 'data-sheet-beside-chat';

const Sheet: React.FC<React.ComponentProps<typeof SheetPrimitive.Root>> = ({
  modal,
  ...props
}) => {
  const besideChat = React.useContext(SheetBesideChatContext);
  return <SheetPrimitive.Root modal={besideChat ? false : modal} {...props} />;
};

const SheetTrigger = SheetPrimitive.Trigger;

const SheetClose = SheetPrimitive.Close;

const SheetPortal = SheetPrimitive.Portal;

const sheetBackdropClassName =
  'fixed inset-0 z-50 bg-black/20 backdrop-blur-[2px]';

const SheetOverlay: React.FC<
  React.ComponentPropsWithRef<typeof SheetPrimitive.Overlay>
> = ({ className, ...props }) => (
  <SheetPrimitive.Overlay
    className={cn(
      'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      sheetBackdropClassName,
      className,
    )}
    {...props}
  />
);
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName;

/**
 * Radix does not mount Dialog.Overlay for non-modal Sheets. Use this visual,
 * click-through backdrop when the page must remain interactive behind a
 * slide-in (for example, dragging dashboard modules out of a library).
 */
const SheetNonModalBackdrop: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <SheetPortal>
    <div
      aria-hidden="true"
      className={cn(
        'animate-in fade-in-0 pointer-events-none duration-200',
        sheetBackdropClassName,
        className,
      )}
      {...props}
    />
  </SheetPortal>
);
SheetNonModalBackdrop.displayName = 'SheetNonModalBackdrop';

const sheetVariants = cva(
  'bg-background data-[state=open]:animate-in data-[state=closed]:animate-out fixed z-50 gap-4 p-6 shadow-lg transition ease-in-out data-[state=closed]:duration-300 data-[state=open]:duration-500',
  {
    variants: {
      side: {
        top: 'data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top inset-x-0 top-0 border-b',
        bottom:
          'data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom inset-x-0 bottom-0 border-t',
        left: 'data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left inset-y-0 left-0 h-full w-3/4 border-r sm:max-w-sm',
        right:
          'data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right inset-y-0 right-0 h-full w-3/4 border-l sm:max-w-sm',
      },
    },
    defaultVariants: {
      side: 'right',
    },
  },
);

interface SheetContentProps
  extends
    React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {
  overlayClassName?: string;
}

const insideChat = (target: EventTarget | null) =>
  target instanceof Element &&
  target.closest(`[${SHEET_BESIDE_CHAT_ATTRIBUTE}]`) !== null;

const SheetContent: React.FC<SheetContentProps> = ({
  side = 'right',
  overlayClassName,
  className,
  children,
  style,
  onInteractOutside,
  onFocusOutside,
  ...props
}) => {
  const besideChat = React.useContext(SheetBesideChatContext);
  const beside = besideChat && side === 'right';
  return (
    <SheetPortal>
      {besideChat ? (
        // Non-modal while the chat is docked: this backdrop still dims and
        // blocks the page (a click on it closes the sheet); beside the chat
        // it stops at the chat.
        <div
          aria-hidden="true"
          className={cn(
            'animate-in fade-in-0 duration-200',
            sheetBackdropClassName,
            overlayClassName,
          )}
          style={
            beside ? { right: 'var(--ai-panel-right-inset, 0px)' } : undefined
          }
        />
      ) : (
        <SheetOverlay className={overlayClassName} />
      )}
      <SheetPrimitive.Content
        className={cn(sheetVariants({ side }), className)}
        style={
          beside
            ? { ...style, right: 'var(--ai-panel-right-inset, 0px)' }
            : style
        }
        onInteractOutside={(event) => {
          // Typing in or clicking the chat beside the sheet keeps it open.
          if (besideChat && insideChat(event.target)) event.preventDefault();
          onInteractOutside?.(event);
        }}
        onFocusOutside={(event) => {
          // A modal sheet keeps focus, so focus never leaves it. Beside the
          // chat it is non-modal: a menu that opened it returns focus to its
          // trigger and would close it at once.
          // Escape, the close button and a click
          // on the backdrop still close it.
          if (besideChat) event.preventDefault();
          onFocusOutside?.(event);
        }}
        {...props}
      >
        <SheetPrimitive.Close
          className={cn(
            'data-[state=open]:bg-secondary absolute top-4 right-4 rounded-xs opacity-70 transition-opacity outline-none hover:opacity-100 focus-visible:opacity-100 disabled:pointer-events-none',
            controlFocusClassName,
          )}
        >
          <Cross2Icon className="size-4" />
          <span className="sr-only">Close</span>
        </SheetPrimitive.Close>
        <SheetInsideContext.Provider value={true}>
          {children}
        </SheetInsideContext.Provider>
      </SheetPrimitive.Content>
    </SheetPortal>
  );
};
SheetContent.displayName = SheetPrimitive.Content.displayName;

const SheetHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('flex flex-col gap-y-3 text-center sm:text-left', className)}
    {...props}
  />
);
SheetHeader.displayName = 'SheetHeader';

const SheetFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2',
      className,
    )}
    {...props}
  />
);
SheetFooter.displayName = 'SheetFooter';

const SheetTitle: React.FC<
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
> = ({ className, ...props }) => (
  <SheetPrimitive.Title
    className={cn('text-foreground text-lg font-semibold', className)}
    {...props}
  />
);
SheetTitle.displayName = SheetPrimitive.Title.displayName;

const SheetDescription: React.FC<
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
> = ({ className, ...props }) => (
  <SheetPrimitive.Description
    className={cn('text-muted-foreground text-sm', className)}
    {...props}
  />
);
SheetDescription.displayName = SheetPrimitive.Description.displayName;

export {
  Sheet,
  SheetBesideChatProvider,
  SHEET_BESIDE_CHAT_ATTRIBUTE,
  useIsInsideSheet,
  SheetPortal,
  SheetOverlay,
  SheetNonModalBackdrop,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
