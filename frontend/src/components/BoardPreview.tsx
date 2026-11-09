const COLUMNS = [
  {
    name: "Backlog",
    cards: [
      { title: "Rate limiting for the public API", who: "C" },
      { title: "Write onboarding emails", who: "A" },
      { title: "Audit colour contrast", who: null },
    ],
  },
  {
    name: "In progress",
    cards: [
      { title: "Telegram notifications for sprint results", who: "B" },
      { title: "Board settings screen", who: "A" },
    ],
  },
  {
    name: "Done",
    cards: [
      { title: "Login and registration pages", who: "A" },
      { title: "Project structure and dev stack", who: "C" },
    ],
  },
];

const SEGMENTS = 20;
const FILLED = 6;

export function BoardPreview() {
  return (
    <aside className="auth-aside" aria-hidden="true">
      <p className="auth-pitch">Plan sprints and move work across one board</p>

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
            <div key={column.name} className="preview-column">
              <div className="preview-column-head">
                <span>{column.name}</span>
                <span className="mono">{column.cards.length}</span>
              </div>
              {column.cards.map((card) => (
                <div key={card.title} className="preview-card">
                  <span>{card.title}</span>
                  {card.who && <span className="avatar">{card.who}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
