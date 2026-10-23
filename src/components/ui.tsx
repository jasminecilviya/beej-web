import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

// ---------------------------------------------------------------- Button

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "ghost" | "danger";
  size?: "sm" | "md";
  block?: boolean;
  busy?: boolean;
  children: ReactNode;
};

export function Button({
  variant = "default",
  size = "md",
  block,
  busy,
  children,
  className,
  disabled,
  ...rest
}: ButtonProps) {
  const classes = [
    "btn",
    variant !== "default" && `btn--${variant}`,
    size === "sm" && "btn--sm",
    block && "btn--block",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button className={classes} disabled={disabled || busy} aria-busy={busy} {...rest}>
      {busy ? <span className="spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ Chip

export function Chip({
  tone = "neutral",
  mono,
  children,
}: {
  tone?: "neutral" | "accent" | "warn" | "danger";
  mono?: boolean;
  children: ReactNode;
}) {
  const classes = ["chip", tone !== "neutral" && `chip--${tone}`, mono && "chip--mono"]
    .filter(Boolean)
    .join(" ");
  return <span className={classes}>{children}</span>;
}

// ----------------------------------------------------------------- Field

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && !error ? <span className="field__hint">{hint}</span> : null}
      {error ? <span className="field__error">{error}</span> : null}
    </div>
  );
}

// --------------------------------------------------------------- Segmented

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Meter

export function Meter({
  label,
  value,
  max = 100,
  verdict,
  valueText,
}: {
  label: string;
  value: number;
  max?: number;
  verdict?: "strong" | "fair" | "weak";
  valueText?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="meter">
      <div className="meter__top">
        <span className="meter__label">{label}</span>
        <span className="meter__value">{valueText ?? `${Math.round(value)}%`}</span>
      </div>
      <div
        className="meter__track"
        role="meter"
        aria-label={label}
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="meter__fill" data-verdict={verdict} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------- Dial

export function Dial({ pct, value, unit }: { pct: number; value: string; unit: string }) {
  return (
    <div className="dial" style={{ "--pct": Math.max(0, Math.min(100, pct)) } as CSSProperties}>
      <div className="dial__inner">
        <div className="dial__num">{value}</div>
        <div className="dial__unit">{unit}</div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Stat

export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="stat">
      <span className="stat__value">{value}</span>
      <span className="stat__label">{label}</span>
    </div>
  );
}

// ---------------------------------------------------------------- Notice

export function Notice({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "warn" | "danger" | "accent";
  children: ReactNode;
}) {
  return (
    <div className={`notice${tone !== "neutral" ? ` notice--${tone}` : ""}`} role="status">
      {children}
    </div>
  );
}
