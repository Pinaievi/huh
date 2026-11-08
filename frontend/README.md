# Frontend

React + TypeScript + Vite.

```
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build
npm test           # unit tests (vitest)
```

In development Vite proxies `/api` to the backend (`http://localhost:3000` by default,
override with `BACKEND_URL`). The browser only talks to `localhost:5173`, so the backend
needs no CORS setup and its httpOnly auth cookies work as same-site cookies.

```
design/          original mockups (reference only, not part of the app)
src/
├── api/         requests to the backend (client.ts adds cookies, error messages, refresh retry)
├── auth/        AuthContext (who is signed in) and route guards
├── components/  reusable pieces: TextField, AuthCard
├── pages/       one file per screen: LoginPage, RegisterPage, HomePage
└── styles/      tokens.css (colors, fonts) and global.css
```
