import { Link } from "react-router-dom";

interface NotFoundPanelProps {
  title: string;
  text: string;
  actionLabel: string;
  to: string;
}

export function NotFoundPanel({ title, text, actionLabel, to }: NotFoundPanelProps) {
  return (
    <section className="notfound" aria-labelledby="notfound-title">
      <span className="notfound-code">404</span>
      <h1 id="notfound-title" className="notfound-title">
        {title}
      </h1>
      <p className="muted">{text}</p>
      <Link className="button" to={to}>
        {actionLabel}
      </Link>
    </section>
  );
}
