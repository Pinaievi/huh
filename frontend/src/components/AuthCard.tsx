import type { FormEvent, ReactNode } from "react";
import { BoardPreview } from "./BoardPreview";

interface AuthCardProps {
  title: string;
  subtitle: string;
  error: string | null;
  notice?: string | null;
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
  notice,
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
    <main className="auth-page">
      <div className="auth-main">
        <div className="brand">
          <span className="brand-mark">S</span>
          <span className="brand-name">Synchro</span>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div>
            <h1 className="auth-title">{title}</h1>
            <p className="subtitle">{subtitle}</p>
          </div>

          {notice && !error && (
            <p className="form-notice" role="status">
              {notice}
            </p>
          )}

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
      </div>

      <BoardPreview />
    </main>
  );
}
