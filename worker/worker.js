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

    const validPostRoutes = new Set(["/add-pony", "/edit-pony", "/delete-pony"]);
    if (request.method !== "POST" || !validPostRoutes.has(url.pathname)) {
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

    const github = {
      owner: env.GITHUB_OWNER || "TurtwigPlayz",
      repo: env.GITHUB_REPO || "Trixie-s-Org",
      branch: env.GITHUB_BRANCH || "main",
      token: env.GITHUB_TOKEN,
      dataPath: env.DATA_PATH || "ponies.json",
      assetDir: (env.ASSET_DIR || "assets").replace(/^\/+|\/+$/g, "")
    };

    try {
      if (url.pathname === "/add-pony") {
        return await addPony(body, github, cors);
      }

      if (url.pathname === "/edit-pony") {
        return await editPony(body, github, cors);
      }

      return await deletePony(body, github, cors);
    } catch (error) {
      if (error instanceof PublicError) {
        return json({ message: error.message }, error.status || 400, cors);
      }

      console.error(error);
      return json({ message: githubFriendlyError(error) }, 500, cors);
    }
  }
};

async function addPony(body, github, cors) {
  const pony = validateAndNormalizePony(body?.pony);
  const image = validateImage(body?.image);
  const slug = slugify(pony.name);
  if (!slug) throw new PublicError("The pony name cannot be converted into a valid ID.");

  const { dataFile, ponies } = await loadDatabase(github);

  const duplicate = ponies.find(existing =>
    String(existing.id || "").toLowerCase() === slug ||
    String(existing.name || "").trim().toLowerCase() === pony.name.toLowerCase()
  );
  if (duplicate) throw new PublicError(`A pony named ${pony.name} already exists.`);

  const extension = ALLOWED_IMAGE_TYPES.get(image.type);
  const imagePath = `${github.assetDir}/${slug}.${extension}`;

  await putGitHubFile({
    ...github,
    path: imagePath,
    message: `Add ${pony.name} image`,
    contentBase64: image.base64
  });

  const entry = buildEntry({ id: slug, imagePath, pony });
  ponies.push(entry);

  await saveDatabase(github, dataFile, ponies, `Add ${pony.name} to pony archive`);

  return json({ ok: true, action: "added", ponyName: pony.name, id: slug, pony: entry }, 201, cors);
}

async function editPony(body, github, cors) {
  const originalId = cleanId(body?.id);
  if (!originalId) throw new PublicError("Choose a pony to edit.");

  const pony = validateAndNormalizePony(body?.pony);
  const newImage = body?.image ? validateImage(body.image) : null;
  const { dataFile, ponies } = await loadDatabase(github);

  const index = ponies.findIndex(existing => String(existing.id || "").toLowerCase() === originalId.toLowerCase());
  if (index === -1) throw new PublicError("That pony no longer exists in the database.", 404);

  const existing = ponies[index];
  const duplicateName = ponies.find((candidate, candidateIndex) =>
    candidateIndex !== index &&
    String(candidate.name || "").trim().toLowerCase() === pony.name.toLowerCase()
  );
  if (duplicateName) throw new PublicError(`A pony named ${pony.name} already exists.`);

  let imagePath = String(existing.image || "").trim();
  let oldImageToDelete = null;

  if (newImage) {
    const extension = ALLOWED_IMAGE_TYPES.get(newImage.type);
    const targetPath = `${github.assetDir}/${existing.id}.${extension}`;
    const targetFile = await getGitHubFileOrNull({ ...github, path: targetPath });

    await putGitHubFile({
      ...github,
      path: targetPath,
      message: `Update ${pony.name} image`,
      contentBase64: newImage.base64,
      sha: targetFile?.sha
    });

    if (imagePath && imagePath !== targetPath) oldImageToDelete = imagePath;
    imagePath = targetPath;
  }

  if (!imagePath) throw new PublicError("The existing pony is missing an image. Upload a replacement image.");

  const entry = buildEntry({ id: existing.id, imagePath, pony });
  ponies[index] = entry;

  await saveDatabase(github, dataFile, ponies, `Update ${pony.name} in pony archive`);

  let warning = "";
  if (oldImageToDelete) {
    try {
      const oldFile = await getGitHubFileOrNull({ ...github, path: oldImageToDelete });
      if (oldFile) {
        await deleteGitHubFile({
          ...github,
          path: oldImageToDelete,
          sha: oldFile.sha,
          message: `Remove old ${pony.name} image`
        });
      }
    } catch (error) {
      console.error("Could not remove old pony image after edit:", error);
      warning = " The old image file could not be removed, but the pony data was updated successfully.";
    }
  }

  return json({
    ok: true,
    action: "edited",
    ponyName: pony.name,
    id: existing.id,
    pony: entry,
    warning
  }, 200, cors);
}

