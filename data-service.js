const MassvisDataStore = (() => {
  const config = window.MASSVIS_CONFIG ?? {};
  const stateId = config.stateId || "massvis-pilot";
  const enabled = Boolean(config.supabaseUrl && config.supabaseAnonKey);
  let saveTimer = 0;
  let lastError = "";
  let lastUpdatedAt = "";

  function endpoint(path) {
    return `${config.supabaseUrl.replace(/\/$/, "")}/rest/v1/${path}`;
  }

  function headers(extra = {}) {
    const token = window.massvisAuth?.accessToken() || config.supabaseAnonKey;
    return {
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...extra
    };
  }

  async function loadRecord() {
    if (!enabled) return null;
    const response = await fetch(endpoint(`app_state?id=eq.${encodeURIComponent(stateId)}&select=data,updated_at`), {
      headers: headers()
    });
    if (!response.ok) throw new Error(`Supabase load failed: ${response.status}`);
    const rows = await response.json();
    if (rows[0]?.updated_at) lastUpdatedAt = rows[0].updated_at;
    return rows[0] ?? null;
  }

  async function load() {
    const record = await loadRecord();
    return record?.data ?? null;
  }

  async function getUpdatedAt() {
    if (!enabled) return "";
    const response = await fetch(endpoint(`app_state?id=eq.${encodeURIComponent(stateId)}&select=updated_at`), {
      headers: headers()
    });
    if (!response.ok) throw new Error(`Supabase metadata failed: ${response.status}`);
    const rows = await response.json();
    return rows[0]?.updated_at ?? "";
  }

  async function saveNow(state) {
    if (!enabled) return;
    const updatedAt = new Date().toISOString();
    const response = await fetch(endpoint("app_state?on_conflict=id"), {
      method: "POST",
      headers: headers({ Prefer: "resolution=merge-duplicates,return=representation" }),
      body: JSON.stringify({
        id: stateId,
        data: state,
        updated_at: updatedAt
      })
    });
    if (!response.ok) throw new Error(`Supabase save failed: ${response.status}`);
    const rows = await response.json();
    lastUpdatedAt = rows[0]?.updated_at ?? updatedAt;
  }

  function save(state) {
    if (!enabled) return;
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveNow(state).catch((error) => {
        lastError = error.message;
        console.warn(error);
      });
    }, 350);
  }

  return {
    enabled,
    stateId,
    get lastUpdatedAt() {
      return lastUpdatedAt;
    },
    get lastError() {
      return lastError;
    },
    load,
    loadRecord,
    getUpdatedAt,
    save,
    saveNow
  };
})();

window.massvisDataStore = MassvisDataStore;
