import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { AppHeader } from "../components/AppHeader";
import { NotFoundPanel } from "../components/NotFoundPanel";

export function NotFoundPage() {
  const { status } = useAuth();
  if (status === "loading") return null;
  const signedIn = status === "authenticated";

  return (
    <div className="app">
      {signedIn ? (
        <AppHeader />
      ) : (
        <header className="app-header">
          <Link to="/" className="brand">
            <span className="brand-mark">S</span>
            <span className="brand-name">Synchro</span>
          </Link>
        </header>
      )}
      <main className="board-main">
        <NotFoundPanel
          title="Page not found"
          text="The page you are looking for does not exist or has moved."
          actionLabel={signedIn ? "Back to your boards" : "Go to sign in"}
          to={signedIn ? "/" : "/login"}
        />
      </main>
    </div>
  );
}
