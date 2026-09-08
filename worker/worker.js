const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_STATUSES = new Set(["Active", "Eliminated", "Not In Season"]);
const ALLOWED_IMAGE_TYPES = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"]
]);

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.ALLOWED_ORIGIN || "https://turtwigplayz.github.io";
    const cors = corsHeaders(origin, allowedOrigin);

    if (request.method === "OPTIONS") {
      if (!isAllowedOrigin(origin, allowedOrigin)) {
        return json({ message: "Origin not allowed." }, 403, cors);
      }
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true }, 200, cors);
    }

    if (url.pathname !== "/add-pony" || request.method !== "POST") {
      return json({ message: "Not found." }, 404, cors);
    }

    if (!isAllowedOrigin(origin, allowedOrigin)) {
      return json({ message: "Origin not allowed." }, 403, cors);
    }

    if (!env.ADMIN_PASSWORD || !env.GITHUB_TOKEN) {
      return json({ message: "Server configuration is incomplete." }, 500, cors);
    }

    const suppliedPassword = request.headers.get("X-Admin-Password") || "";
    if (!(await secretEquals(suppliedPassword, env.ADMIN_PASSWORD))) {
      await delay(350);
      return json({ message: "Incorrect password." }, 401, cors);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ message: "Invalid JSON request." }, 400, cors);
    }

    try {
      const pony = validateAndNormalizePony(body?.pony);
      const image = validateImage(body?.image);
      const slug = slugify(pony.name);
      if (!slug) throw new PublicError("The pony name cannot be converted into a valid ID.");

      const owner = env.GITHUB_OWNER || "TurtwigPlayz";
      const repo = env.GITHUB_REPO || "Trixie-s-Org";
      const branch = env.GITHUB_BRANCH || "main";
      const dataPath = env.DATA_PATH || "ponies.json";
      const assetDir = (env.ASSET_DIR || "assets").replace(/^\/+|\/+$/g, "");

      const dataFile = await getGitHubFile({ owner, repo, path: dataPath, branch, token: env.GITHUB_TOKEN });
      const ponies = JSON.parse(decodeBase64Utf8(dataFile.content));
      if (!Array.isArray(ponies)) throw new Error("ponies.json is not an array");

      const duplicate = ponies.find(existing =>
        String(existing.id || "").toLowerCase() === slug ||
        String(existing.name || "").trim().toLowerCase() === pony.name.toLowerCase()
      );
      if (duplicate) throw new PublicError(`A pony named ${pony.name} already exists.`);

      const extension = ALLOWED_IMAGE_TYPES.get(image.type);
      const imagePath = `${assetDir}/${slug}.${extension}`;

      // Upload the image first. If a file with the same slug already exists, GitHub rejects the create.
      await putGitHubFile({
        owner,
        repo,
        path: imagePath,
        branch,
        token: env.GITHUB_TOKEN,
        message: `Add ${pony.name} image`,
        contentBase64: image.base64
      });

      const entry = {
        id: slug,
        name: pony.name,
        shortName: pony.shortName,
        image: imagePath,
        status: pony.status,
        glow: pony.glow,
        class: pony.class,
        active: pony.active.extra
          ? { ...pony.active }
          : Object.fromEntries(Object.entries(pony.active).filter(([key]) => key !== "extra")),
        passive: pony.passive,
        seasons: pony.seasons
      };

      ponies.push(entry);

      await putGitHubFile({
        owner,
        repo,
        path: dataPath,
        branch,
        token: env.GITHUB_TOKEN,
        message: `Add ${pony.name} to pony archive`,
        contentBase64: encodeBase64Utf8(JSON.stringify(ponies, null, 2) + "\n"),
        sha: dataFile.sha
      });

      return json({ ok: true, ponyName: pony.name, id: slug }, 201, cors);
    } catch (error) {
      if (error instanceof PublicError) {
        return json({ message: error.message }, 400, cors);
      }

      console.error(error);
      const message = githubFriendlyError(error);
      return json({ message }, 500, cors);
    }
  }
};

class PublicError extends Error {}

