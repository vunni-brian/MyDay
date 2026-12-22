import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogTitle } from './dialog';
import { Sheet, SheetContent, SheetTitle } from './sheet';

export function EmptyState({
  icon,
  title,
  hint,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-cream-300 bg-white/50 px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center border border-line bg-sage-50 text-sage-500">
        {icon}
      </div>
      <p className="text-sm font-medium text-charcoal-800">{title}</p>
      {hint && <p className="mt-1 max-w-xs text-xs text-charcoal-400">{hint}</p>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="animate-fade-up bottom-0 left-0 right-0 top-auto block max-h-[90vh] w-full max-w-md translate-x-0 translate-y-0 overflow-y-auto rounded-t-2xl bg-white p-6 sm:bottom-auto sm:left-[50%] sm:right-auto sm:top-[50%] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl"
      >
        <div className="mb-5 flex items-center justify-between">
          <DialogTitle className="font-display text-base uppercase tracking-tight text-charcoal-900">{title}</DialogTitle>
          <DialogClose asChild>
            <button
              className="p-1.5 text-charcoal-400 transition-colors hover:bg-cream-200 hover:text-charcoal-900"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </DialogClose>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function SegTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="flex gap-1 border border-charcoal-900 bg-raised p-1" role="tablist" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-w-0 flex-1 truncate px-2 py-1.5 text-sm font-semibold transition-colors ${
            value === o.value ? 'bg-primary text-primary-foreground' : 'text-charcoal-400 hover:text-charcoal-900'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        className="animate-fade-up mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white px-5 pb-6 pt-2.5"
      >
        <div className="mx-auto mb-3 h-1 w-10 bg-charcoal-300" aria-hidden />
        <div className="mb-4">
          <SheetTitle className="font-display text-base uppercase tracking-tight text-charcoal-900">{title}</SheetTitle>
        </div>
        {children}
      </SheetContent>
    </Sheet>
  );
}

export function PageLoader() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-sage-200 border-t-sage-600" />
    </div>
  );
}
