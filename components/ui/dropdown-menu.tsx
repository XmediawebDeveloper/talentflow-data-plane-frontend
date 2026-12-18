"use client";

import * as React from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { CheckIcon, ChevronRightIcon, CircleIcon } from "lucide-react";

import { cn } from "./utils";
import { useMobileRecordCardVariant } from "./mobile-record-card";
import { phoneCentredLeft } from "@/lib/hooks/useCenteredMenuOnPhone";

/** Phones: below the `sm` breakpoint (640px). */
const PHONE_MAX_WIDTH = 640;

/** Set by `<DropdownMenu mobileSheet>` for its content. */
const MobileSheetContext = React.createContext(false);

/* Read during render (not in an effect): a menu opened on a phone must be the sheet
   on its first frame — reading it after paint flashed the dropdown first. */
const PHONE_QUERY = `(max-width: ${PHONE_MAX_WIDTH - 0.02}px)`;
const subscribePhone = (onChange: () => void) => {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
/** True below `sm` when `enabled` — the width at which `mobileSheet` menus become sheets. */
function useIsPhone(enabled: boolean) {
  const isPhone = React.useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches, () => false);
  return enabled && isPhone;
}

function DropdownMenu({
  mobileSheet = false,
  modal,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Root> & {
  /** Phones (below `sm`): open as a bottom sheet with large rows. The menu is
   *  modal there, so a tap on the dimmed page closes it without reaching what
   *  is underneath. From `sm` up nothing changes. */
  mobileSheet?: boolean;
}) {
  const sheetOnPhone = useIsPhone(mobileSheet);
  return (
    <MobileSheetContext.Provider value={mobileSheet}>
      <DropdownMenuPrimitive.Root data-slot="dropdown-menu" modal={sheetOnPhone ? true : modal} {...props} />
    </MobileSheetContext.Provider>
  );
}

function DropdownMenuPortal({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Portal>) {
  return (
    <DropdownMenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />
  );
}

function DropdownMenuTrigger({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
  return (
    <DropdownMenuPrimitive.Trigger
      data-slot="dropdown-menu-trigger"
      {...props}
    />
  );
}

/* Phones, `<DropdownMenu mobileSheet>`: full-width sheet docked to the bottom
   (the wrapper's position comes from app/globals.css), dimmed page behind,
   tall rows for thumbs, slides up instead of zooming. z-[80] keeps it above
   popups (AppModal z-[60], nested ones z-[70]) that hold a ⋮ menu. */
const MOBILE_SHEET_CLASS =
  "max-sm:z-[80] max-sm:w-full max-sm:max-w-none max-sm:max-h-[80dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:p-2 max-sm:pb-[max(0.5rem,env(safe-area-inset-bottom))] max-sm:shadow-[0_0_0_100vmax_var(--raw-rgba-0-0-0-0p4)] max-sm:data-[state=open]:zoom-in-100 max-sm:data-[state=closed]:zoom-out-100 max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:slide-out-to-bottom motion-reduce:animate-none max-sm:[&_[data-slot=dropdown-menu-item]]:min-h-12 max-sm:[&_[data-slot=dropdown-menu-item]]:px-3 max-sm:[&_[data-slot=dropdown-menu-item]]:text-base";

function DropdownMenuContent({
  className,
  sideOffset = 4,
  collisionPadding = 8,
  align,
  alignOffset,
  ref,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  /* Job Openings module, phones only: the menu opens centred on the screen
     (still just below / above its trigger) instead of hugging the trigger's
     edge. Measured once it mounts: the offset from the trigger's left edge to
     where a centred menu's left edge falls. Everywhere else, and from `sm` up,
     the caller's own align / alignOffset apply unchanged. */
  const mobileSheet = React.useContext(MobileSheetContext);
  const opensVertically = !props.side || props.side === "bottom" || props.side === "top";
  const centerOnPhone = useMobileRecordCardVariant() === "jd" && opensVertically && !mobileSheet;
  const [phoneOffset, setPhoneOffset] = React.useState<number | null>(null);
  const [contentEl, setContentEl] = React.useState<HTMLDivElement | null>(null);
  /* The portal mounts the menu a beat after this component renders, so the
     measuring keys off the element itself (set from the ref) — not off mount. */
  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      setContentEl(node);
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as React.RefObject<HTMLDivElement | null>).current = node;
    },
    [ref],
  );
  React.useLayoutEffect(() => {
    if (!centerOnPhone || !contentEl) return;
    const measure = () => {
      if (window.innerWidth >= PHONE_MAX_WIDTH) {
        setPhoneOffset(null);
        return;
      }
      const trigger = contentEl.id ? document.querySelector<HTMLElement>(`[aria-controls="${contentEl.id}"]`) : null;
      if (!trigger) return;
      // align="start" + this offset puts the menu's left edge where a centred menu starts
      // (Radix ignores alignOffset for align="center").
      const t = trigger.getBoundingClientRect();
      // Centred on the visible page content (scrollbar excluded), not the raw viewport.
      const centredLeft = phoneCentredLeft(trigger, contentEl.offsetWidth);
      setPhoneOffset(Math.round(centredLeft - t.left));
    };
    measure();
    // The menu reaches its final width only after its items lay out — re-measure on any size change.
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(contentEl);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [centerOnPhone, contentEl]);
  const phoneCentered = centerOnPhone && phoneOffset !== null;

  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        ref={setRefs}
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        align={phoneCentered ? "start" : align}
        alignOffset={phoneCentered ? phoneOffset : alignOffset}
        data-mobile-sheet={mobileSheet ? "" : undefined}
        className={cn(
          "bg-popover text-popover-foreground data-[state=open]:animate-in motion-reduce:animate-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-[8rem] max-w-[calc(100vw-1rem)] origin-(--radix-dropdown-menu-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-md p-1 shadow-md",
          className,
          mobileSheet && MOBILE_SHEET_CLASS,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

function DropdownMenuGroup({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Group>) {
  return (
    <DropdownMenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
  );
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & {
  inset?: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "group data-[variant=destructive]:text-destructive data-[variant=destructive]:*:[svg]:!text-destructive [&_svg:not([class*='text-'])]:text-muted-foreground relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[inset]:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem>) {
  return (
    <DropdownMenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      className={cn(
        "origin-left transition-transform duration-150 ease-out data-[highlighted]:scale-[0.97] relative flex cursor-pointer items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      checked={checked}
      {...props}
    >
      <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <CheckIcon className="size-4" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  );
}

function DropdownMenuRadioGroup({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioGroup>) {
  return (
    <DropdownMenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  );
}

function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem>) {
  return (
    <DropdownMenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(
        "origin-left transition-transform duration-150 ease-out data-[highlighted]:scale-[0.97] relative flex cursor-pointer items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <CircleIcon className="size-2 fill-current" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  );
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Label> & {
  inset?: boolean;
}) {
  return (
    <DropdownMenuPrimitive.Label
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "px-2 py-1.5 text-sm font-medium data-[inset]:pl-8",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("bg-border -mx-1 my-1 h-px", className)}
      {...props}
    />
  );
}

function DropdownMenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "text-muted-foreground ml-auto text-xs tracking-widest",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuSub({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Sub>) {
  return <DropdownMenuPrimitive.Sub data-slot="dropdown-menu-sub" {...props} />;
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & {
  inset?: boolean;
}) {
  return (
    <DropdownMenuPrimitive.SubTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset}
      className={cn(
        /* Same row as DropdownMenuItem: icon + label with gap-2, 16px icons,
           and only the label scales on hover (via `group`), not the whole row. */
        "group relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[inset]:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto size-4" />
    </DropdownMenuPrimitive.SubTrigger>
  );
}

function DropdownMenuSubContent({
  className,
  sideOffset = 2,
  alignOffset = -4,
  /* Pages scroll inside .tf-page-scroll, not the window, so Radix counts the
     strip under that inner scrollbar as free room and let the flyout run
     over it. The wider right margin clears the scrollbar, so the flyout
     flips to the left of the menu instead of hugging the screen edge. */
  collisionPadding = { top: 8, bottom: 8, left: 8, right: 32 },
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubContent>) {
  /* Portalled so the parent menu's overflow / zoom transform can't clip or
     shift it; alignOffset lines its first item up with the trigger row. */
  return (
    <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.SubContent
      data-slot="dropdown-menu-sub-content"
      sideOffset={sideOffset}
      alignOffset={alignOffset}
      collisionPadding={collisionPadding}
      className={cn(
        "bg-popover text-popover-foreground data-[state=open]:animate-in motion-reduce:animate-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 z-50 min-w-[8rem] origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden rounded-md p-1 shadow-lg",
        className,
      )}
      {...props}
    />
    </DropdownMenuPrimitive.Portal>
  );
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  useIsPhone,
};
