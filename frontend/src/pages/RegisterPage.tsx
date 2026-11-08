import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthCard } from "../components/AuthCard";
import { TextField } from "../components/TextField";

interface FieldErrors {
  username?: string;
  email?: string;
  password?: string;
  confirm?: string;
  terms?: string;
}

export function validateRegistration(values: {
  username: string;
  email: string;
  password: string;
  confirm: string;
  terms: boolean;
}): FieldErrors {
  const errors: FieldErrors = {};
  if (values.username.trim().length < 3) errors.username = "Name must be at least 3 characters long";
  if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) errors.email = "Invalid email address";
  if (values.password.length < 6) errors.password = "Password must be at least 6 characters long";
  if (values.confirm !== values.password) errors.confirm = "Passwords do not match";
  if (!values.terms) errors.terms = "You must agree to the Terms of Service";
  return errors;
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const errors = validateRegistration({ username, email, password, confirm, terms });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setError(null);
    setSubmitting(true);
    try {
      await register(username.trim(), email.trim(), password);
      navigate("/", { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      title="Create account"
      subtitle="Join your team on Synchro."
      error={error}
      submitLabel="Create account"
      submitting={submitting}
      onSubmit={submit}
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <TextField
        label="Name"
        autoComplete="username"
        placeholder="Your name"
        value={username}
        error={fieldErrors.username}
        onChange={(e) => setUsername(e.target.value)}
      />
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@team.com"
        value={email}
        error={fieldErrors.email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        value={password}
        error={fieldErrors.password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <TextField
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        value={confirm}
        error={fieldErrors.confirm}
        onChange={(e) => setConfirm(e.target.value)}
      />
      <div>
        <label className="checkbox">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          I agree to the Terms of Service
        </label>
        {fieldErrors.terms && <p className="field-error">{fieldErrors.terms}</p>}
      </div>
    </AuthCard>
  );
}
