# SOMASRIABISHEK B — City of Code (Vercel + Supabase)

The V3 portfolio design and animated character artwork are retained. The backend now uses Vercel Functions and Supabase: portfolio JSON is stored in Postgres, images and resume uploads are stored in Storage, and admin sign-in is handled by Supabase Auth. There is no dependency on Vercel's temporary local disk. The existing character renders are animated 2.5D images, not true rotating 3D meshes.

## 1. Prepare Supabase (one time)

1. Open https://supabase.com/dashboard and create a **new, dedicated project** for this website.
2. In **SQL Editor**, create a new query. Open the included `supabase/setup.sql` file, copy its whole content into the editor, and click **Run**.
   - It creates the `portfolio_state` table with Row Level Security and grants only the server role access.
   - It creates the `portfolio-media` public-delivery bucket with an 8 MiB limit and JPEG, PNG, WebP and PDF file types.
   - Do not add public INSERT, UPDATE, or DELETE policies. Visitors only need to view the media. The server issues one-file signed upload URLs after admin authentication.
3. Open **Authentication → Users**. Add/create your admin user using your own email and a strong password. Confirm the user as needed so they can sign in with password. Copy that user's **UID** (UUID). Since this is a single-admin portfolio, no public sign-ups are needed; disable new-user sign-ups if you do not want them.
4. Open the project's **Settings → API Keys** (or the project's Connect dialog). Copy the project URL, the **publishable** key, and the **secret** key. Legacy anon/service_role keys work too.

Use the following environment variables. The secret key must remain private. Do not put it into frontend code, Git, chat, or a screenshot.

| Name | Value |
|---|---|
| SUPABASE_URL | Project URL: https://YOUR-PROJECT-REF.supabase.co |
| SUPABASE_PUBLISHABLE_KEY | Publishable or legacy anon key (not a secret key) |
| SUPABASE_SECRET_KEY | Secret or legacy service_role key (server only) |
| ADMIN_USER_ID | UID of the Supabase Auth admin user |

The app automatically creates the initial row from `data/seed.json` when first accessed. Existing content is not overwritten on subsequent deploys.

## 2. Deploy to Vercel

1. Extract this project's ZIP into a fresh folder. Keep all directories and files, including `api/`, `lib/`, `public/`, `data/seed.json`, `supabase/`, `package.json`, `package-lock.json` and `vercel.json`. Do NOT commit real .env files or node_modules.
2. Upload the extracted project to a private GitHub repository. `package.json` and `vercel.json` must be in the repo root (otherwise choose the correct root directory during import).
3. Open https://vercel.com/new and import that repository.
4. Framework Preset: **Other**. Node.js: **22.x**. Build Command: `npm run build`. Output Directory: `public`. Install Command: `npm ci` (or automatic). These settings are defined by the project/config, except install command which Vercel auto-detects.
5. In Vercel **Environment Variables**, add all four variables above for Production (and Preview if desired). Never prefix the secret key with PUBLIC or NEXT_PUBLIC.
6. Deploy. When the deployment is ready, open the Vercel URL. Open `/admin` on that same URL and sign in with the Supabase admin email and password.

Important: Vercel uses the functions in `api/`, not the local `server.js` process. Do not set a Start Command, HOST, PORT, DATA_DIR or ADMIN_PASSWORD in Vercel. It automatically serves the public directory and API routes.

## 3. Local development (optional)

Install Node.js 22 LTS (22.x), open the extracted project folder in VS Code and run:

```powershell
npm ci
Copy-Item .env.example .env.local
```

Edit `.env.local` with your **real** Supabase settings. Then:

```powershell
npm run dev
```

Open http://localhost:3000 and http://localhost:3000/admin. Without those variables, the public page shows bundled initial content, but admin edits are disabled. The local app and Vercel use the same cloud backend if configured with the same project. Changes will affect both (use a separate test project for isolated testing).

## Editing your site

- Sign in with your designated Supabase admin account. Only that exact user UUID can edit or authorize uploads, even if other users exist.
- Upload JPEG, PNG, WebP and PDF (maximum 8 MiB per file). Files go directly from your browser to Supabase using a short-lived signed upload URL, avoiding Vercel Function body limits. Click **Save website** after all uploads finish.
- Profile text, contact, scenes, projects, career, skills, certificates, theme, section text and resume are editable.
- Website visitors cannot access your full hidden phone field through the public API when phone display is disabled. However, the bundled resume PDF and any files uploaded to the public media bucket are public to anyone with the URL. Review them before deploying.
- You may need to sign in again when the Supabase access-token session expires. The access token is kept in an HttpOnly, SameSite cookie. Vercel enables Secure cookies.
- Back up the dashboard content using Export JSON and keep copies of uploaded media. The JSON contains paths, not the image/PDF bytes. In this new cloud version, importing a V3 backup that references locally uploaded files requires re-uploading those files to Supabase before saving.
- Old uploaded files are not automatically deleted (so references to them are not broken). Review unused files in Supabase Storage if you need to manage quotas.

## Verification and troubleshooting

```powershell
npm run check
npm run build
npm test
```

The tests run the real server route handlers against a mock cloud API adapter; they verify auth checks, access cookies, validation, signed-upload authorization, save/read behavior, phone masking, resume redirects, and persistence across a local server restart. Live Supabase credentials and a real Vercel deployment are needed to verify the actual network upload and deployment.

- If public content never reflects edits: confirm `/api/content` is returning HTTP 200, check the Supabase table and your Vercel environment variables, then redeploy after environment changes. The static seed is a visual fallback if the API is unavailable.
- If admin sign-in fails: confirm Supabase's user is email-confirmed, and the UID in Vercel matches exactly. Do not use the older local generated password.
- If an upload fails: verify the `portfolio-media` bucket exists, is public for delivery, and allows the MIME types and 8 MiB files.
- Free hosting is subject to Vercel and Supabase plan limits, quotas, and inactivity rules; monitor each dashboard. Do not deploy a public site with a production database key in frontend code.

Bundled fonts retain their licenses under public/assets/fonts/.
