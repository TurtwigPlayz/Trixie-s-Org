# Password-Protected Pony Submissions — Setup

This version replaces `pony-data.js` with `ponies.json` and adds a public `admin.html` form. The password and GitHub token **must never be stored in the GitHub Pages files**. They live as secrets in the Cloudflare Worker.

## What changed

- `ponies.json` — the pony database. The public archive loads this file automatically.
- `admin.html` + `admin.js` — password-protected submission UI.
- `admin-config.js` — contains only the public Worker URL.
- `worker/worker.js` — backend that checks the password, uploads the pony image, and commits the new pony to GitHub.
- `worker/wrangler.toml` — Worker configuration for the current repository (`TurtwigPlayz/Trixie-s-Org`).
- Season filter buttons on the main archive are generated automatically from the data, so future seasons appear without editing `index.html`.

## 1. Push the website files first

Copy the files in this ZIP into the existing GitHub repository and commit them. You can remove the old `pony-data.js`; it is no longer used.

Do **not** put any password or GitHub token in `admin-config.js`, `admin.js`, or any other public website file.

## 2. Create a fine-grained GitHub token

Create a fine-grained personal access token from a GitHub account that has write access to `TurtwigPlayz/Trixie-s-Org`.

Limit it to this repository and give it:

- **Contents: Read and write**

That is enough for the Worker to create an image file and update `ponies.json`.

If `main` is protected against direct writes, either allow the token/account to write to it or change the backend later to create pull requests instead.

## 3. Deploy the Cloudflare Worker

Create a Cloudflare Worker and use the contents of `worker/worker.js` as its code. The included `worker/wrangler.toml` already has the repository values:

- `GITHUB_OWNER = "TurtwigPlayz"`
- `GITHUB_REPO = "Trixie-s-Org"`
- `GITHUB_BRANCH = "main"`
- `DATA_PATH = "ponies.json"`
- `ASSET_DIR = "assets"`
- `ALLOWED_ORIGIN = "https://turtwigplayz.github.io"`

The `Origin` header contains only the domain, not `/Trixie-s-Org`, so `https://turtwigplayz.github.io` is the correct value for the normal GitHub Pages project URL.

### Required Worker secrets

Create these as **secrets**, not normal public variables:

- `ADMIN_PASSWORD` — the shared password you want contributors to use.
- `GITHUB_TOKEN` — the fine-grained GitHub token from Step 2.

Never paste either secret into the GitHub repository.

## 4. Connect the admin page to the Worker

After Cloudflare gives you a Worker URL, open `admin-config.js` and replace:

```js
apiUrl: "PASTE_YOUR_CLOUDFLARE_WORKER_URL_HERE"
```

with your actual Worker origin, for example:

```js
apiUrl: "https://trixie-org-admin.example.workers.dev"
```

This URL is public and safe to commit. The secrets remain inside Cloudflare.

## 5. Use it

Go to:

`https://turtwigplayz.github.io/Trixie-s-Org/admin.html`

Fill out the pony, upload the image, enter the shared password, and submit.

The Worker will:

1. Check the password.
2. Read the latest `ponies.json` from GitHub.
3. Reject duplicate pony names/IDs.
4. Upload the pony image into `assets/`.
5. Append the pony to `ponies.json`.
6. Commit both changes to `main`.
7. GitHub Pages will redeploy from the new commit.

## Security notes

- The password is **not** security if placed in client-side JavaScript. This version does not do that.
- The GitHub token exists only as a Worker secret.
- The Worker only accepts requests from the configured GitHub Pages origin.
- The backend validates status, field lengths, image type/size, season data, and glow colors.
- The main website escapes pony text before placing it into HTML to reduce injection risk.
- A shared password can still be shared or brute-forced. Use a long password. For a larger public community, individual accounts or Discord OAuth would be stronger than one shared secret.