async function deletePony(body, github, cors) {
  const id = cleanId(body?.id);
  if (!id) throw new PublicError("Choose a pony to delete.");

  const { dataFile, ponies } = await loadDatabase(github);
  const index = ponies.findIndex(existing => String(existing.id || "").toLowerCase() === id.toLowerCase());
  if (index === -1) throw new PublicError("That pony no longer exists in the database.", 404);

  const [removed] = ponies.splice(index, 1);
  await saveDatabase(github, dataFile, ponies, `Delete ${removed.name} from pony archive`);

  let warning = "";
  const imagePath = String(removed.image || "").trim();
  if (imagePath) {
    try {
      const imageFile = await getGitHubFileOrNull({ ...github, path: imagePath });
      if (imageFile) {
        await deleteGitHubFile({
          ...github,
          path: imagePath,
          sha: imageFile.sha,
          message: `Delete ${removed.name} image`
        });
      }
    } catch (error) {
      console.error("Could not remove pony image after deletion:", error);
      warning = " The pony was removed from the database, but its old image file could not be deleted.";
    }
  }

  return json({
    ok: true,
    action: "deleted",
    ponyName: removed.name,
    id: removed.id,
    warning
  }, 200, cors);
}

function buildEntry({ id, imagePath, pony }) {
  return {
    id,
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
}

class PublicError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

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

  const glow = text(input.glow, "Glow color", 48);
  if (!isSafeColor(glow)) {
    throw new PublicError("Glow color must be a hex or rgb/rgba color.");
  }

  const uses = Number(input.active?.uses);
  const reload = Number(input.active?.reload);
  if (!Number.isInteger(uses) || uses < 0 || uses > 99) throw new PublicError("US / Uses must be a whole number from 0 to 99.");
  if (!Number.isInteger(reload) || reload < 0 || reload > 99) throw new PublicError("RL / Reload must be a whole number from 0 to 99.");

  const seasonRecords = input.seasons ?? [];
  if (!Array.isArray(seasonRecords) || seasonRecords.length > 50) {
    throw new PublicError("Season history must contain no more than 50 records.");
  }

  const seasons = seasonRecords.map((run, index) => {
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

  const estimatedBytes = Math.floor(base64.length * 0.75);
  if (estimatedBytes > MAX_IMAGE_BYTES + 16) throw new PublicError("Image must be 4 MB or smaller.");

  return { type, size, base64 };
}

function isSafeColor(value) {
  const color = String(value || "").trim();
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)) return true;

  const match = color.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i);
  if (!match) return false;
  const rgb = match.slice(1, 4).map(Number);
  if (rgb.some(channel => channel < 0 || channel > 255)) return false;
  if (match[4] !== undefined) {
    const alpha = Number(match[4]);
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return false;
  }
  return true;
}

function cleanId(value) {
  const id = String(value || "").trim();
  return /^[a-z0-9][a-z0-9-]{0,79}$/i.test(id) ? id : "";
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

async function loadDatabase(github) {
  const dataFile = await getGitHubFile({ ...github, path: github.dataPath });
  const ponies = JSON.parse(decodeBase64Utf8(dataFile.content));
  if (!Array.isArray(ponies)) throw new Error("ponies.json is not an array");
  return { dataFile, ponies };
}

async function saveDatabase(github, dataFile, ponies, message) {
  return putGitHubFile({
    ...github,
    path: github.dataPath,
    message,
    contentBase64: encodeBase64Utf8(JSON.stringify(ponies, null, 2) + "\n"),
    sha: dataFile.sha
  });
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

async function getGitHubFileOrNull(args) {
  const { owner, repo, path, branch, token } = args;
  const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeGitHubPath(path)}?ref=${encodeURIComponent(branch)}`, {
    headers: githubHeaders(token)
  });

  if (response.status === 404) return null;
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

async function deleteGitHubFile({ owner, repo, path, branch, token, message, sha }) {
  const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeGitHubPath(path)}`, {
    method: "DELETE",
    headers: githubHeaders(token),
    body: JSON.stringify({ message, sha, branch })
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`GitHub DELETE ${response.status}: ${detail.slice(0, 700)}`);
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
  if (text.includes("GitHub PUT 409") || text.includes("GitHub DELETE 409")) return "The database changed while this request was being processed. Please try again.";
  if (text.includes("GitHub PUT 422") || text.includes("GitHub DELETE 422")) return "GitHub rejected the update. Please refresh the admin page and try again.";
  if (text.includes("GitHub GET 401") || text.includes("GitHub PUT 401") || text.includes("GitHub DELETE 401")) return "The backend GitHub token is invalid.";
  if (text.includes("GitHub GET 403") || text.includes("GitHub PUT 403") || text.includes("GitHub DELETE 403")) return "The backend GitHub token does not have permission to write to this repository.";
  if (text.includes("GitHub GET 404")) return "The backend could not find the configured file in the repository.";
  return "The pony archive could not be updated because the backend encountered an error.";
}
