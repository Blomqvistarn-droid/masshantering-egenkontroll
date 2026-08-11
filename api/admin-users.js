const allowedRoles = new Set(["transportor", "lasbehorig", "anlaggningsansvarig"]);

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return req.body ? JSON.parse(req.body) : {};

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

async function readSupabaseError(response, fallback) {
  try {
    const body = await response.json();
    return body.msg || body.message || body.error_description || body.error || fallback;
  } catch {
    return fallback;
  }
}

function authHeaders(key, token = key) {
  return {
    apikey: key,
    Authorization: `Bearer ${token}`
  };
}

function serverConfig() {
  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const verificationKey = process.env.SUPABASE_ANON_KEY || serviceRoleKey;

  if (!supabaseUrl || !serviceRoleKey) {
    throw httpError(500, "Servern saknar SUPABASE_URL eller SUPABASE_SERVICE_ROLE_KEY.");
  }

  return { supabaseUrl, serviceRoleKey, verificationKey };
}

async function requireManager(req, config) {
  const bearer = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) throw httpError(401, "Inloggning saknas.");

  const currentUserResponse = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
    headers: authHeaders(config.verificationKey, bearer)
  });

  if (!currentUserResponse.ok) {
    throw httpError(401, "Inloggningen kunde inte verifieras.");
  }

  const currentUser = await currentUserResponse.json();
  const profileResponse = await fetch(`${config.supabaseUrl}/rest/v1/user_profiles?user_id=eq.${encodeURIComponent(currentUser.id)}&select=role`, {
    headers: authHeaders(config.serviceRoleKey)
  });

  if (!profileResponse.ok) {
    const message = await readSupabaseError(profileResponse, "Kunde inte kontrollera behörighet.");
    throw httpError(500, message);
  }

  const profiles = await profileResponse.json();
  if (profiles[0]?.role !== "anlaggningsansvarig") {
    throw httpError(403, "Du saknar behörighet att hantera användare.");
  }

  return currentUser;
}

async function listUsers(config, currentUser) {
  const response = await fetch(`${config.supabaseUrl}/rest/v1/user_profiles?select=user_id,email,name,role,created_at,updated_at&order=name.asc`, {
    headers: authHeaders(config.serviceRoleKey)
  });

  if (!response.ok) {
    const message = await readSupabaseError(response, "Kunde inte hämta användare.");
    throw httpError(500, message);
  }

  const users = await response.json();
  return { users, currentUserId: currentUser.id };
}

async function createUser(req, config) {
  const body = await readJson(req);
  const email = String(body.email || "").trim().toLowerCase();
  const name = String(body.name || "").trim();
  const role = String(body.role || "").trim();
  const password = String(body.temporaryPassword || body.password || "");

  if (!email || !email.includes("@")) throw httpError(400, "Ange en giltig e-postadress.");
  if (!name) throw httpError(400, "Ange namn.");
  if (!allowedRoles.has(role)) throw httpError(400, "Rollen är inte tillåten.");
  if (password.length < 5) throw httpError(400, "Det tillfälliga lösenordet måste vara minst 5 tecken.");

  const createResponse = await fetch(`${config.supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      ...authHeaders(config.serviceRoleKey),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { name }
    })
  });

  if (!createResponse.ok) {
    const message = await readSupabaseError(createResponse, "Kunde inte skapa användaren.");
    throw httpError(createResponse.status, message);
  }

  const created = await createResponse.json();
  const user = created.user || created;
  if (!user.id) {
    throw httpError(502, "Supabase skapade användaren men returnerade inget användar-id.");
  }

  const profileUpsertResponse = await fetch(`${config.supabaseUrl}/rest/v1/user_profiles?on_conflict=user_id`, {
    method: "POST",
    headers: {
      ...authHeaders(config.serviceRoleKey),
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=representation"
    },
    body: JSON.stringify([{ user_id: user.id, email, name, role }])
  });

  if (!profileUpsertResponse.ok) {
    const message = await readSupabaseError(profileUpsertResponse, "Användaren skapades, men rollen kunde inte sparas.");
    throw httpError(502, message);
  }

  return { id: user.id, email, name, role };
}

async function updateUserRole(req, config, currentUser) {
  const body = await readJson(req);
  const userId = String(body.userId || "").trim();
  const role = String(body.role || "").trim();

  if (!userId) throw httpError(400, "Användar-id saknas.");
  if (!allowedRoles.has(role)) throw httpError(400, "Rollen är inte tillåten.");
  if (userId === currentUser.id && role !== "anlaggningsansvarig") {
    throw httpError(400, "Du kan inte ändra bort din egen anläggningsansvarig-roll.");
  }

  const response = await fetch(`${config.supabaseUrl}/rest/v1/user_profiles?user_id=eq.${encodeURIComponent(userId)}`, {
    method: "PATCH",
    headers: {
      ...authHeaders(config.serviceRoleKey),
      "Content-Type": "application/json",
      Prefer: "return=representation"
    },
    body: JSON.stringify({ role, updated_at: new Date().toISOString() })
  });

  if (!response.ok) {
    const message = await readSupabaseError(response, "Kunde inte uppdatera rollen.");
    throw httpError(response.status, message);
  }

  const updated = await response.json();
  if (!updated.length) throw httpError(404, "Användaren hittades inte.");
  return updated[0];
}

async function deleteUser(req, config, currentUser) {
  const body = await readJson(req);
  const userId = String(body.userId || "").trim();

  if (!userId) throw httpError(400, "Användar-id saknas.");
  if (userId === currentUser.id) {
    throw httpError(400, "Du kan inte ta bort användaren du själv är inloggad med.");
  }

  const response = await fetch(`${config.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers: authHeaders(config.serviceRoleKey)
  });

  if (!response.ok) {
    const message = await readSupabaseError(response, "Kunde inte ta bort användaren.");
    throw httpError(response.status, message);
  }

  return { userId };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  try {
    const config = serverConfig();
    const currentUser = await requireManager(req, config);

    if (req.method === "GET") {
      return json(res, 200, await listUsers(config, currentUser));
    }

    if (req.method === "POST") {
      const user = await createUser(req, config);
      return json(res, 201, { ...user, user });
    }

    if (req.method === "PATCH") {
      return json(res, 200, { user: await updateUserRole(req, config, currentUser) });
    }

    if (req.method === "DELETE") {
      return json(res, 200, await deleteUser(req, config, currentUser));
    }

    return json(res, 405, { error: "Metoden stöds inte." });
  } catch (error) {
    return json(res, error.status || 500, { error: error.message || "Ett oväntat fel uppstod." });
  }
};
