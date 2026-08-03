# Railway + Netlify deployment

## 1. GitHub

Push the complete project to GitHub. Do not upload `node_modules`, `.env`, or a local database file.

## 2. Railway backend

1. Railway → **New Project** → **Deploy from GitHub repo**.
2. Select this repository.
3. Backend service → **Settings** → **Root Directory** → set `/backend`.
4. Project canvas → **New** → **Database** → **Add PostgreSQL**.
5. Backend service → **Variables** and add:

```env
DATABASE_URL=${{Postgres.DATABASE_URL}}
JWT_SECRET=replace-with-a-long-random-secret
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace-with-a-strong-password
PGSSL=false
FRONTEND_URL=
OPENAI_API_KEY=
```

Use Railway variable autocomplete for `Postgres.DATABASE_URL`; the service name may differ.
`OPENAI_API_KEY` is optional and only needed for automatic Writing grading.

6. Backend service → **Settings** → **Networking** → **Generate Domain**.
7. Open `https://YOUR-RAILWAY-DOMAIN/api/health`. It must return JSON with `"status":"ok"`.

The first backend start automatically creates PostgreSQL tables, the default admin, and Mock Tests 1 and 2.

## 3. Netlify frontend

1. Netlify → **Add new site** → **Import an existing project**.
2. Select the same GitHub repository.
3. Keep the repository root as the base. `netlify.toml` supplies:
   - Build command: `cd frontend && npm install && npm run build`
   - Publish directory: `frontend/dist`
4. Site configuration → **Environment variables** → add:

```env
VITE_API_URL=https://YOUR-RAILWAY-DOMAIN
```

Do not add `/api` and do not add a trailing slash.

5. Trigger a new Netlify deploy.
6. Copy the final Netlify URL, for example `https://your-site.netlify.app`.

## 4. Connect CORS

Return to Railway → backend service → Variables:

```env
FRONTEND_URL=https://your-site.netlify.app
```

Redeploy the backend. If a custom domain is also used, separate both allowed URLs with a comma:

```env
FRONTEND_URL=https://your-site.netlify.app,https://ielts.example.com
```

## Admin login

Use the `ADMIN_USERNAME` and `ADMIN_PASSWORD` values configured before the first backend deployment. If they are omitted, the local fallback is `admin` / `admin123`; do not use that fallback in production.
