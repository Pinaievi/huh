import { toneStyle } from "../lib/tone";

const COLUMNS = [
  {
    name: "Backlog",
    tone: "#8aa4ff",
    cards: [
      { title: "Rate limiting for the public API", who: "C", tone: "#5ee6a8" },
      { title: "Write onboarding emails", who: "A", tone: "#8aa4ff" },
      { title: "Audit colour contrast", who: null, tone: "" },
    ],
  },
  {
    name: "In progress",
    tone: "#08f0ff",
    cards: [
      { title: "Telegram notifications for sprint results", who: "B", tone: "#ffc857" },
      { title: "Board settings screen", who: "A", tone: "#8aa4ff" },
    ],
  },
  {
    name: "Done",
    tone: "#5ee6a8",
    cards: [
      { title: "Login and registration pages", who: "A", tone: "#8aa4ff" },
      { title: "Project structure and dev stack", who: "C", tone: "#5ee6a8" },
    ],
  },
];

const SEGMENTS = 20;
const FILLED = 6;

export function BoardPreview() {
  return (
    <aside className="auth-aside" aria-hidden="true">
      <p className="auth-pitch">
        Plan sprints and move work across <span className="pitch-accent">one board</span>
      </p>

      <div className="preview">
        <div className="preview-bar">
          <span className="preview-name">Team project</span>
          <span className="preview-meta mono">Sprint 3 · 5 of 29 h</span>
          <span className="progress-bar">
            {Array.from({ length: SEGMENTS }, (_, index) => (
              <span key={index} className={index < FILLED ? "filled" : undefined} />
            ))}
          </span>
        </div>

        <div className="preview-columns">
          {COLUMNS.map((column) => (
            <div key={column.name} className="preview-column" style={toneStyle(column.tone)}>
              <div className="preview-column-head">
                <span className="preview-column-name">
                  <span className="column-dot" />
                  {column.name}
                </span>
                <span className="mono">{column.cards.length}</span>
              </div>
              {column.cards.map((card) => (
                <div key={card.title} className="preview-card">
                  <span>{card.title}</span>
                  {card.who && (
                    <span className="avatar" style={toneStyle(card.tone)}>
                      {card.who}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
