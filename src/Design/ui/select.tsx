import { cn } from "@/lib/utils";
import * as React from "react";

type Ctx = {
  value?: string;
  setValue: (v: string) => void;
  open: boolean;
  setOpen: (o: boolean) => void;
};
const SelectCtx = React.createContext<Ctx | null>(null);

export function Select({
  value,
  onValueChange,
  children,
}: {
  value?: string;
  onValueChange?: (v: string) => void;
  children: React.ReactNode;
}) {
  const [internal, setInternal] = React.useState<string | undefined>(value);
  const [open, setOpen] = React.useState(false);
  const controlled = value !== undefined;
  const current = controlled ? value : internal;

  const setValue = (v: string) => {
    if (!controlled) setInternal(v);
    onValueChange?.(v);
  };

  return (
    <SelectCtx.Provider value={{ value: current, setValue, open, setOpen }}>
      {children}
    </SelectCtx.Provider>
  );
}

export function SelectTrigger({
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const ctx = React.useContext(SelectCtx)!;
  return (
    <button
      type="button"
      onClick={() => ctx.setOpen(!ctx.open)}
      className={cn(
        "inline-flex h-8 w-[180px] items-center justify-between rounded-md border border-neutral-300 bg-white px-3 text-sm",
        className
      )}
      {...props}
    >
      {children}
      <svg className="ml-2 h-4 w-4 opacity-60" viewBox="0 0 24 24">
        <path d="M7 10l5 5 5-5" fill="currentColor" />
      </svg>
    </button>
  );
}

export function SelectValue({ placeholder }: { placeholder?: string }) {
  const ctx = React.useContext(SelectCtx)!;
  return <span>{ctx.value ?? placeholder ?? "Select"}</span>;
}

export function SelectContent({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const ctx = React.useContext(SelectCtx)!;
  if (!ctx.open) return null;
  return (
    <div className={cn("mt-2 w-[180px] rounded-md border bg-white p-1 shadow-md", className)}>
      {children}
    </div>
  );
}

export function SelectItem({ value, children }: { value: string; children: React.ReactNode }) {
  const ctx = React.useContext(SelectCtx)!;
  const selected = ctx.value === value;
  return (
    <div
      role="option"
      aria-selected={selected}
      onClick={() => {
        ctx.setValue(value);
        ctx.setOpen(false);
      }}
      className={cn(
        "cursor-pointer rounded-sm px-2 py-1 text-sm hover:bg-neutral-100",
        selected && "bg-neutral-100 font-medium"
      )}
    >
      {children}
    </div>
  );
}
