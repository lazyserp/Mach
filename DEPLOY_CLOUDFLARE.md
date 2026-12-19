# Deploying Mach AI via the Cloudflare Dashboard UI (Workers + Containers + D1)

This deploys your entire app on Cloudflare under **one URL** — no local Docker or CLI deploys required:

- **Frontend (`frontend/dist`)** — Served from Cloudflare's edge via Workers Static Assets.
- **Backend (`backend/`)** — FastAPI + Gemini Live WebSockets running in a **Cloudflare Container** (built automatically from `backend/Dockerfile`, scales to zero after 10 min idle).
- **Database** — **Cloudflare D1** (persistent SQLite, \$0 extra).
- **Proctor Media Storage** — **Cloudflare R2** (persistent JPEG camera snapshots, zero egress fees).

---

## Before you start

1. Upgrade your Cloudflare account to the **Workers Paid plan (\$5/month)** (Dashboard → **Workers & Pages → Plans**).
2. Push this repo (`d:\Mach`) to **GitHub** or **GitLab**.

---

## Step 1: Create the D1 Database (Cloudflare UI)

1. In the **Cloudflare Dashboard**, go to **Storage & Databases → D1 SQL Database**.
2. Click **Create Database**.
3. Name it `mach-db` and click **Create**.
4. Open `mach-db` and copy its **Database ID** (UUID).
5. Also copy your **Account ID** from the right sidebar of the Dashboard home (or from the URL: `dash.cloudflare.com/<ACCOUNT_ID>/...`).

*(You don't need to create tables manually — FastAPI runs `init_db()` automatically on startup.)*

---

## Step 2: Create a Cloudflare API Token for D1 (Cloudflare UI)

1. Click your profile icon (top right) → **My Profile → API Tokens → Create Token**.
2. Click **Create Custom Token**:
   - **Token name:** `mach-d1-access`
   - **Permissions:** `Account` → `D1` → `Edit`
   - **Account Resources:** Include → your account
3. Click **Continue to summary → Create Token**, and copy the token.

---

## Step 3: Connect your Git repo & Deploy (Cloudflare UI)

1. Go to **Compute (Workers) → Workers & Pages → Create**.
2. Under **Workers**, click **Import a repository** (connect **GitHub** or **GitLab** and select your repo).
3. Fill in the build settings:
   - **Project / Worker name:** `mach-ai`
   - **Root directory:** `/cloudflare`
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
4. Click **Save and Deploy** (the first build builds `frontend/dist`, builds `backend/Dockerfile` in Cloudflare's cloud, and deploys both).

---

## Step 4: Add Secrets in the Cloudflare UI

1. Open your newly created **`mach-ai`** Worker → **Settings → Variables and Secrets**.
2. Click **Add** for each of the following (choose **Type: Secret** for all of them):
   - `GEMINI_API_KEY` — your Google Gemini API key
   - `JWT_SECRET` — any long random string (e.g., 32+ random characters)
   - `CLOUDFLARE_ACCOUNT_ID` — your Account ID from Step 1
   - `CLOUDFLARE_D1_DATABASE_ID` — your `mach-db` Database ID from Step 1
   - `CLOUDFLARE_API_TOKEN` — your D1 API Token from Step 2
   - *(Recommended for persistent proctor snapshots)* Create an R2 bucket (`mach-proctor-media`) in **Storage & Databases → R2 Object Storage → Manage R2 API Tokens → Create API Token (Object Read & Write)**, then add:
     - `CLOUDFLARE_R2_BUCKET` — e.g. `mach-proctor-media`
     - `CLOUDFLARE_R2_ACCESS_KEY_ID` — R2 S3 Access Key ID
     - `CLOUDFLARE_R2_SECRET_ACCESS_KEY` — R2 S3 Secret Access Key
   - *(Optional)* `GEMINI_PLANNER_MODEL`, `GEMINI_LIVE_MODEL`, `GEMINI_DECISION_MODEL`, `GEMINI_EVIDENCE_MODEL` if you want to override the defaults.
3. Click **Deploy** to apply the secrets.

---

## Step 5: Verify

1. Wait ~1–2 minutes after the first deploy for Cloudflare to finish provisioning the container image.
2. Open `https://mach-ai.<your-subdomain>.workers.dev/health` — you should see `{"status":"ok", ...}`.
3. Open `https://mach-ai.<your-subdomain>.workers.dev` to use the app.
4. Every future `git push` to your main branch automatically rebuilds and redeploys everything.

---

## Creating your first Recruiter account

Candidates can register directly in the app UI (`/register`). To create a recruiter account in your production D1 database, either:
- Run `create_recruiter.py` once from `d:\Mach\backend` with your D1 env vars set, **or**
- Register a normal account in the app UI, then in **Cloudflare Dashboard → D1 → `mach-db` → Console**, run:
  ```sql
  UPDATE users SET role = 'recruiter', company_name = 'Your Company' WHERE email = 'you@example.com';
  ```
