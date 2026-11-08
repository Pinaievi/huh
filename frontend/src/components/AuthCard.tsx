import type { FormEvent, ReactNode } from "react";

interface AuthCardProps {
  title: string;
  subtitle: string;
  error: string | null;
  submitLabel: string;
  submitting: boolean;
  onSubmit(): void;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthCard({
  title,
  subtitle,
  error,
  submitLabel,
  submitting,
  onSubmit,
  children,
  footer,
}: AuthCardProps) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <main className="page-center">
      <form className="card" onSubmit={handleSubmit} noValidate>
        <div>
          <h2>{title}</h2>
          <p className="subtitle">{subtitle}</p>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {children}

        <button className="button" type="submit" disabled={submitting}>
          {submitting ? "Please wait…" : submitLabel}
        </button>

        <p className="switch-link">{footer}</p>
      </form>
    </main>
  );
}
