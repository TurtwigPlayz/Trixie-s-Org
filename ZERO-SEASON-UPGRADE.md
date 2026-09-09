# Zero-Season Pony Upgrade

This patch allows a pony to have **no season history at all**.

## Replace on GitHub

Replace these files in the root of your repository:

- `admin.html`
- `admin.js`

Do not replace `ponies.json`, `admin-config.js`, `script.js`, or your `assets/` folder.

## Update the Cloudflare Worker

Open your existing `trixie-org-admin` Worker and replace its code with:

- `worker/worker.js`

Then deploy it. Your existing `ADMIN_PASSWORD` and `GITHUB_TOKEN` secrets stay unchanged.

## New behavior

- New ponies start with an empty Season History section.
- The admin can click **+ Add Season** only when a season record is needed.
- The last remaining season row can be removed.
- Existing ponies with `"seasons": []` can be loaded and edited without a fake season row appearing.
- The Worker now accepts `"seasons": []`.
- The public site already handles an empty season list by showing **No recorded seasons** and excluding that pony from the average-placement leaderboard until it has a completed run.
