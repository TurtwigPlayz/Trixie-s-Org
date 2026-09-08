# Edit + Delete Pony Admin Upgrade

This upgrade adds **Edit Selected**, **Add New Pony**, and **Delete Selected** controls to the existing admin page.

## Files to replace in GitHub

Replace these three files in the root of your `Trixie-s-Org` repository:

- `admin.html`
- `admin.js`
- `style.css`

Do **not** replace your current `ponies.json`, `admin-config.js`, or `assets/` folder with older copies. Your live database and current Worker URL should stay exactly as they are.

## Cloudflare Worker update

Open the existing `trixie-org-admin` Worker, choose **Edit code**, replace its current code with the new:

- `worker/worker.js`

Then deploy it.

You do not need new secrets. Keep the same:

- `ADMIN_PASSWORD`
- `GITHUB_TOKEN`

The same GitHub token permission (`Contents: Read and write`) supports add, edit, and delete.

## What changes

The admin page now loads the current public `ponies.json` and shows an Existing Pony selector.

- **Edit Selected** loads all of the pony's current fields and season history into the form.
- When editing, uploading a new image is optional. If no image is chosen, the current image is kept.
- A pony's `id` stays stable when its display name is edited.
- **Delete Selected** requires the admin password and asks the admin to type the pony's exact name before deletion.
- Delete removes the pony from `ponies.json` and then removes its image file from GitHub.

The Worker adds two authenticated endpoints:

- `POST /edit-pony`
- `POST /delete-pony`

The existing `POST /add-pony` and `GET /health` continue to work.

## After uploading

1. Commit the three GitHub file replacements.
2. Deploy the new Worker code.
3. Wait for GitHub Pages to finish its deployment.
4. Hard-refresh `admin.html` with `Ctrl + Shift + R`.
5. Select a pony from **Manage Existing Pony** and test **Edit Selected** first.

