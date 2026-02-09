# 2026githubApp – Frontend Demo

Landing page with a single CTA that opens the GitHub App install page.

## Run locally

```bash
npm run dev
```

Then open the URL shown (e.g. http://localhost:5173).

## Build

```bash
npm run build
```

Output is in `dist/`. Deploy that folder to any static host.

## Callback page (skip ngrok warning)

`public/github-callback.html` is used as the **GitHub App Callback URL** so the redirect does not hit the ngrok warning page:

1. Deploy the frontend to a host that is **not** ngrok (e.g. Vercel, Netlify, GitHub Pages, or your platform). The page will be at `https://your-domain/github-callback.html`.
2. Edit `public/github-callback.html` and set `BACKEND_URL` to your backend (ngrok URL or real API domain). Change it when your ngrok URL changes.
3. In GitHub App settings, set **Callback URL** to `https://your-deployed-domain/github-callback.html`.

When GitHub redirects after install, the user lands on this page; the page fetches your backend with `Ngrok-Skip-Browser-Warning`, so the request reaches your server and the installation is linked.
