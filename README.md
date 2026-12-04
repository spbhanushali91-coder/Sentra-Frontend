# Sentra frontend (React + Vite)

## Run
    npm install
    npm run dev        # opens http://localhost:5173

Requires Node.js 18+.

## Flow
1. Choose role (Student / Staff / Administrator)
2. Sign in, or "New user? Sign up" first (students and staff only)
3. Role-based screens: report, my reports, track, awareness hub, admin dashboard

Demo accounts (password `demo1234`): student@campus.edu, staff@campus.edu, admin@campus.edu.
Data lives in the browser (localStorage). Clear it from DevTools > Application to reset.

## Theme
Standard blue theme with a Light/Dark switch (top right). The choice is saved in localStorage.
Colours are CSS variables at the top of `src/styles.css` (`:root` for light, `:root[data-theme="dark"]` for dark).

## Connecting your backend
All data access is in `src/api.js`. Replace each function with a call to your Express API
(`/api/auth/register`, `/api/auth/login`, `/api/incidents`), store the JWT, and send it in an
`Authorization: Bearer <token>` header. The server must also enforce roles and must never return
`reporter` to admins for anonymous reports.

## Structure
    src/App.jsx          role -> auth -> app shell
    src/api.js           mock data layer
    src/pages/           RoleSelect, Auth, Report, MyReports, Track, Hub, Admin
    src/components/      Badge
    src/styles.css       all styling
