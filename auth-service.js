const MassvisAuth = (() => {
  const config = window.MASSVIS_CONFIG ?? {};
  const enabled = Boolean(config.supabaseUrl && config.supabaseAnonKey);
  const sessionKey = "massvis-auth-session-v1";
  let session = loadSession();
  let profile = session?.profile ?? null;

  function authEndpoint(path) {
    return `${config.supabaseUrl.replace(/\/$/, "")}/auth/v1/${path}`;
  }

  function restEndpoint(path) {
    return `${config.supabaseUrl.replace(/\/$/, "")}/rest/v1/${path}`;
  }

  function loadSession() {
    try {
      return JSON.parse(localStorage.getItem(sessionKey) || "null");
    } catch {
      return null;
    }
  }

  function saveSession(nextSession) {
    session = nextSession;
    if (nextSession) localStorage.setItem(sessionKey, JSON.stringify(nextSession));
    else localStorage.removeItem(sessionKey);
  }

  function headers(token = config.supabaseAnonKey) {
    return {
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    };
  }

  async function authError(response, fallback) {
    let details = "";
    try {
      const body = await response.json();
      details = body.msg || body.message || body.error_description || body.error || "";
    } catch {
      details = "";
    }
    if (response.status === 429) {
      return new Error("Supabase stoppar tillfälligt inloggningsförsök på grund av rate limit. Vänta minst 60 sekunder och försök igen.");
    }
    if (details.toLowerCase().includes("invalid login credentials")) {
      return new Error("Fel e-post eller lösenord. Om du redan har skapat konto behöver du använda samma lösenord, eller radera/skapa om användaren i Supabase.");
    }
    return new Error(details ? `${fallback}: ${details}` : `${fallback} (${response.status}).`);
  }

  async function signUp(email, password) {
    if (!enabled) return false;
    const response = await fetch(authEndpoint("signup"), {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email, password })
    });
    if (!response.ok) throw await authError(response, "Kunde inte skapa konto");
    const authSession = await response.json();
    if (authSession.access_token) saveSession(authSession);
    return authSession;
  }

  async function signIn(email, password) {
    const response = await fetch(authEndpoint("token?grant_type=password"), {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email, password })
    });
    if (!response.ok) throw await authError(response, "Inloggningen misslyckades");
    const authSession = await response.json();
    saveSession(authSession);
    profile = await loadProfile();
    saveSession({ ...authSession, profile });
    return profile;
  }

  async function loadProfile() {
    if (!session?.access_token) return null;
    const userId = session.user?.id;
    if (!userId) return null;
    const response = await fetch(restEndpoint(`user_profiles?user_id=eq.${encodeURIComponent(userId)}&select=user_id,email,name,role`), {
      headers: headers(session.access_token)
    });
    if (!response.ok) throw await authError(response, "Kunde inte hämta behörighetsprofil");
    const rows = await response.json();
    const row = rows[0];
    if (!row) return null;
    profile = {
      id: row.user_id,
      email: row.email,
      name: row.name || row.email,
      role: row.role
    };
    saveSession({ ...session, profile });
    return profile;
  }

  async function refreshProfile() {
    if (!enabled || !session?.access_token) return null;
    try {
      return await loadProfile();
    } catch {
      signOut();
      return null;
    }
  }

  function currentUser() {
    return profile;
  }

  function accessToken() {
    return session?.access_token || "";
  }

  function signOut() {
    profile = null;
    saveSession(null);
  }

  return {
    enabled,
    signUp,
    signIn,
    refreshProfile,
    currentUser,
    accessToken,
    signOut
  };
})();

window.massvisAuth = MassvisAuth;
