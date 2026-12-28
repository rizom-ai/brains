/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import {
  AlertDialog as AlertDialogPrimitive,
  Dialog as DialogPrimitive,
  DropdownMenu as DropdownMenuPrimitive,
  Select as SelectPrimitive,
  Tabs as TabsPrimitive,
} from "radix-ui";
import {
  Fragment,
  useSyncExternalStore,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { Button } from "./controls";
import { interactiveStyles as styles } from "./interactive.styles";

function classes(...values: Array<string | undefined>): string | undefined {
  const value = values.filter(Boolean).join(" ");
  return value || undefined;
}

export function Dialog(
  props: ComponentProps<typeof DialogPrimitive.Root>,
): ReactElement {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

export function DialogTrigger(
  props: ComponentProps<typeof DialogPrimitive.Trigger>,
): ReactElement {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

export function DialogPortal(
  props: ComponentProps<typeof DialogPrimitive.Portal>,
): ReactElement {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

export function DialogClose(
  props: ComponentProps<typeof DialogPrimitive.Close>,
): ReactElement {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

export function DialogOverlay({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>): ReactElement {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={classes(stylex.props(styles.overlay).className, className)}
      {...props}
    />
  );
}

export function DialogContent({
  className,
  fullScreen,
  children,
  showCloseButton = true,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean | undefined;
  /** Fill the viewport instead of floating or docking to its bottom. */
  fullScreen?: boolean | undefined;
}): ReactElement {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={classes(
          stylex.props(fullScreen ? styles.fullScreen : styles.dialog)
            .className,
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className={stylex.props(styles.close).className}
            aria-label="Close"
          >
            ×
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

export function DialogHeader({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="dialog-header"
      className={classes(
        stylex.props(styles.dialogHeader).className,
        className,
      )}
      {...props}
    />
  );
}

export function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: ComponentProps<"div"> & {
  showCloseButton?: boolean | undefined;
}): ReactElement {
  return (
    <div
      data-slot="dialog-footer"
      className={classes(
        stylex.props(styles.dialogFooter).className,
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

export function DialogTitle({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>): ReactElement {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={classes(stylex.props(styles.dialogTitle).className, className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>): ReactElement {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={classes(
        stylex.props(styles.dialogDescription).className,
        className,
      )}
      {...props}
    />
  );
}

export interface ConfirmDialogProps {
  mark: string;
  title: string;
  titleId: string;
  children: ReactNode;
  cancelLabel: string;
  /** Null retires a spent confirmation, leaving only the return action. */
  confirmLabel: string | null;
  pending?: boolean | undefined;
  sectionClassName?: string | undefined;
  confirmVariant?: "primary" | "danger" | undefined;
  confirmClassName?: string | undefined;
  /** Shared sizing for the two actions, regardless of their variants. */
  actionStyle?: stylex.StyleXStyles;
  /** The caller owns outside-dismiss policy; pending confirmations cannot dismiss. */
  dismissOnOutside?: boolean | undefined;
  onCancel: () => void;
  onConfirm: () => void;
}

function subscribeToClient(): () => void {
  return (): void => {};
}
function clientSnapshot(): boolean {
  return true;
}
function serverSnapshot(): boolean {
  return false;
}

export function ConfirmDialog(props: ConfirmDialogProps): ReactElement {
  const pending = props.pending === true;
  // Keep useful SSR markup, then move the live modal outside containing blocks.
  const client = useSyncExternalStore(
    subscribeToClient,
    clientSnapshot,
    serverSnapshot,
  );
  const Surface = client ? AlertDialogPrimitive.Portal : Fragment;
  return (
    <AlertDialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) props.onCancel();
      }}
    >
      <Surface {...(client ? { container: document.body } : {})}>
        <AlertDialogPrimitive.Overlay
          className={stylex.props(styles.overlay).className}
          onPointerDown={
            props.dismissOnOutside && !pending ? props.onCancel : undefined
          }
        />
        <AlertDialogPrimitive.Content
          className={classes(
            stylex.props(styles.dialog).className,
            "delete-modal",
            props.sectionClassName,
          )}
          aria-labelledby={props.titleId}
        >
          <span className={stylex.props(styles.mark).className} aria-hidden>
            {props.mark}
          </span>
          <AlertDialogPrimitive.Title
            id={props.titleId}
            className={stylex.props(styles.dialogTitle).className}
          >
            {props.title}
          </AlertDialogPrimitive.Title>
          <AlertDialogPrimitive.Description asChild>
            <div>{props.children}</div>
          </AlertDialogPrimitive.Description>
          <div className={stylex.props(styles.dialogFooter).className}>
            <AlertDialogPrimitive.Cancel asChild>
              <Button
                type="button"
                variant="outline"
                xstyle={props.actionStyle}
                disabled={pending}
              >
                {props.cancelLabel}
              </Button>
            </AlertDialogPrimitive.Cancel>
            {props.confirmLabel !== null && (
              <Button
                type="button"
                variant={props.confirmVariant ?? "primary"}
                className={props.confirmClassName}
                xstyle={props.actionStyle}
                disabled={pending}
                onClick={props.onConfirm}
              >
                {props.confirmLabel}
              </Button>
            )}
          </div>
        </AlertDialogPrimitive.Content>
      </Surface>
    </AlertDialogPrimitive.Root>
  );
}

export function DisclosureSheet(props: {
  title: string;
  triggerLabel: ReactNode;
  triggerVariant?: "outline" | "link" | "primary" | undefined;
  defaultOpen?: boolean | undefined;
  /** Open or not as the caller says, who then follows `onOpenChange`. */
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  children: ReactNode;
  className?: string | undefined;
}): ReactElement {
  return (
    <Dialog
      {...(props.open !== undefined ? { open: props.open } : {})}
      {...(props.defaultOpen ? { defaultOpen: true } : {})}
      {...(props.onOpenChange ? { onOpenChange: props.onOpenChange } : {})}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={props.triggerVariant ?? "outline"}
          xstyle={styles.disclosureTrigger}
          className={props.className}
        >
          {props.triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent aria-label={props.title} aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
        </DialogHeader>
        {props.children}
      </DialogContent>
    </Dialog>
  );
}

export function Tabs(
  props: ComponentProps<typeof TabsPrimitive.Root>,
): ReactElement {
  return <TabsPrimitive.Root data-slot="tabs" {...props} />;
}

export function TabsList({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.List>): ReactElement {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={classes(stylex.props(styles.tabsList).className, className)}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Trigger>): ReactElement {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={classes(stylex.props(styles.tabsTrigger).className, className)}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Content>): ReactElement {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={classes(stylex.props(styles.tabsPanel).className, className)}
      {...props}
    />
  );
}

export interface AppTabDefinition {
  value: string;
  label: ReactNode;
  count?: number | undefined;
  content: ReactNode;
}

export function AppTabs(props: {
  label: string;
  value: string;
  tabs: readonly AppTabDefinition[];
  onValueChange: (value: string) => void;
}): ReactElement {
  return (
    <TabsPrimitive.Root value={props.value} onValueChange={props.onValueChange}>
      <TabsPrimitive.List
        aria-label={props.label}
        className={stylex.props(styles.tabsList).className}
      >
        {props.tabs.map((tab) => (
          <TabsPrimitive.Trigger
            key={tab.value}
            value={tab.value}
            className={stylex.props(styles.tabsTrigger).className}
          >
            {tab.label}
            {tab.count !== undefined ? ` (${tab.count})` : ""}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {props.tabs.map((tab) => (
        <TabsPrimitive.Content
          key={tab.value}
          value={tab.value}
          className={stylex.props(styles.tabsPanel).className}
        >
          {tab.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}

export function DropdownMenu(
  props: ComponentProps<typeof DropdownMenuPrimitive.Root>,
): ReactElement {
  return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}
export function DropdownMenuPortal(
  props: ComponentProps<typeof DropdownMenuPrimitive.Portal>,
): ReactElement {
  return (
    <DropdownMenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />
  );
}
export function DropdownMenuTrigger(
  props: ComponentProps<typeof DropdownMenuPrimitive.Trigger>,
): ReactElement {
  return (
    <DropdownMenuPrimitive.Trigger
      data-slot="dropdown-menu-trigger"
      {...props}
    />
  );
}
export function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Content>): ReactElement {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        className={classes(stylex.props(styles.popup).className, className)}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}
export function DropdownMenuGroup(
  props: ComponentProps<typeof DropdownMenuPrimitive.Group>,
): ReactElement {
  return (
    <DropdownMenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
  );
}
export function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Item> & {
  inset?: boolean | undefined;
  variant?: "default" | "destructive" | undefined;
}): ReactElement {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset === true ? true : undefined}
      data-variant={variant}
      className={classes(
        stylex.props(
          styles.menuItem,
          inset && styles.menuInset,
          variant === "destructive" && styles.menuDanger,
        ).className,
        className,
      )}
      {...props}
    />
  );
}
export function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem>): ReactElement {
  return (
    <DropdownMenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      className={classes(
        stylex.props(styles.menuItem, styles.menuInset).className,
        className,
      )}
      {...(checked === undefined ? {} : { checked })}
      {...props}
    >
      <span className={stylex.props(styles.menuIndicator).className}>
        <DropdownMenuPrimitive.ItemIndicator>
          ✓
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  );
}
export function DropdownMenuRadioGroup(
  props: ComponentProps<typeof DropdownMenuPrimitive.RadioGroup>,
): ReactElement {
  return (
    <DropdownMenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  );
}
export function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.RadioItem>): ReactElement {
  return (
    <DropdownMenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={classes(
        stylex.props(styles.menuItem, styles.menuInset).className,
        className,
      )}
      {...props}
    >
      <span className={stylex.props(styles.menuIndicator).className}>
        <DropdownMenuPrimitive.ItemIndicator>
          •
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  );
}
export function DropdownMenuLabel({
  className,
  inset,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Label> & {
  inset?: boolean | undefined;
}): ReactElement {
  return (
    <DropdownMenuPrimitive.Label
      data-slot="dropdown-menu-label"
      className={classes(
        stylex.props(styles.menuLabel, inset && styles.menuInset).className,
        className,
      )}
      {...props}
    />
  );
}
export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Separator>): ReactElement {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={classes(
        stylex.props(styles.menuSeparator).className,
        className,
      )}
      {...props}
    />
  );
}
export function DropdownMenuShortcut({
  className,
  ...props
}: ComponentProps<"span">): ReactElement {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={classes(
        stylex.props(styles.menuShortcut).className,
        className,
      )}
      {...props}
    />
  );
}
export function DropdownMenuSub(
  props: ComponentProps<typeof DropdownMenuPrimitive.Sub>,
): ReactElement {
  return <DropdownMenuPrimitive.Sub data-slot="dropdown-menu-sub" {...props} />;
}
export function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & {
  inset?: boolean | undefined;
}): ReactElement {
  return (
    <DropdownMenuPrimitive.SubTrigger
      data-slot="dropdown-menu-sub-trigger"
      className={classes(
        stylex.props(styles.menuItem, inset && styles.menuInset).className,
        className,
      )}
      {...props}
    >
      {children}
      <span aria-hidden>›</span>
    </DropdownMenuPrimitive.SubTrigger>
  );
}
export function DropdownMenuSubContent({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.SubContent>): ReactElement {
  return (
    <DropdownMenuPrimitive.SubContent
      data-slot="dropdown-menu-sub-content"
      className={classes(stylex.props(styles.popup).className, className)}
      {...props}
    />
  );
}

export function Select(
  props: ComponentProps<typeof SelectPrimitive.Root>,
): ReactElement {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}
export function SelectGroup(
  props: ComponentProps<typeof SelectPrimitive.Group>,
): ReactElement {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}
export function SelectValue(
  props: ComponentProps<typeof SelectPrimitive.Value>,
): ReactElement {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}
export function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: "sm" | "default" | undefined;
}): ReactElement {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={classes(
        stylex.props(styles.selectTrigger, size === "sm" && styles.selectSm)
          .className,
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon aria-hidden>⌄</SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}
export function SelectContent({
  className,
  children,
  position = "item-aligned",
  align = "center",
  ...props
}: ComponentProps<typeof SelectPrimitive.Content>): ReactElement {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        position={position}
        align={align}
        className={classes(
          stylex.props(styles.popup, styles.selectContent).className,
          className,
        )}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={stylex.props(styles.selectViewport).className}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}
export function SelectLabel({
  className,
  ...props
}: ComponentProps<typeof SelectPrimitive.Label>): ReactElement {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={classes(stylex.props(styles.menuLabel).className, className)}
      {...props}
    />
  );
}
export function SelectItem({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Item>): ReactElement {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={classes(
        stylex.props(styles.menuItem, styles.selectItem).className,
        className,
      )}
      {...props}
    >
      <span className={stylex.props(styles.menuIndicator).className}>
        <SelectPrimitive.ItemIndicator>✓</SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}
export function SelectSeparator({
  className,
  ...props
}: ComponentProps<typeof SelectPrimitive.Separator>): ReactElement {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={classes(
        stylex.props(styles.menuSeparator).className,
        className,
      )}
      {...props}
    />
  );
}
export function SelectScrollUpButton({
  className,
  ...props
}: ComponentProps<typeof SelectPrimitive.ScrollUpButton>): ReactElement {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={classes(
        stylex.props(styles.scrollButton).className,
        className,
      )}
      {...props}
    >
      ↑
    </SelectPrimitive.ScrollUpButton>
  );
}
export function SelectScrollDownButton({
  className,
  ...props
}: ComponentProps<typeof SelectPrimitive.ScrollDownButton>): ReactElement {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={classes(
        stylex.props(styles.scrollButton).className,
        className,
      )}
      {...props}
    >
      ↓
    </SelectPrimitive.ScrollDownButton>
  );
}