function validateAndNormalizePony(input) {
  if (!input || typeof input !== "object") throw new PublicError("Pony data is missing.");

  const text = (value, label, max = 5000, required = true) => {
    const result = String(value ?? "").trim();
    if (required && !result) throw new PublicError(`${label} is required.`);
    if (result.length > max) throw new PublicError(`${label} is too long.`);
    return result;
  };

  const name = text(input.name, "Pony name", 80);
  const shortName = text(input.shortName || name, "Short name", 80);
  const status = text(input.status, "Status", 40);
  if (!ALLOWED_STATUSES.has(status)) throw new PublicError("Invalid pony status.");

  const glow = text(input.glow, "Glow color", 20);
  if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(glow)) {
    throw new PublicError("Glow color must be a hex color such as #b894ff.");
  }

  const uses = Number(input.active?.uses);
  const reload = Number(input.active?.reload);
  if (!Number.isInteger(uses) || uses < 0 || uses > 99) throw new PublicError("US / Uses must be a whole number from 0 to 99.");
  if (!Number.isInteger(reload) || reload < 0 || reload > 99) throw new PublicError("RL / Reload must be a whole number from 0 to 99.");

  if (!Array.isArray(input.seasons) || input.seasons.length < 1 || input.seasons.length > 50) {
    throw new PublicError("Add at least one season record.");
  }

  const seasons = input.seasons.map((run, index) => {
    const season = Number(run?.season);
    if (!Number.isInteger(season) || season < 1 || season > 999) {
      throw new PublicError(`Season row ${index + 1} has an invalid season number.`);
    }

    return {
      season,
      player: text(run?.player, `Season ${season} player`, 100),
      placement: text(run?.placement, `Season ${season} placement`, 50)
    };
  });

  return {
    name,
    shortName,
    status,
    glow,
    class: text(input.class, "Class", 100),
    active: {
      name: text(input.active?.name, "Active ability name", 120),
      description: text(input.active?.description, "Active description"),
      activation: text(input.active?.activation, "AT / Activation", 160),
      useTiming: text(input.active?.useTiming, "UT / Use Timing", 200),
      uses,
      reload,
      extra: text(input.active?.extra, "Extra rule", 500, false)
    },
    passive: {
      name: text(input.passive?.name, "Passive ability name", 120),
      description: text(input.passive?.description, "Passive description")
    },
    seasons
  };
}

function validateImage(input) {
  if (!input || typeof input !== "object") throw new PublicError("Pony image is missing.");
  const type = String(input.type || "");
  if (!ALLOWED_IMAGE_TYPES.has(type)) throw new PublicError("Image must be PNG, JPG, or WebP.");

  const size = Number(input.size);
  if (!Number.isFinite(size) || size <= 0 || size > MAX_IMAGE_BYTES) {
    throw new PublicError("Image must be 4 MB or smaller.");
  }

  const base64 = String(input.base64 || "").replace(/\s/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new PublicError("Image data is invalid.");

  // Base64 length is roughly 4/3 of the underlying byte length.
  const estimatedBytes = Math.floor(base64.length * 0.75);
  if (estimatedBytes > MAX_IMAGE_BYTES + 16) throw new PublicError("Image must be 4 MB or smaller.");

  return { type, size, base64 };
}

function slugify(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

async function getGitHubFile({ owner, repo, path, branch, token }) {
  const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeGitHubPath(path)}?ref=${encodeURIComponent(branch)}`, {
    headers: githubHeaders(token)
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`GitHub GET ${response.status}: ${detail.slice(0, 500)}`);
  }

  return response.json();
}

async function putGitHubFile({ owner, repo, path, branch, token, message, contentBase64, sha }) {
  const payload = { message, content: contentBase64, branch };
  if (sha) payload.sha = sha;

  const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeGitHubPath(path)}`, {
    method: "PUT",
    headers: githubHeaders(token),
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`GitHub PUT ${response.status}: ${detail.slice(0, 700)}`);
  }

  return response.json();
}

function githubHeaders(token) {
  return {
    "Authorization": `Bearer ${token}`,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "trixie-org-admin-worker",
    "Content-Type": "application/json"
  };
}

function encodeGitHubPath(path) {
  return String(path).split("/").map(encodeURIComponent).join("/");
}

function decodeBase64Utf8(base64) {
  const cleaned = String(base64).replace(/\s/g, "");
  const binary = atob(cleaned);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function secretEquals(a, b) {
  const encoder = new TextEncoder();
  const [aHash, bHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(String(a))),
    crypto.subtle.digest("SHA-256", encoder.encode(String(b)))
  ]);
  const x = new Uint8Array(aHash);
  const y = new Uint8Array(bHash);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.min(x.length, y.length); i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function isAllowedOrigin(origin, allowedOrigin) {
  if (!origin) return false;
  return origin === allowedOrigin;
}

function corsHeaders(origin, allowedOrigin) {
  const allowed = isAllowedOrigin(origin, allowedOrigin) ? origin : allowedOrigin;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type, X-Admin-Password",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
    "Cache-Control": "no-store"
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" }
  });
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function githubFriendlyError(error) {
  const text = String(error?.message || "");
  if (text.includes("GitHub PUT 409")) return "The database changed while this pony was being added. Please submit again.";
  if (text.includes("GitHub PUT 422")) return "GitHub rejected the update. The pony image or file name may already exist.";
  if (text.includes("GitHub GET 401") || text.includes("GitHub PUT 401")) return "The backend GitHub token is invalid.";
  if (text.includes("GitHub GET 403") || text.includes("GitHub PUT 403")) return "The backend GitHub token does not have permission to write to this repository.";
  if (text.includes("GitHub GET 404")) return "The backend could not find ponies.json in the configured repository.";
  return "The pony could not be published because the backend encountered an error.";
}
