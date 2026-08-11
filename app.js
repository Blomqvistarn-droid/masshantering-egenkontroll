const storageKey = "masskontroll-state-v3";
const userStorageKey = "masskontroll-demo-user-v1";
const today = new Date();
today.setHours(12, 0, 0, 0);

const materials = [
  ["Jord", "ton"], ["Lera", "ton"], ["Sopsand", "ton"], ["Sand", "ton"],
  ["Strid sand", "ton"], ["Bakbar sand", "ton"], ["Grus 2-4", "ton"],
  ["Grus 4-8", "ton"], ["Stenkross", "ton"], ["Makadam", "ton"],
  ["Singel", "ton"], ["Smågatsten", "ton"], ["Storgatsten", "ton"],
  ["Matjord", "ton"], ["Asfalt", "ton"], ["Kantsten", "meter"],
  ["Trädgårdsplattor", "styck"]
].map(([name, unit]) => ({ name, unit }));

const wasteCodes = {
  "17 01 01": "Betong",
  "17 01 02": "Tegel",
  "17 02 01": "Trä",
  "17 03 02": "Asfalt utan farliga ämnen",
  "17 04 02": "Aluminium",
  "17 04 05": "Järn och stål",
  "17 05 04": "Jord och sten utan farliga ämnen",
  "20 02 01": "Biologiskt nedbrytbart avfall",
  "20 02 02": "Jord och sten från trädgård och park"
};

const codeMaterials = {
  "17 01 01": ["Betong"],
  "17 01 02": ["Tegel"],
  "17 02 01": ["Trä"],
  "17 03 02": ["Asfalt"],
  "17 04 02": ["Aluminium"],
  "17 04 05": ["Järn och stål"],
  "17 05 04": ["Jord", "Lera", "Sopsand", "Grus 2-4", "Grus 4-8", "Stenkross", "Sand"],
  "20 02 01": ["Komposterbart avfall"],
  "20 02 02": ["Jord", "Matjord", "Trädgårdsjord"]
};

const earthMassCodes = new Set(["17 05 04", "20 02 02"]);
const controlSamplingCodes = new Set(["17 03 02"]);
const earthMassMaterials = new Set(["Jord", "Lera", "Sopsand", "Sand", "Grus 2-4", "Grus 4-8", "Stenkross", "Matjord", "Trädgårdsjord"]);

const defaultPeople = [
  { name: "Agnetha", role: "Övergripande anläggningsansvarig" },
  { name: "Gatuchefen", role: "Anläggningsansvarig enligt anmälan" },
  { name: "Kerstin", role: "Delegerat ansvar kompost" },
  { name: "Anders", role: "Delegerat ansvar gungsand" },
  { name: "Peter", role: "Delegerat ansvar jord och byggavfall" },
  { name: "Henrik", role: "Arbetsledare" }
];

const defaultCarriers = ["Inloggad förare", "Kommuntransport", "Upphandlad entreprenör"];

const initialState = {
  sites: [
    {
      id: "gamla-cirkus",
      name: "Gamla Cirkus",
      permitResponsible: "Agnetha",
      limits: {
        "17 01 01": 20, "17 01 02": 20, "17 02 01": 10,
        "17 04 02": 5, "17 04 05": 5, "17 05 04": 4000,
        "20 02 01": 50, "20 02 02": 50
      },
      sharedLimits: [{ codes: ["20 02 01", "20 02 02"], limit: 50 }],
      responsibilityDelegations: [
        { name: "Kerstin", label: "Komposterbart material", wasteCodes: ["20 02 01"], materials: ["Komposterbart avfall"] },
        { name: "Anders", label: "Gungsand och trädgårdsjord", wasteCodes: ["20 02 02"], materials: ["Sand", "Matjord", "Trädgårdsjord"] },
        { name: "Peter", label: "Jord och byggavfall", wasteCodes: ["17 05 04", "17 01 01", "17 01 02"] }
      ]
    },
    {
      id: "nya-cirkus",
      name: "Nya Cirkus",
      permitResponsible: "Agnetha",
      limits: { "17 05 04": 4000, "17 03 02": 4000 },
      sharedLimits: [],
      responsibilityDelegations: [
        { name: "Peter", label: "Jord, sten och asfalt", wasteCodes: ["17 05 04", "17 03 02"] }
      ]
    }
  ],
  people: defaultPeople,
  carriers: defaultCarriers,
  receipts: [],
  deliveryPlans: [],
  withdrawals: [],
  treatments: [],
  auditLog: [],
  samples: [],
  needs: []
};

let state = loadState();
let currentUser = loadUser();
let knownUsers = [];
let pendingSharedState = null;
let sharedPollTimer = 0;

const els = {
  navTabs: document.querySelectorAll(".nav-tab[data-view]"),
  views: document.querySelectorAll(".view"),
  receiptForm: document.querySelector("#receiptForm"),
  planForm: document.querySelector("#planForm"),
  plannedReceiptForm: document.querySelector("#plannedReceiptForm"),
  fieldPlannedForm: document.querySelector("#fieldPlannedForm"),
  fieldNewForm: document.querySelector("#fieldNewForm"),
  fieldWithdrawForm: document.querySelector("#fieldWithdrawForm"),
  withdrawForm: document.querySelector("#withdrawForm"),
  mergePileForm: document.querySelector("#mergePileForm"),
  treatmentForm: document.querySelector("#treatmentForm"),
  needForm: document.querySelector("#needForm"),
  sampleForm: document.querySelector("#sampleForm"),
  additionalSamplingForm: document.querySelector("#additionalSamplingForm"),
  reportForm: document.querySelector("#reportForm"),
  attestForm: document.querySelector("#attestForm"),
  editForm: document.querySelector("#editForm"),
  stockMeasureForm: document.querySelector("#stockMeasureForm"),
  userAdminForm: document.querySelector("#userAdminForm"),
  userAdminRows: document.querySelector("#userAdminRows"),
  userPermissionList: document.querySelector("#userPermissionList"),
  userAdminRefresh: document.querySelector("#userAdminRefresh"),
  seedButton: document.querySelector("#seedButton")
};

const roleLabels = {
  transportor: "Transportör",
  lasbehorig: "Läsbehörig",
  anlaggningsansvarig: "Anläggningsansvarig"
};

const allowedViews = {
  transportor: ["field-planned", "field-new", "field-withdraw"],
  lasbehorig: [
    "dashboard", "event-log", "delivery-plans", "needs-list",
    "stock-list", "reports", "permits", "catalog"
  ],
  anlaggningsansvarig: [
    "dashboard", "event-log",
    "delivery-plans", "delivery-plan-create",
    "needs-list", "need-create",
    "field-planned", "field-new", "receipt-create",
    "sample-register", "sample-requirement",
    "stock-list", "pile-merge", "withdraw-create", "field-withdraw", "treatment-create",
    "reports", "permits", "catalog", "users-admin"
  ]
};

function loadState() {
  const saved = localStorage.getItem(storageKey);
  const loaded = saved ? JSON.parse(saved) : structuredClone(initialState);
  return normalizeState(loaded);
}

function normalizeState(loaded) {
  const normalized = {
    ...loaded,
    sites: loaded.sites ?? structuredClone(initialState.sites),
    people: loaded.people ?? structuredClone(initialState.people),
    carriers: loaded.carriers ?? structuredClone(initialState.carriers),
    receipts: loaded.receipts ?? [],
    deliveryPlans: loaded.deliveryPlans ?? structuredClone(initialState.deliveryPlans),
    treatments: loaded.treatments ?? [],
    withdrawals: loaded.withdrawals ?? [],
    samples: loaded.samples ?? [],
    needs: loaded.needs ?? [],
    auditLog: loaded.auditLog ?? []
  };
  normalized.people = mergePeople(normalized.people, defaultPeople);
  normalized.carriers = uniqueValues([...(normalized.carriers ?? []), ...defaultCarriers]);
  normalized.sites = normalized.sites.map((site) => {
    const template = initialState.sites.find((item) => item.id === site.id) ?? {};
    return {
      ...site,
      permitResponsible: site.permitResponsible ?? template.permitResponsible ?? "Agnetha",
      responsibilityDelegations: site.responsibilityDelegations ?? structuredClone(template.responsibilityDelegations ?? [])
    };
  });
  normalized.receipts = normalized.receipts.map((item) => ({
    ...item,
    assignedAttestant: item.assignedAttestant ?? item.planAttestant ?? "",
    character: undefined,
    samplingLevel: item.samplingLevel ?? (
      ["MRR", "KM", "MKM"].includes(item.classification) ? item.classification :
      item.samplingRequirement === "representative" ? "representative" :
      item.samplingRequirement === "none" ? "none" : ""
    ),
    samplingResultFile: item.samplingResultFile ?? item.samplingReference ?? ""
  }));
  normalized.deliveryPlans = normalized.deliveryPlans.map((item) => ({
    ...item,
    attestant: item.attestant ?? item.createdBy ?? "",
    character: undefined,
    samplingLevel: item.samplingLevel ?? (
      ["MRR", "KM", "MKM"].includes(item.classification) ? item.classification :
      item.samplingRequirement === "representative" ? "representative" :
      item.samplingRequirement === "none" ? "none" : ""
    )
  }));
  normalized.needs = normalized.needs.map((item) => ({ ...item, character: undefined, attachments: item.attachments ?? [] }));
  normalized.withdrawals = normalized.withdrawals.map((item) => ({ ...item, stockKey: normalizeLegacyStockKey(item.stockKey, normalized.receipts) }));
  normalized.treatments = normalized.treatments.map((item) => ({ ...item, stockKey: normalizeLegacyStockKey(item.stockKey, normalized.receipts) }));
  normalized.samples = normalized.samples.map((item) => ({
    ...item,
    targetKey: item.targetKey?.includes("|") ? normalizeLegacyStockKey(item.targetKey, normalized.receipts) : item.targetKey
  }));
  return normalized;
}

function normalizeLegacyStockKey(key, receipts) {
  if (!key) return key;
  const parts = key.split("|");
  if (parts.length !== 7) return key;
  const [siteId, pile, material, , , legalStatus, unit] = parts;
  const wasteCode = receipts.find((item) => item.siteId === siteId && item.pile === pile && item.material === material)?.wasteCode || "product";
  return [siteId, pile, material, wasteCode || "product", legalStatus, unit].join("|");
}

function saveState() {
  localStorage.setItem(storageKey, JSON.stringify(state));
  window.massvisDataStore?.save(state);
}

function logAudit(collection, recordId, action, reason, before, after) {
  state.auditLog.push({
    id: `LOG-${Date.now()}`,
    timestamp: new Date().toISOString(),
    user: `${currentUser?.name ?? "Okänd"} (${roleLabels[currentUser?.role] ?? "okänd roll"})`,
    collection,
    recordId,
    action,
    reason,
    before,
    after
  });
}

function loadUser() {
  const authUser = window.massvisAuth?.currentUser();
  if (authUser) return authUser;
  if (window.massvisAuth?.enabled) return null;
  const saved = localStorage.getItem(userStorageKey);
  return saved ? JSON.parse(saved) : null;
}

function saveUser() {
  if (window.massvisAuth?.enabled) {
    localStorage.removeItem(userStorageKey);
    return;
  }
  if (currentUser) localStorage.setItem(userStorageKey, JSON.stringify(currentUser));
  else localStorage.removeItem(userStorageKey);
}

async function hydrateSharedState() {
  if (!window.massvisDataStore?.enabled || !currentUser) return;
  try {
    const record = await window.massvisDataStore.loadRecord();
    if (!record?.data) {
      await window.massvisDataStore.saveNow(state);
      startSharedStatePolling();
      return;
    }
    state = normalizeState(record.data);
    localStorage.setItem(storageKey, JSON.stringify(state));
    renderAll();
    startSharedStatePolling();
  } catch (error) {
    console.warn(error);
  }
}

async function hydrateAuthUser() {
  if (!window.massvisAuth?.enabled) return currentUser;
  const profile = await window.massvisAuth.refreshProfile();
  if (!profile) {
    currentUser = null;
    saveUser();
    applyAccess();
    return null;
  }
  currentUser = profile;
  saveUser();
  renderAll();
  return profile;
}

function syncBanner() {
  let banner = document.querySelector("#syncBanner");
  if (banner) return banner;
  banner = document.createElement("div");
  banner.id = "syncBanner";
  banner.className = "sync-banner";
  banner.innerHTML = `<span>Ny delad data finns.</span><button class="chip-button" type="button">Uppdatera vy</button>`;
  banner.querySelector("button").addEventListener("click", () => applyPendingSharedState());
  document.body.append(banner);
  return banner;
}

function setSyncBannerVisible(visible) {
  syncBanner().hidden = !visible;
}

function isUserEditing() {
  const active = document.activeElement;
  return Boolean(active?.closest("form") && ["INPUT", "SELECT", "TEXTAREA"].includes(active.tagName)) ||
    Boolean(document.querySelector("dialog[open]"));
}

function applyPendingSharedState() {
  if (!pendingSharedState) return;
  state = normalizeState(pendingSharedState);
  pendingSharedState = null;
  localStorage.setItem(storageKey, JSON.stringify(state));
  setSyncBannerVisible(false);
  renderAll();
}

async function pollSharedState() {
  const store = window.massvisDataStore;
  if (!store?.enabled) return;
  try {
    const updatedAt = await store.getUpdatedAt();
    if (!updatedAt || updatedAt === store.lastUpdatedAt) return;
    const record = await store.loadRecord();
    if (!record?.data) return;
    pendingSharedState = record.data;
    if (isUserEditing()) {
      setSyncBannerVisible(true);
      return;
    }
    applyPendingSharedState();
  } catch (error) {
    console.warn(error);
  }
}

function startSharedStatePolling() {
  if (sharedPollTimer || !window.massvisDataStore?.enabled) return;
  sharedPollTimer = window.setInterval(pollSharedState, 10000);
}

function requireRole(...roles) {
  if (currentUser && roles.includes(currentUser.role)) return true;
  alert("Du saknar behörighet för åtgärden.");
  return false;
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function isSystemOwner() {
  const ownerEmails = (window.MASSVIS_CONFIG?.systemOwnerEmails ?? []).map(normalizeEmail);
  return currentUser?.role === "anlaggningsansvarig" &&
    ownerEmails.includes(normalizeEmail(currentUser.email));
}

function requireSystemOwner() {
  if (isSystemOwner()) return true;
  alert("Endast systemägaren kan utföra åtgärden.");
  return false;
}

function switchView(viewId) {
  if (!currentUser || !allowedViews[currentUser.role]?.includes(viewId)) return;
  els.navTabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.view === viewId));
  els.views.forEach((view) => view.classList.toggle("active", view.id === viewId));
}

function applyAccess() {
  const loginScreen = document.querySelector("#loginScreen");
  const appShell = document.querySelector(".app-shell");
  loginScreen.hidden = Boolean(currentUser);
  appShell.hidden = !currentUser;
  if (!currentUser) return;

  document.querySelector("#currentUserName").textContent = currentUser.name;
  document.querySelector("#currentUserRole").textContent = roleLabels[currentUser.role];
  const views = allowedViews[currentUser.role] ?? [];
  els.navTabs.forEach((tab) => {
    tab.hidden = !views.includes(tab.dataset.view);
  });
  document.querySelectorAll(".nav-section").forEach((section) => {
    section.hidden = ![...section.querySelectorAll(".nav-tab[data-view]")].some((tab) => !tab.hidden);
  });
  document.querySelectorAll("[data-open-view]").forEach((button) => {
    button.hidden = !views.includes(button.dataset.openView);
  });

  const isManager = currentUser.role === "anlaggningsansvarig";
  const isTransporter = currentUser.role === "transportor";
  [
    "#planForm", "#plannedReceiptForm", "#receiptForm", "#withdrawForm", "#mergePileForm",
    "#treatmentForm", "#needForm", "#sampleForm", "#additionalSamplingForm", ".quick-actions"
  ].forEach((selector) => {
    document.querySelectorAll(selector).forEach((element) => {
      element.hidden = !isManager;
    });
  });
  document.querySelector("#seedButton").hidden = !isSystemOwner();
  document.querySelectorAll("[data-approve], [data-reject], [data-close-plan], [data-edit-collection], [data-register-sample]").forEach((button) => {
    button.hidden = !isManager;
  });
  if (isTransporter) {
    els.fieldNewForm.elements.carrier.value = currentUser.name;
    els.fieldNewForm.elements.carrier.readOnly = true;
  } else {
    els.fieldNewForm.elements.carrier.readOnly = false;
  }

  const activeView = [...els.views].find((view) => view.classList.contains("active"));
  if (!activeView || !views.includes(activeView.id)) switchView(views[0]);
}
function dateString(date = today) {
  return date.toISOString().slice(0, 10);
}

function formatNumber(value) {
  return new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 1 }).format(value);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function siteName(id) {
  return state.sites.find((site) => site.id === id)?.name ?? "Okänd anläggning";
}

function materialUnit(name) {
  return materials.find((item) => item.name === name)?.unit ?? "ton";
}

function isSamplingApplicable(item) {
  return item.legalStatus !== "product" && (earthMassCodes.has(item.wasteCode) || controlSamplingCodes.has(item.wasteCode) || (item.legalStatus === "byproduct" && earthMassMaterials.has(item.material)));
}

function statusLabel(status) {
  return ({ waste: "Avfall", byproduct: "Biprodukt", product: "Produkt" })[status] ?? status;
}

function samplingRequirementLabel(value, other = "") {
  return ({
    MRR: "MRR",
    KM: "KM",
    MKM: "MKM",
    representative: "Tidigare representativt prov",
    none: "Provtagning ej nödvändig"
  })[value] ?? (other ? `Annat: ${other}` : "Provtagningskrav saknas");
}

function samplingState(item) {
  if (!isSamplingApplicable(item)) return { label: "Provtagning ej aktuell", level: "ok" };
  if (item.samplingLevel === "none" && item.samplingReason) return { label: "Provtagning ej nödvändig", level: "ok" };
  if (!item.samplingLevel && !item.samplingOther) return { label: "Provtagningskrav saknas", level: "stop" };
  if (item.additionalSamplingPending) return { label: "Kompletterande provtagning saknas", level: "stop" };
  if (!String(item.samplingResultFile ?? "").trim()) return { label: "Provtagning saknas", level: "stop" };
  return { label: "Provtagningsresultat registrerat", level: "ok" };
}

function planAllowsPileBeforeSample(receipt) {
  const plan = receipt.planId ? state.deliveryPlans.find((item) => item.id === receipt.planId) : null;
  return plan?.samplingTiming === "after";
}

function requiresAttestSamplingDecision(receipt) {
  return isSamplingApplicable(receipt) && !receipt.planId;
}

function sampleFromRecord(record) {
  if (!record?.samplingResultFile) return null;
  return {
    samplingLevel: record.samplingLevel || record.classification || "",
    samplingOther: record.samplingOther || record.extraRequirements || "",
    samplingResultFile: record.samplingResultFile || record.reportFile || "",
    samplingResultDate: record.samplingResultDate || record.date || "",
    samplingApprovedUse: record.samplingApprovedUse || record.approvedUse || "",
    additionalSamplingPending: Boolean(record.additionalSamplingPending || record.requiresAdditionalSampling)
  };
}

function applySampleToReceipt(receipt, sample) {
  if (!sample?.samplingResultFile) return false;
  receipt.samplingLevel = sample.samplingLevel || receipt.samplingLevel || "representative";
  receipt.samplingOther = sample.samplingOther || receipt.samplingOther || "";
  receipt.samplingResultFile = sample.samplingResultFile;
  receipt.samplingResultDate = sample.samplingResultDate || "";
  receipt.samplingApprovedUse = sample.samplingApprovedUse || "";
  receipt.additionalSamplingPending = Boolean(sample.additionalSamplingPending);
  return true;
}

function inheritedSampleForReceipt(receipt) {
  const plan = receipt.planId ? state.deliveryPlans.find((item) => item.id === receipt.planId) : null;
  const planSample = sampleFromRecord(plan);
  if (planSample) return planSample;
  const stockKey = getStockKey(receipt);
  const stock = getStock().find((item) => item.key === stockKey);
  const stockReceiptSample = stock?.receiptIds
    .map((id) => state.receipts.find((item) => item.id === id))
    .map(sampleFromRecord)
    .find(Boolean);
  if (stockReceiptSample) return stockReceiptSample;
  const sample = [...state.samples].reverse().find((item) => item.targetKey === stockKey || item.targetKey === receipt.planId);
  return sample ? sampleFromRecord({
    samplingLevel: sample.classification,
    samplingOther: sample.extraRequirements,
    samplingResultFile: sample.reportFile,
    samplingResultDate: sample.date,
    samplingApprovedUse: sample.approvedUse,
    additionalSamplingPending: sample.requiresAdditionalSampling
  }) : null;
}

function sampleForStock(stock) {
  const receiptIds = new Set(stock.receiptIds);
  const receiptSample = stock.receiptIds
    .map((id) => state.receipts.find((item) => item.id === id))
    .map(sampleFromRecord)
    .find(Boolean);
  if (receiptSample) return receiptSample;
  const sample = [...state.samples].reverse().find((item) => {
    if (item.type === "Kompletterande provkrav") return false;
    if (item.targetKey === stock.key) return true;
    if (receiptIds.has(item.targetKey)) return true;
    const grouped = getStock().find((stockItem) => stockItem.key === item.targetKey);
    return grouped?.receiptIds?.some((id) => receiptIds.has(id));
  });
  return sample ? sampleFromRecord({
    samplingLevel: sample.classification,
    samplingOther: sample.extraRequirements,
    samplingResultFile: sample.reportFile,
    samplingResultDate: sample.date,
    samplingApprovedUse: sample.approvedUse,
    additionalSamplingPending: sample.requiresAdditionalSampling
  }) : null;
}
function option(value, label = value) {
  const element = document.createElement("option");
  element.value = value;
  element.textContent = label;
  return element;
}

function normalizeName(name) {
  return String(name || "").trim();
}

function uniqueValues(values) {
  const seen = new Set();
  return values
    .map(normalizeName)
    .filter(Boolean)
    .filter((value) => {
      const key = value.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function mergePeople(...lists) {
  const people = new Map();
  lists.flat().filter(Boolean).forEach((person) => {
    const name = normalizeName(typeof person === "string" ? person : person.name);
    if (!name) return;
    const key = name.toLowerCase();
    const existing = people.get(key) ?? {};
    people.set(key, {
      ...existing,
      ...(typeof person === "object" ? person : {}),
      name,
      role: existing.role || person.role || ""
    });
  });
  return [...people.values()];
}

function siteById(siteId) {
  return state.sites.find((site) => site.id === siteId);
}

function allPersonNames() {
  return uniqueValues([
    ...(state.people ?? []).map((person) => person.name),
    ...knownUsers.map((user) => user.name || user.email),
    currentUser?.name,
    ...state.sites.map((site) => site.permitResponsible),
    ...state.sites.flatMap((site) => site.responsibilityDelegations ?? []).map((item) => item.name),
    ...state.deliveryPlans.map((plan) => plan.attestant),
    ...state.receipts.flatMap((receipt) => [receipt.responsible, receipt.assignedAttestant, receipt.planAttestant, receipt.attestant])
  ]);
}

function allCarrierNames() {
  return uniqueValues([
    ...(state.carriers ?? []),
    currentUser?.role === "transportor" ? currentUser.name : "",
    ...state.deliveryPlans.map((plan) => plan.carrier),
    ...state.receipts.map((receipt) => receipt.carrier),
    ...state.withdrawals.map((withdrawal) => withdrawal.carrier)
  ]);
}

function delegationMatchesContext(delegation, context) {
  const wasteCodes = delegation.wasteCodes ?? [];
  const materials = delegation.materials ?? [];
  const legalStatuses = delegation.legalStatuses ?? [];
  if (!wasteCodes.length && !materials.length && !legalStatuses.length) return true;
  if (context.wasteCode && wasteCodes.includes(context.wasteCode)) return true;
  if (context.material && materials.includes(context.material)) return true;
  if (context.legalStatus && legalStatuses.includes(context.legalStatus)) return true;
  return false;
}

function authorizedResponsibleNames(context) {
  const site = siteById(context.siteId);
  if (!site) return allPersonNames();
  return uniqueValues([
    site.permitResponsible,
    ...(site.responsibilityDelegations ?? [])
      .filter((delegation) => delegationMatchesContext(delegation, context))
      .map((delegation) => delegation.name)
  ]);
}

function responsibleContextFromForm(form) {
  return {
    siteId: form.elements.siteId?.value || "",
    legalStatus: form.elements.legalStatus?.value || "",
    wasteCode: form.elements.legalStatus?.value === "waste" ? form.elements.wasteCode?.value || "" : "",
    material: form.elements.material?.value || ""
  };
}

function fillNameSelect(select, names, placeholder = "Välj person") {
  if (!select) return;
  const current = select.value;
  const options = uniqueValues(names);
  select.replaceChildren(option("", placeholder), ...options.map((name) => option(name)));
  if (options.includes(current)) {
    select.value = current;
  } else if (currentUser?.name && options.includes(currentUser.name)) {
    select.value = currentUser.name;
  } else if (options.length === 1) {
    select.value = options[0];
  }
}

function fillResponsibleSelect(select, context) {
  fillNameSelect(select, authorizedResponsibleNames(context), "Välj behörig person");
}

function fillNameDatalist(list, values) {
  if (!list) return;
  list.replaceChildren(...uniqueValues(values).map((value) => option(value)));
}

function refreshReferenceDatalists() {
  fillNameDatalist(document.querySelector("#responsibleOptions"), allPersonNames());
  fillNameDatalist(document.querySelector("#carrierOptions"), allCarrierNames());
}

function requireAuthorizedResponsible(name, context) {
  const selected = normalizeName(name);
  if (!selected) {
    alert("Välj behörig mottagningsansvarig/attestant.");
    return false;
  }
  const allowed = authorizedResponsibleNames(context);
  if (allowed.includes(selected)) return true;
  alert(`${selected} är inte behörig för vald anläggning, avfallskod eller material.`);
  return false;
}

function addMonths(date, months) {
  const result = new Date(`${date}T12:00:00`);
  result.setMonth(result.getMonth() + months);
  return result;
}

function daysUntil(date) {
  return Math.ceil((new Date(`${date}T12:00:00`) - today) / 86400000);
}

function getStockKey(item) {
  return [item.siteId, item.pile, item.material, item.wasteCode || "product", item.legalStatus, item.unit].join("|");
}

function parseStockKey(key) {
  const [siteId, pile, material, wasteCode, legalStatus, unit] = key.split("|");
  return { siteId, pile, material, wasteCode: wasteCode === "product" ? "" : wasteCode, legalStatus, unit };
}

function approvedReceipts() {
  return state.receipts.filter((item) => item.attestStatus === "approved");
}

function getStock() {
  const stock = new Map();
  approvedReceipts().forEach((receipt) => {
    const key = getStockKey(receipt);
    const current = stock.get(key) ?? {
      key, siteId: receipt.siteId, pile: receipt.pile, material: receipt.material,
      wasteCode: receipt.wasteCode || "", legalStatus: receipt.legalStatus, unit: receipt.unit, quantity: 0,
      firstDate: receipt.date, lastDate: receipt.date, receiptIds: [],
      wasteCodes: new Set(), storagePurposes: new Set(), needIds: new Set(),
      samplingLevel: receipt.samplingLevel || "", samplingOther: receipt.samplingOther || "",
      samplingResultFile: receipt.samplingResultFile || "", additionalSamplingPending: Boolean(receipt.additionalSamplingPending)
    };
    current.quantity += Number(receipt.quantity);
    current.firstDate = receipt.date < current.firstDate ? receipt.date : current.firstDate;
    current.lastDate = receipt.date > current.lastDate ? receipt.date : current.lastDate;
    current.receiptIds.push(receipt.id);
    if (receipt.wasteCode) current.wasteCodes.add(receipt.wasteCode);
    if (receipt.storagePurpose) current.storagePurposes.add(receipt.storagePurpose);
    if (receipt.needId) current.needIds.add(receipt.needId);
    stock.set(key, current);
  });
  state.withdrawals.forEach((withdrawal) => {
    const current = stock.get(withdrawal.stockKey);
    if (current) {
      const quantity = Number(withdrawal.quantity);
      current.quantity += withdrawal.kind === "measurement-adjustment" ? quantity : -quantity;
    }
  });
  return [...stock.values()].filter((item) => item.quantity > 0.001);
}

function getPileSampleTargets() {
  const targets = new Map();
  state.receipts
    .filter((receipt) => receipt.attestStatus !== "rejected")
    .filter(isSamplingApplicable)
    .forEach((receipt) => {
      const key = getStockKey(receipt);
      const current = targets.get(key) ?? {
        key,
        siteId: receipt.siteId,
        pile: receipt.pile,
        material: receipt.material,
        quantity: 0,
        unit: receipt.unit,
        receiptIds: []
      };
      current.quantity += Number(receipt.quantity);
      current.receiptIds.push(receipt.id);
      targets.set(key, current);
    });
  return [...targets.values()];
}

function storageDeadline(stock) {
  if (stock.legalStatus !== "waste") {
    const deadlines = [...stock.needIds]
      .map((id) => state.needs.find((need) => need.id === id)?.deadline)
      .filter(Boolean).sort();
    return deadlines[0] ?? "";
  }
  const months = stock.storagePurposes.has("disposal") ? 12 : 36;
  return dateString(addMonths(stock.firstDate, months));
}

function annualReceived(siteId, code, year = today.getFullYear(), excludeId = "") {
  return state.receipts
    .filter((item) => item.siteId === siteId && item.originalLegalStatus === "waste")
    .filter((item) => item.wasteCode === code && item.attestStatus !== "rejected")
    .filter((item) => item.id !== excludeId)
    .filter((item) => new Date(`${item.date}T12:00:00`).getFullYear() === year)
    .reduce((sum, item) => sum + Number(item.quantity), 0);
}

function annualCapacityError(receipt, excludeId = "") {
  if (receipt.legalStatus !== "waste") return "";
  const site = state.sites.find((item) => item.id === receipt.siteId);
  const limit = site?.limits[receipt.wasteCode];
  if (limit == null) return `Avfallskod ${receipt.wasteCode} får inte tas emot på ${siteName(receipt.siteId)}.`;

  const year = new Date(`${receipt.date}T12:00:00`).getFullYear();
  const received = annualReceived(receipt.siteId, receipt.wasteCode, year, excludeId);
  const projected = received + Number(receipt.quantity);
  if (projected > limit) {
    return `Mottagningen är blockerad. ${site.name}, ${receipt.wasteCode}, har ett årstak på ${formatNumber(limit)} ton för ${year}. Redan mottaget: ${formatNumber(received)} ton. Det nya lasset skulle ge ${formatNumber(projected)} ton.`;
  }

  const shared = site.sharedLimits.find((item) => item.codes.includes(receipt.wasteCode));
  if (shared) {
    const sharedReceived = shared.codes.reduce(
      (sum, code) => sum + annualReceived(receipt.siteId, code, year, excludeId),
      0
    );
    const sharedProjected = sharedReceived + Number(receipt.quantity);
    if (sharedProjected > shared.limit) {
      return `Mottagningen är blockerad. Det gemensamma årstaket för ${shared.codes.join(" och ")} på ${site.name} är ${formatNumber(shared.limit)} ton för ${year}. Redan mottaget: ${formatNumber(sharedReceived)} ton. Det nya lasset skulle ge ${formatNumber(sharedProjected)} ton.`;
    }
  }
  return "";
}

function getAlerts() {
  const alerts = [];
  state.deliveryPlans.filter((plan) => plan.status === "open" && isSamplingApplicable(plan) && !plan.samplingLevel && !plan.samplingOther).forEach((plan) => {
    alerts.push({ level: "stop", title: "Provtagningskrav saknas i leveransplan", text: `${plan.id}, ${plan.material}.`, status: "Kräver planrättelse", collection: "deliveryPlans", recordId: plan.id });
  });
  state.receipts.filter((item) => item.attestStatus === "pending").forEach((item) => {
    const assigned = item.assignedAttestant || item.planAttestant;
    alerts.push({ level: "wait", title: "Mottagning inväntar attest", text: `${item.id}, ${item.material}, ${formatNumber(item.quantity)} ${item.unit}.${assigned ? ` Ansvarig: ${assigned}.` : ""}` });
  });
  state.receipts.filter((item) => item.attestStatus !== "rejected").forEach((item) => {
    if (item.legalStatus === "waste" && !item.documentId) alerts.push({ level: "stop", title: "Transportdokument saknas", text: `${item.id} är registrerat som avfall.` });
    const sampling = samplingState(item);
    if (sampling.level !== "ok" && !planAllowsPileBeforeSample(item)) {
      alerts.push({
        level: sampling.level,
        title: sampling.label,
        text: `${item.id}, ${item.material}. Krav: ${samplingRequirementLabel(item.samplingLevel, item.samplingOther)}.`
      });
    }
  });
  state.sites.forEach((site) => {
    Object.entries(site.limits).forEach(([code, limit]) => {
      if (site.sharedLimits.some((shared) => shared.codes.includes(code))) return;
      const received = annualReceived(site.id, code);
      if (received >= limit * 0.8) {
        alerts.push({
          level: received >= limit ? "stop" : "wait",
          title: received >= limit ? "Årstak uppnått" : "Årstak närmar sig",
          text: `${site.name}, ${code}: ${formatNumber(received)} av ${limit} ton mottaget.`
        });
      }
    });
    site.sharedLimits.forEach((shared) => {
      const received = shared.codes.reduce((sum, code) => sum + annualReceived(site.id, code), 0);
      if (received >= shared.limit * 0.8) {
        alerts.push({
          level: received >= shared.limit ? "stop" : "wait",
          title: received >= shared.limit ? "Gemensamt årstak uppnått" : "Gemensamt årstak närmar sig",
          text: `${site.name}, ${shared.codes.join(" + ")}: ${formatNumber(received)} av ${shared.limit} ton.`
        });
      }
    });
  });
  getStock().forEach((stock) => {
    const receipts = stock.receiptIds.map((id) => state.receipts.find((item) => item.id === id)).filter(Boolean);
    const pileAwaitingSample = receipts.some((receipt) => planAllowsPileBeforeSample(receipt)) && !sampleInfoForStock(stock);
    if (pileAwaitingSample) {
      alerts.push({
        level: "stop",
        title: "Hög saknar provsvar",
        text: `${stock.pile}, ${siteName(stock.siteId)}. Massorna är upplagda enligt plan men provsvar saknas.`,
        stockKey: stock.key
      });
    }
    const deadline = storageDeadline(stock);
    if (!deadline) return;
    const days = daysUntil(deadline);
    if (days < 0) {
      alerts.push({ level: "stop", title: "Lagringstid passerad", text: `${stock.pile} passerade sista datum ${deadline}.` });
    } else if (days <= 183) {
      alerts.push({ level: "wait", title: "Lagringstid går ut inom sex månader", text: `${stock.pile} har sista datum ${deadline} (${days} dagar kvar).` });
    }
  });
  return alerts;
}

function classRank(value) {
  return ({ MRR: 3, KM: 2, MKM: 1 })[value] ?? 0;
}

function getNeedBalance(need) {
  const matches = getStock()
    .filter((stock) => stock.material === need.material)
    .filter((stock) => classRank(stock.samplingLevel) >= classRank(need.requiredClass))
    .filter((stock) => stock.unit === need.unit);
  const available = matches.reduce((sum, item) => sum + item.quantity, 0);
  return { available, gap: Math.max(0, Number(need.quantity) - available), matches };
}

function statusClass(value) {
  if (["rejected", "Överskrider MKM", "Farligt avfall"].includes(value)) return "stop";
  if (["pending", "Inväntar bedömning", "Inväntar analys"].includes(value)) return "wait";
  return "ok";
}

function renderEmpty(container) {
  container.append(document.querySelector("#emptyTemplate").content.cloneNode(true));
}

function fillSiteSelect(select, includeAll = false) {
  const current = select.value;
  select.replaceChildren();
  if (includeAll) select.append(option("all", "Alla anläggningar"));
  state.sites.forEach((site) => select.append(option(site.id, site.name)));
  if ([...select.options].some((item) => item.value === current)) select.value = current;
}

function fillMaterialSelect(select) {
  const current = select.value;
  select.replaceChildren(...materials.map((item) => option(item.name)));
  if ([...select.options].some((item) => item.value === current)) select.value = current;
}

function fillMaterialOptions(select, legalStatus, wasteCode) {
  const current = select.value;
  const names = legalStatus === "waste"
    ? (codeMaterials[wasteCode] ?? [])
    : legalStatus === "byproduct"
      ? ["Jord", "Lera", "Sand", "Grus 2-4", "Grus 4-8", "Stenkross", "Matjord"]
      : materials.map((item) => item.name);
  select.replaceChildren(...names.map((name) => option(name)));
  if ([...select.options].some((item) => item.value === current)) select.value = current;
}

function fillNeedSelect(select, allowEmpty = false) {
  const current = select.value;
  select.replaceChildren();
  if (allowEmpty) select.append(option("", "Inget kopplat behov"));
  state.needs.filter((need) => need.status !== "Klart")
    .forEach((need) => select.append(option(need.id, `${need.project} – ${need.deadline}`)));
  if ([...select.options].some((item) => item.value === current)) select.value = current;
}

function fillPileOptions() {
  const list = document.querySelector("#pileOptions");
  if (!list) return;
  const piles = [...new Set(state.receipts.map((item) => item.pile).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sv"));
  list.replaceChildren(...piles.map((pile) => option(pile)));
}

function refreshReceiptFields() {
  const form = els.receiptForm;
  const legalStatus = form.elements.legalStatus.value;
  const site = state.sites.find((item) => item.id === form.elements.siteId.value);
  const currentCode = form.elements.wasteCode.value;
  form.querySelectorAll(".waste-field").forEach((field) => field.hidden = legalStatus !== "waste");
  form.querySelector(".byproduct-fields").hidden = legalStatus !== "byproduct";
  form.querySelector(".receipt-need-field").hidden = legalStatus === "waste";
  form.querySelectorAll(".receipt-origin-field, .receipt-responsible-field").forEach((field) => field.hidden = legalStatus === "product");
  form.elements.wasteCode.replaceChildren(
    ...Object.keys(site?.limits ?? {}).map((value) => option(value, `${value} – ${wasteCodes[value]}`))
  );
  if ([...form.elements.wasteCode.options].some((item) => item.value === currentCode)) form.elements.wasteCode.value = currentCode;
  fillMaterialOptions(form.elements.material, legalStatus, form.elements.wasteCode.value);
  form.elements.unit.value = legalStatus === "waste" ? "ton" : materialUnit(form.elements.material.value);
  form.elements.documentId.required = legalStatus === "waste";
  form.elements.needId.required = legalStatus !== "waste";
  form.elements.origin.required = legalStatus !== "product";
  form.elements.responsible.required = legalStatus !== "product";
  fillResponsibleSelect(form.elements.assignedAttestant, responsibleContextFromForm(form));
}

function refreshPlanFields() {
  const form = els.planForm;
  const legalStatus = form.elements.legalStatus.value;
  const site = state.sites.find((item) => item.id === form.elements.siteId.value);
  const currentCode = form.elements.wasteCode.value;
  form.elements.wasteCode.replaceChildren(
    ...Object.keys(site?.limits ?? {}).map((value) => option(value, `${value} – ${wasteCodes[value]}`))
  );
  if ([...form.elements.wasteCode.options].some((item) => item.value === currentCode)) {
    form.elements.wasteCode.value = currentCode;
  }
  form.querySelectorAll(".plan-waste-field").forEach((field) => field.hidden = legalStatus !== "waste");
  form.querySelectorAll(".plan-need-field").forEach((field) => field.hidden = legalStatus === "waste");
  form.querySelectorAll(".plan-byproduct-field").forEach((field) => field.hidden = legalStatus !== "byproduct");
  form.elements.needId.required = legalStatus !== "waste";
  fillMaterialOptions(form.elements.material, legalStatus, form.elements.wasteCode.value);
  const samplingApplicable = isSamplingApplicable({
    legalStatus,
    wasteCode: form.elements.wasteCode.value,
    material: form.elements.material.value
  });
  form.querySelectorAll(".plan-sampling-field").forEach((field) => field.hidden = !samplingApplicable);
  form.querySelector(".no-sampling-reason").hidden = !samplingApplicable || form.elements.samplingLevel.value !== "none";
  fillResponsibleSelect(form.elements.attestant, responsibleContextFromForm(form));
}

function refreshFieldNewCodes() {
  const form = els.fieldNewForm;
  const legalStatus = form.elements.legalStatus.value;
  const site = state.sites.find((item) => item.id === form.elements.siteId.value);
  const currentCode = form.elements.wasteCode.value;
  form.elements.wasteCode.replaceChildren(
    ...Object.keys(site?.limits ?? {}).map((value) => option(value, `${value} – ${wasteCodes[value]}`))
  );
  if ([...form.elements.wasteCode.options].some((item) => item.value === currentCode)) {
    form.elements.wasteCode.value = currentCode;
  }
  form.querySelectorAll(".field-waste-field").forEach((field) => field.hidden = legalStatus !== "waste");
  form.querySelector(".auto-document-field").hidden = true;
  form.querySelectorAll(".field-need-field").forEach((field) => field.hidden = legalStatus === "waste");
  form.querySelectorAll(".field-byproduct-field").forEach((field) => field.hidden = legalStatus !== "byproduct");
  form.querySelectorAll(".field-origin-field, .field-responsible-field").forEach((field) => field.hidden = legalStatus === "product");
  fillMaterialOptions(form.elements.material, legalStatus, form.elements.wasteCode.value);
  form.elements.unit.value = legalStatus === "waste" ? "ton" : materialUnit(form.elements.material.value);
  form.elements.needId.required = legalStatus !== "waste";
  form.elements.origin.required = legalStatus !== "product";
  form.elements.responsible.required = legalStatus !== "product";
  fillResponsibleSelect(form.elements.assignedAttestant, responsibleContextFromForm(form));
}

function renderFieldPlanPreview() {
  const container = document.querySelector("#fieldPlanPreview");
  const plan = state.deliveryPlans.find((item) => item.id === els.fieldPlannedForm.elements.planId.value);
  container.replaceChildren();
  if (!plan) {
    container.innerHTML = "<span>Ingen öppen leveransplan finns.</span>";
    return;
  }
  container.innerHTML = `
    <strong>${plan.material} – ${plan.wasteCode}</strong>
    <span>${siteName(plan.siteId)}</span>
    <span>Från: ${plan.origin}</span>
    <span>Till hög: ${plan.pile}</span>
    <span>Transportör: ${plan.carrier}</span>
    <span>Provkrav: ${samplingRequirementLabel(plan.samplingLevel, plan.samplingOther)}</span>
    ${plan.samplingTiming ? `<span>${plan.samplingTiming === "before" ? "Provresultat finns på planen" : "Högen får läggas upp med status provsvar saknas"}</span>` : ""}
    ${plan.samplingResultFile ? `<span>Provbilaga: ${escapeHtml(plan.samplingResultFile)}</span>` : ""}
  `;
}

function fillFormOptions() {
  refreshReferenceDatalists();
  fillPileOptions();
  fillSiteSelect(els.receiptForm.elements.siteId);
  fillSiteSelect(els.planForm.elements.siteId);
  fillSiteSelect(els.fieldNewForm.elements.siteId);
  fillMaterialSelect(els.needForm.elements.material);
  fillNeedSelect(els.receiptForm.elements.needId, true);
  fillNeedSelect(els.planForm.elements.needId, true);
  fillNeedSelect(els.fieldNewForm.elements.needId, true);
  fillNeedSelect(els.treatmentForm.elements.needId, true);
  if (![...els.treatmentForm.elements.needId.options].some((item) => item.value === "lager")) {
    els.treatmentForm.elements.needId.prepend(option("lager", "Lager – för löpande behov"));
  }
  refreshReceiptFields();
  refreshPlanFields();
  refreshFieldNewCodes();
  els.needForm.elements.unit.value = materialUnit(els.needForm.elements.material.value);
  const openPlans = state.deliveryPlans.filter((plan) => plan.status === "open");
  const currentPlan = els.plannedReceiptForm.elements.planId.value;
  els.plannedReceiptForm.elements.planId.replaceChildren(
    ...openPlans.map((plan) => option(
      plan.id,
      `${plan.id} | ${siteName(plan.siteId)} | ${plan.material} | ${plan.carrier}`
    ))
  );
  if ([...els.plannedReceiptForm.elements.planId.options].some((item) => item.value === currentPlan)) {
    els.plannedReceiptForm.elements.planId.value = currentPlan;
  }
  const currentFieldPlan = els.fieldPlannedForm.elements.planId.value;
  els.fieldPlannedForm.elements.planId.replaceChildren(
    ...openPlans.map((plan) => option(
      plan.id,
      `${plan.id} | ${siteName(plan.siteId)} | ${plan.material} | ${plan.origin}`
    ))
  );
  if ([...els.fieldPlannedForm.elements.planId.options].some((item) => item.value === currentFieldPlan)) {
    els.fieldPlannedForm.elements.planId.value = currentFieldPlan;
  }
  renderFieldPlanPreview();
  fillSiteSelect(els.reportForm.elements.siteId, true);
  const reportCode = els.reportForm.elements.wasteCode.value;
  els.reportForm.elements.wasteCode.replaceChildren(option("all", "Alla koder"), ...Object.keys(wasteCodes).map((code) => option(code, `${code} – ${wasteCodes[code]}`)));
  if ([...els.reportForm.elements.wasteCode.options].some((item) => item.value === reportCode)) els.reportForm.elements.wasteCode.value = reportCode;
  const reportMaterial = els.reportForm.elements.material.value;
  els.reportForm.elements.material.replaceChildren(option("all", "Alla material"), ...materials.map((item) => option(item.name)));
  if ([...els.reportForm.elements.material.options].some((item) => item.value === reportMaterial)) els.reportForm.elements.material.value = reportMaterial;
  const stocks = getStock();
  const pileSampleTargets = getPileSampleTargets();
  els.withdrawForm.elements.stockKey.replaceChildren(
    ...stocks.map((stock) => option(stock.key, `${siteName(stock.siteId)} | ${stock.pile} | ${formatNumber(stock.quantity)} ${stock.unit}`))
  );
  els.fieldWithdrawForm.elements.stockKey.replaceChildren(
    ...stocks.map((stock) => option(stock.key, `${siteName(stock.siteId)} | ${stock.pile} | ${formatNumber(stock.quantity)} ${stock.unit}`))
  );
  els.treatmentForm.elements.stockKey.replaceChildren(
    ...stocks.filter((stock) => stock.legalStatus === "waste")
      .map((stock) => option(stock.key, `${siteName(stock.siteId)} | ${stock.pile} | ${formatNumber(stock.quantity)} ${stock.unit}`))
  );
  els.sampleForm.elements.targetKey.replaceChildren(
    ...openPlans.filter(isSamplingApplicable).map((plan) => option(plan.id, `Plan: ${plan.id} | ${siteName(plan.siteId)} | ${plan.material}`)),
    ...pileSampleTargets.map((stock) => option(stock.key, `Hög: ${siteName(stock.siteId)} | ${stock.pile} | ${formatNumber(stock.quantity)} ${stock.unit}`))
  );
  els.mergePileForm.elements.sourceKey.replaceChildren(...stocks.map((stock) => option(stock.key, `${siteName(stock.siteId)} | ${stock.pile} | ${formatNumber(stock.quantity)} ${stock.unit}`)));
  els.mergePileForm.elements.targetKey.replaceChildren(...stocks.map((stock) => option(stock.key, `${siteName(stock.siteId)} | ${stock.pile} | ${formatNumber(stock.quantity)} ${stock.unit}`)));
  els.additionalSamplingForm.elements.targetKey.replaceChildren(
    ...[...els.sampleForm.elements.targetKey.options].map((item) => option(item.value, item.textContent))
  );
}

function renderMetrics() {
  const tonnes = getStock().filter((item) => item.unit === "ton").reduce((sum, item) => sum + item.quantity, 0);
  document.querySelector("#metricStock").textContent = `${formatNumber(tonnes)} ton`;
  document.querySelector("#metricReceipts").textContent = state.receipts.length;
  document.querySelector("#metricAttest").textContent = state.receipts.filter((item) => item.attestStatus === "pending").length;
  document.querySelector("#metricAlerts").textContent = getAlerts().length;
  document.querySelector("#metricNeeds").textContent = state.needs.filter((item) => item.status !== "Klart").length;
  document.querySelector("#sidebarAlertCount").textContent = `${getAlerts().length} öppna poster`;
}

function renderBars() {
  const container = document.querySelector("#siteBars");
  const selected = document.querySelector("#dashboardSiteFilter").value;
  const rows = state.sites.map((site) => ({
    id: site.id, name: site.name,
    value: getStock().filter((item) => item.siteId === site.id && item.unit === "ton").reduce((sum, item) => sum + item.quantity, 0)
  })).filter((item) => item.value > 0 && (selected === "all" || item.id === selected));
  const max = Math.max(...rows.map((item) => item.value), 1);
  container.replaceChildren();
  if (!rows.length) return renderEmpty(container);
  rows.forEach((item) => {
    const row = document.createElement("div");
    row.className = "bar-row";
    row.innerHTML = `<div class="bar-label"><strong>${item.name}</strong><span>${formatNumber(item.value)} ton</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${item.value / max * 100}%"></div></div>`;
    container.append(row);
  });
}

function renderAlerts() {
  const container = document.querySelector("#alerts");
  container.replaceChildren();
  const alerts = getAlerts();
  if (!alerts.length) return renderEmpty(container);
  alerts.forEach((alert) => {
    const row = document.createElement("article");
    row.className = `alert ${alert.level === "stop" ? "stop" : ""}`;
    row.innerHTML = `<div class="item-header"><strong>${alert.title}</strong>${alert.status ? `<span class="status ${alert.level === "stop" ? "stop" : "wait"}">${alert.status}</span>` : ""}</div>
      <div class="meta">${alert.text}</div>
      ${actionButtonsForAlert(alert)}`;
    container.append(row);
  });
}

function receiptIdFromText(text) {
  return text.match(/M-\d{4}-\d{3}/)?.[0] ?? "";
}

function actionButtonsForAlert(alert) {
  const receiptId = alert.recordId || receiptIdFromText(alert.text);
  const receipt = state.receipts.find((item) => item.id === receiptId);
  const planId = alert.recordId || (alert.text.match(/LP-\d{4}-\d{3}/)?.[0] ?? "");
  const plan = state.deliveryPlans.find((item) => item.id === planId);
  const actions = [];
  if (receipt?.attestStatus === "pending") {
    actions.push(`<button class="chip-button" data-approve="${receipt.id}" type="button">Attestera</button>`);
    actions.push(`<button class="chip-button danger-button" data-reject="${receipt.id}" type="button">Avvisa</button>`);
  }
  if (receipt) actions.push(`<button class="chip-button" data-view-event-collection="receipts" data-view-event-id="${receipt.id}" type="button">Visa</button>`);
  if (plan) actions.push(`<button class="chip-button" data-view-event-collection="deliveryPlans" data-view-event-id="${plan.id}" type="button">Visa plan</button>`);
  if (receipt && samplingState(receipt).level !== "ok") {
    actions.push(`<button class="chip-button" data-register-sample="${getStockKey(receipt)}" type="button">Registrera prov</button>`);
  }
  if (receipt) actions.push(`<button class="chip-button" data-edit-collection="receipts" data-edit-id="${receipt.id}" type="button">Redigera</button>`);
  if (plan) actions.push(`<button class="chip-button" data-edit-collection="deliveryPlans" data-edit-id="${plan.id}" type="button">Redigera plan</button>`);
  if (alert.stockKey) actions.push(`<button class="chip-button" data-open-stock="${alert.stockKey}" type="button">Visa lager</button>`);
  return actions.length ? `<div class="inline-actions">${actions.join("")}</div>` : "";
}

function datedTimestamp(date, timestamp, fallbackTime) {
  const time = timestamp?.includes("T") ? timestamp.slice(11, 19) : fallbackTime;
  return `${date}T${time}`;
}

function inferredRecordDate(item) {
  if (item.createdDate) return item.createdDate;
  const year = item.id?.match(/\d{4}/)?.[0] ?? today.getFullYear();
  return `${year}-01-01`;
}

function systemEvents() {
  const events = [];
  state.receipts.forEach((item) => {
    const assigned = item.assignedAttestant || item.planAttestant;
    events.push({
      timestamp: datedTimestamp(item.date, item.createdAt, "12:00:00"), date: item.date, type: "Mottagning",
      event: item.planId ? `Registrerad mot plan ${item.planId}` : "Inleverans registrerad",
      object: `${item.id} – ${item.material}`, material: item.material, siteId: item.siteId,
      site: siteName(item.siteId), quantity: item.quantity, unit: item.unit,
      status: item.attestStatus === "approved" ? statusLabel(item.legalStatus) : item.attestStatus === "rejected" ? "Avvisad" : `Inväntar attest${assigned ? `: ${assigned}` : ""}`,
      collection: "receipts", recordId: item.id, pendingReceipt: item.attestStatus === "pending"
    });
    if (item.attestDate) {
      events.push({
        timestamp: datedTimestamp(item.attestDate, item.attestAt, "18:00:00"), date: item.attestDate,
        type: item.attestStatus === "rejected" ? "Avvisning" : "Attest",
        event: item.attestStatus === "rejected" ? `Avvisad av ${item.attestant}` : `Attesterad av ${item.attestant}`,
        object: `${item.id} – ${item.material}`, material: item.material, siteId: item.siteId,
        site: siteName(item.siteId), quantity: item.quantity, unit: item.unit,
        status: item.attestStatus === "rejected" ? "Avvisad" : "Godkänd",
        collection: "receipts", recordId: item.id
      });
    }
  });
  state.deliveryPlans.forEach((item) => {
    events.push({
      timestamp: datedTimestamp(item.createdDate, item.createdAt, "10:00:00"), date: item.createdDate, type: "Leveransplan",
      event: `Plan skapad av ${item.attestant}`, object: `${item.id} – ${item.material}`,
      material: item.material, siteId: item.siteId, site: siteName(item.siteId),
      quantity: "", unit: "", status: item.status === "open" ? "Öppen" : "Stängd",
      collection: "deliveryPlans", recordId: item.id
    });
    if (item.closedDate) events.push({
      timestamp: datedTimestamp(item.closedDate, item.closedAt, "18:00:00"), date: item.closedDate, type: "Leveransplan",
      event: "Plan stängd", object: `${item.id} – ${item.material}`, material: item.material,
      siteId: item.siteId, site: siteName(item.siteId), quantity: "", unit: "", status: "Stängd",
      collection: "deliveryPlans", recordId: item.id
    });
  });
  state.withdrawals.forEach((item) => {
    const stock = parseStockKey(item.stockKey);
    const isAdjustment = item.kind === "measurement-adjustment";
    events.push({
      timestamp: datedTimestamp(item.date, item.createdAt, "12:00:00"), date: item.date, type: isAdjustment ? "Inmätning" : "Uttag",
      event: isAdjustment ? item.use : `${item.use} till ${item.recipient}`, object: `${item.id} - ${stock.material}`,
      material: stock.material, siteId: stock.siteId, site: siteName(stock.siteId),
      quantity: isAdjustment ? Number(item.quantity) : -Number(item.quantity), unit: stock.unit, status: isAdjustment ? "Justerat" : "Registrerat",
      collection: "withdrawals", recordId: item.id
    });
  });  state.treatments.forEach((item) => events.push({
    timestamp: datedTimestamp(item.date, item.createdAt, "14:00:00"), date: item.date, type: "Behandling",
    event: `${item.process} till produkt`, object: item.id, material: parseStockKey(item.stockKey).material,
    siteId: parseStockKey(item.stockKey).siteId, site: siteName(parseStockKey(item.stockKey).siteId),
    quantity: "", unit: "", status: "Genomförd", collection: "treatments", recordId: item.id
  }));
  state.samples.forEach((item) => events.push({
    timestamp: datedTimestamp(item.date, item.createdAt, "15:00:00"), date: item.date, type: item.type === "Kompletterande provkrav" ? "Provkrav" : "Provresultat",
    event: item.type, object: item.targetKey, material: "", siteId: "", site: "",
    quantity: "", unit: "", status: item.requiresAdditionalSampling ? "Åtgärd krävs" : item.classification,
    collection: "samples", recordId: item.id
  }));
  state.needs.forEach((item) => events.push({
    timestamp: datedTimestamp(inferredRecordDate(item), item.createdAt, "09:00:00"), date: inferredRecordDate(item),
    type: "Behov", event: "Behov registrerat", object: `${item.id} – ${item.project}`,
    material: item.material, siteId: "", site: "", quantity: item.quantity, unit: item.unit,
    status: item.status, collection: "needs", recordId: item.id
  }));
  state.auditLog.forEach((item) => events.push({
    timestamp: item.timestamp, date: item.timestamp.slice(0, 10), type: "Rättelse",
    event: `${item.action}: ${item.reason}`, object: `${item.collection}/${item.recordId}`,
    material: "", siteId: "", site: "", quantity: "", unit: "", status: item.user,
    collection: item.collection, recordId: item.recordId
  }));
  return events;
}

function renderRecentEvents() {
  const typeFilter = document.querySelector("#eventTypeFilter");
  const statusFilter = document.querySelector("#eventStatusFilter");
  const siteFilter = document.querySelector("#eventSiteFilter");
  const allEvents = systemEvents();
  const currentType = typeFilter.value || "all";
  const currentStatus = statusFilter.value || "all";
  const currentSite = siteFilter.value || "all";
  typeFilter.replaceChildren(option("all", "Alla händelser"), ...[...new Set(allEvents.map((item) => item.type))].sort().map((value) => option(value)));
  statusFilter.replaceChildren(option("all", "Alla statusar"), ...[...new Set(allEvents.map((item) => item.status).filter(Boolean))].sort().map((value) => option(value)));
  fillSiteSelect(siteFilter, true);
  if ([...typeFilter.options].some((item) => item.value === currentType)) typeFilter.value = currentType;
  if ([...statusFilter.options].some((item) => item.value === currentStatus)) statusFilter.value = currentStatus;
  if ([...siteFilter.options].some((item) => item.value === currentSite)) siteFilter.value = currentSite;

  const dateFrom = document.querySelector("#eventDateFrom").value;
  const dateTo = document.querySelector("#eventDateTo").value;
  const search = document.querySelector("#eventSearch").value.trim().toLowerCase();
  const sort = document.querySelector("#eventSort").value;
  const rows = allEvents
    .filter((item) => !dateFrom || item.date >= dateFrom)
    .filter((item) => !dateTo || item.date <= dateTo)
    .filter((item) => typeFilter.value === "all" || item.type === typeFilter.value)
    .filter((item) => statusFilter.value === "all" || item.status === statusFilter.value)
    .filter((item) => siteFilter.value === "all" || item.siteId === siteFilter.value)
    .filter((item) => !search || [item.type, item.event, item.object, item.material, item.site, item.status].join(" ").toLowerCase().includes(search))
    .sort((a, b) => {
      if (sort === "date-asc") return a.timestamp.localeCompare(b.timestamp);
      if (sort === "type-asc") return a.type.localeCompare(b.type, "sv") || b.timestamp.localeCompare(a.timestamp);
      if (sort === "site-asc") return a.site.localeCompare(b.site, "sv") || b.timestamp.localeCompare(a.timestamp);
      return b.timestamp.localeCompare(a.timestamp);
    });
  const body = document.querySelector("#recentEvents");
  body.replaceChildren();
  document.querySelector("#eventCount").textContent = `${rows.length} av ${allEvents.length} händelser`;
  rows.forEach((item) => {
    const row = document.createElement("tr");
    const actions = currentUser?.role === "anlaggningsansvarig"
      ? `${item.collection && item.recordId ? `<button class="chip-button" data-view-event-collection="${item.collection}" data-view-event-id="${item.recordId}" type="button">Visa</button>` : ""}${item.pendingReceipt ? `<button class="chip-button" data-approve="${item.recordId}" type="button">Attestera</button><button class="chip-button danger-button" data-reject="${item.recordId}" type="button">Avvisa</button>` : ""}${item.collection && item.recordId ? `<button class="chip-button" data-edit-collection="${item.collection}" data-edit-id="${item.recordId}" type="button">Redigera</button>` : ""}`
      : `${item.collection && item.recordId ? `<button class="chip-button" data-view-event-collection="${item.collection}" data-view-event-id="${item.recordId}" type="button">Visa</button>` : ""}`;
    const displayDate = item.timestamp.includes("T") && item.timestamp.length > 10 ? `${item.date}${item.timestamp.includes(":") && !item.timestamp.endsWith("T12:00:00") ? ` ${item.timestamp.slice(11, 16)}` : ""}` : item.date;
    row.innerHTML = `<td>${displayDate}</td><td>${item.type}</td><td>${item.event}</td><td>${item.object}</td><td>${item.site || "–"}</td><td>${item.quantity === "" ? "–" : `${formatNumber(item.quantity)} ${item.unit}`}</td><td>${item.status || "–"}</td><td><div class="table-actions">${actions}</div></td>`;
    body.append(row);
  });
}

function renderPlanList() {
  const container = document.querySelector("#planList");
  const plans = [...state.deliveryPlans].sort((a, b) => b.createdDate.localeCompare(a.createdDate));
  container.replaceChildren();
  if (!plans.length) return renderEmpty(container);
  plans.forEach((plan) => {
    const delivered = state.receipts
      .filter((receipt) => receipt.planId === plan.id && receipt.attestStatus !== "rejected")
      .reduce((sum, receipt) => sum + Number(receipt.quantity), 0);
    const deliveries = state.receipts
      .filter((receipt) => receipt.planId === plan.id && receipt.attestStatus !== "rejected").length;
    const hasSamplingRequirement = !isSamplingApplicable(plan) || Boolean(plan.samplingLevel || plan.samplingOther);
    const sampleText = plan.samplingResultFile ? `<span class="status ok">Färdigt prov bifogat</span><span>${escapeHtml(plan.samplingResultFile)}</span>` : plan.samplingTiming === "after" ? `<span class="status wait">Högen inväntar provsvar</span>` : "";
    const row = document.createElement("article");
    row.className = "item";
    row.innerHTML = `<div class="item-header"><strong>${plan.id} – ${plan.material}</strong><span class="status ${plan.status === "open" ? "ok" : "wait"}">${plan.status === "open" ? "Öppen" : "Stängd"}</span></div>
      <div class="meta"><span>${siteName(plan.siteId)}</span>${plan.wasteCode ? `<span>${plan.wasteCode}</span>` : ""}<span>${plan.origin}</span><span>${plan.carrier}</span><span>${plan.pile}</span>${isSamplingApplicable(plan) ? `<span class="status ${hasSamplingRequirement ? "ok" : "stop"}">${hasSamplingRequirement ? "Provkrav angivet" : "Provtagningskrav saknas"}</span><span>${samplingRequirementLabel(plan.samplingLevel, plan.samplingOther)}</span>${sampleText}` : ""}<span>Attest: ${plan.attestant}</span><span>${deliveries} leverans(er), ${formatNumber(delivered)} ton</span></div>
      <div class="inline-actions">${plan.status === "open" ? `<button class="chip-button danger-button" data-close-plan="${plan.id}" type="button">Stäng planen</button>` : ""}<button class="chip-button" data-edit-collection="deliveryPlans" data-edit-id="${plan.id}" type="button">Redigera</button></div>`;
    container.append(row);
  });
}

function sampleInfoForStock(stock) {
  const receiptIds = new Set(stock.receiptIds);
  const samples = state.samples
    .filter((sample) => {
      if (sample.type === "Kompletterande provkrav") return false;
      if (receiptIds.has(sample.targetKey)) return true;
      if (sample.targetKey === stock.key) return true;
      const grouped = getStock().find((item) => item.key === sample.targetKey);
      return grouped?.receiptIds?.some((id) => receiptIds.has(id));
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const latest = samples[0];
  if (latest) {
    return {
      id: latest.id,
      label: `${latest.classification || "Prov registrerat"}${latest.reportFile ? `, ${latest.reportFile}` : ""}`,
      file: latest.reportFile || "",
      use: latest.approvedUse || "Godkänd användning saknas i provregistreringen.",
      date: latest.date
    };
  }
  const receiptWithResult = stock.receiptIds
    .map((id) => state.receipts.find((item) => item.id === id))
    .filter(Boolean)
    .find((receipt) => receipt.samplingResultFile);
  if (receiptWithResult) {
    return {
      id: "",
      label: `${receiptWithResult.samplingLevel || "Prov registrerat"}, ${receiptWithResult.samplingResultFile}`,
      file: receiptWithResult.samplingResultFile || "",
      use: receiptWithResult.samplingOther || "Godkänd användning saknas i provregistreringen.",
      date: receiptWithResult.samplingResultDate || ""
    };
  }
  return null;
}

function stockActionButtons(stock) {
  const actions = [];
  const receipts = stock.receiptIds.map((id) => state.receipts.find((item) => item.id === id)).filter(Boolean);
  receipts.filter((receipt) => receipt.attestStatus === "pending").forEach((receipt) => {
    actions.push(`<button class="chip-button" data-approve="${receipt.id}" type="button">Attestera ${receipt.id}</button>`);
    actions.push(`<button class="chip-button danger-button" data-reject="${receipt.id}" type="button">Avvisa</button>`);
  });
  const needsSample = receipts.find((receipt) => samplingState(receipt).level !== "ok");
  if (needsSample) actions.push(`<button class="chip-button" data-register-sample="${stock.key}" type="button">Registrera prov</button>`);
  if (currentUser?.role === "anlaggningsansvarig") actions.push(`<button class="chip-button" data-measure-stock="${stock.key}" type="button">Uppdatera mängd</button>`);
  if (receipts[0]) actions.push(`<button class="chip-button" data-edit-collection="receipts" data-edit-id="${receipts[0].id}" type="button">Redigera mottagning</button>`);
  return actions.length ? `<div class="inline-actions">${actions.join("")}</div>` : "";
}

function stockSamplingStatus(stock, sampleInfo) {
  const receipts = stock.receiptIds.map((id) => state.receipts.find((item) => item.id === id)).filter(Boolean);
  if (sampleInfo) return { label: "Provsvar finns", level: "ok" };
  if (receipts.some((receipt) => planAllowsPileBeforeSample(receipt))) {
    return { label: "Provsvar saknas", level: "stop" };
  }
  if (receipts.some((receipt) => samplingState(receipt).level !== "ok")) {
    return { label: "Prov behöver kompletteras", level: "stop" };
  }
  return { label: "Prov ej aktuellt", level: "ok" };
}

function renderStockList() {
  const container = document.querySelector("#stockList");
  const selected = document.querySelector("#inventorySiteFilter").value;
  const type = document.querySelector("#inventoryTypeFilter").value;
  const grouping = document.querySelector("#inventoryGroupFilter").value;
  let rows = getStock()
    .filter((item) => selected === "all" || item.siteId === selected)
    .filter((item) => type === "all" || (type === "waste" ? item.legalStatus === "waste" : item.legalStatus !== "waste"));
  if (grouping === "code") {
    const grouped = new Map();
    rows.forEach((stock) => {
      const label = stock.legalStatus === "waste" ? stock.wasteCode : stock.material;
      const key = `${stock.siteId}|${stock.legalStatus}|${label}|${stock.unit}`;
      const current = grouped.get(key) ?? { ...stock, pile: label, quantity: 0, receiptIds: [], storagePurposes: new Set(), needIds: new Set(), wasteCodes: new Set() };
      current.quantity += stock.quantity;
      current.receiptIds.push(...stock.receiptIds);
      stock.storagePurposes.forEach((value) => current.storagePurposes.add(value));
      stock.needIds.forEach((value) => current.needIds.add(value));
      stock.wasteCodes.forEach((value) => current.wasteCodes.add(value));
      grouped.set(key, current);
    });
    rows = [...grouped.values()];
  }
  container.replaceChildren();
  if (!rows.length) return renderEmpty(container);
  rows.forEach((stock) => {
    const deadline = storageDeadline(stock);
    const row = document.createElement("article");
    row.className = "stock-card";
    const purposes = [...stock.storagePurposes].map((value) => ({ reuse: "Återanvändning/återvinning", disposal: "Deponi", product: "Till produkt" })[value] ?? value).join(", ");
    const sampleInfo = sampleInfoForStock(stock);
    const sampleStatus = stockSamplingStatus(stock, sampleInfo);
    const sampleAction = sampleInfo?.id
      ? ` <button class="chip-button" data-view-event-collection="samples" data-view-event-id="${sampleInfo.id}" type="button">Visa prov/PDF</button>`
      : "";
    row.innerHTML = `<div class="stock-header"><strong>${stock.pile}</strong><span class="status ok">${statusLabel(stock.legalStatus)}</span><span class="status ${sampleStatus.level}">${sampleStatus.label}</span></div>
      <div class="meta"><span>${siteName(stock.siteId)}</span><span>${stock.material}</span><span>${formatNumber(stock.quantity)} ${stock.unit}</span><span>${stock.receiptIds.length} mottagning(ar), sammanslagen total</span>${stock.wasteCodes.size ? `<span>Koder: ${[...stock.wasteCodes].join(", ")}</span>` : ""}${purposes ? `<span>Lagringsändamål: ${purposes}</span>` : ""}${deadline ? `<span>Slutdatum mellanlagring: ${deadline}</span>` : "<span>Ingen lagringstidsgräns registrerad</span>"}</div>
      <div class="stock-detail"><strong>Provresultat</strong><span>${sampleInfo ? `${sampleInfo.label}${sampleInfo.date ? ` (${sampleInfo.date})` : ""}. Godkänd användning: ${sampleInfo.use}${sampleAction}` : "Inget provresultat är kopplat till högen ännu."}</span></div>
      ${stockActionButtons(stock)}`;
    container.append(row);
  });
}
function renderNeeds() {
  const container = document.querySelector("#needList");
  container.replaceChildren();
  if (!state.needs.length) return renderEmpty(container);
  [...state.needs].sort((a, b) => a.deadline.localeCompare(b.deadline)).forEach((need) => {
    const balance = getNeedBalance(need);
    const covered = Math.min(100, balance.available / Number(need.quantity) * 100);
    const row = document.createElement("article");
    row.className = "need-card";
    row.innerHTML = `<div class="stock-header"><strong>${need.project}</strong><span class="status ${balance.gap ? "wait" : "ok"}">${balance.gap ? "Ej täckt" : "Täckt"}</span></div>
      <div class="meta"><span>${need.material}</span><span>${need.requiredClass}</span><span>Senast ${need.deadline}</span><span>${need.status}</span>${need.caseNumber ? `<span>Diarienummer: ${need.caseNumber}</span>` : ""}${need.attachments?.length ? `<span>Bilagor: ${need.attachments.join(", ")}</span>` : ""}</div>
      <div class="balance-grid"><div class="progress-track"><div class="progress-fill" style="width:${covered}%"></div></div>
      <div class="balance-row"><span>Behov</span><strong>${formatNumber(need.quantity)} ${need.unit}</strong></div>
      <div class="balance-row"><span>Matchande lager</span><strong>${formatNumber(balance.available)} ${need.unit}</strong></div>
      <div class="balance-row"><span>Kvar</span><strong>${formatNumber(balance.gap)} ${need.unit}</strong></div></div>
      <div class="inline-actions"><button class="chip-button" data-edit-collection="needs" data-edit-id="${need.id}" type="button">Redigera</button></div>`;
    container.append(row);
  });
}

function renderPermits() {
  const permitList = document.querySelector("#permitList");
  permitList.replaceChildren();
  const year = today.getFullYear();
  state.sites.forEach((site) => {
    const row = document.createElement("article");
    row.className = "permit-card";
    const responsible = escapeHtml(site.permitResponsible || "Ej angiven");
    const delegations = (site.responsibilityDelegations ?? []).map((delegation) => {
      const scopes = [
        ...(delegation.wasteCodes ?? []),
        ...(delegation.materials ?? [])
      ].join(", ");
      return `<span>Delegerat: <strong>${escapeHtml(delegation.name)}</strong> – ${escapeHtml(delegation.label || scopes || "hela anläggningen")}${scopes ? ` (${escapeHtml(scopes)})` : ""}</span>`;
    }).join(" · ");
    const limits = Object.entries(site.limits).map(([code, limit]) => {
      const shared = site.sharedLimits.find((item) => item.codes.includes(code));
      const received = annualReceived(site.id, code, year);
      const remaining = Math.max(0, Number(limit) - received);
      return `<span><strong>${code}</strong>: ${formatNumber(received)} / ${formatNumber(limit)} ton mottaget ${year}. Kvar: ${formatNumber(remaining)} ton${shared ? " (ingår i gemensamt tak)" : ""}</span>`;
    }).join(" · ");
    const sharedLimits = site.sharedLimits.map((shared) => {
      const received = shared.codes.reduce((sum, code) => sum + annualReceived(site.id, code, year), 0);
      return `<span><strong>Gemensamt ${shared.codes.join(" + ")}</strong>: ${formatNumber(received)} / ${formatNumber(shared.limit)} ton mottaget ${year}. Kvar: ${formatNumber(Math.max(0, shared.limit - received))} ton</span>`;
    }).join(" · ");
    row.innerHTML = `<strong>${site.name}</strong><div class="meta"><span>Övergripande ansvar enligt miljötillstånd/anmälan: <strong>${responsible}</strong></span>${delegations ? ` · ${delegations}` : ""} · ${limits}${sharedLimits ? ` · ${sharedLimits}` : ""}</div>`;
    permitList.append(row);
  });
  const catalogList = document.querySelector("#catalogList");
  catalogList.replaceChildren(...materials.map((item) => {
    const row = document.createElement("article");
    row.className = "catalog-card";
    row.innerHTML = `<strong>${item.name}</strong><div class="meta">Enhet: ${item.unit}</div>`;
    return row;
  }));
}

function reportRows(filters = null) {
  const form = filters ?? Object.fromEntries(new FormData(els.reportForm).entries());
  return state.receipts
    .filter((item) => item.attestStatus !== "rejected")
    .filter((item) => !form.dateFrom || item.date >= form.dateFrom)
    .filter((item) => !form.dateTo || item.date <= form.dateTo)
    .filter((item) => !form.siteId || form.siteId === "all" || item.siteId === form.siteId)
    .filter((item) => !form.legalStatus || form.legalStatus === "all" || item.legalStatus === form.legalStatus)
    .filter((item) => !form.wasteCode || form.wasteCode === "all" || item.wasteCode === form.wasteCode)
    .filter((item) => !form.material || form.material === "all" || item.material === form.material)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function renderReport(filters = null) {
  const activeFilters = filters ?? Object.fromEntries(new FormData(els.reportForm).entries());
  const rows = reportRows(activeFilters);
  const body = document.querySelector("#reportRows");
  body.replaceChildren();
  rows.forEach((item) => {
    const row = document.createElement("tr");
    row.innerHTML = `<td>${item.date}</td><td>${siteName(item.siteId)}</td><td>${statusLabel(item.legalStatus)}</td><td>${item.wasteCode || "Produkt"}</td><td>${item.material}</td><td>${formatNumber(item.quantity)} ${item.unit}</td>`;
    body.append(row);
  });
  const totals = new Map();
  rows.forEach((item) => totals.set(item.unit, (totals.get(item.unit) ?? 0) + Number(item.quantity)));
  const volume = rows.reduce((sum, item) => sum + Number(item.volumeM3 || 0), 0);
  const codeTotals = new Map();
  rows.filter((item) => item.legalStatus === "waste").forEach((item) => {
    const key = `${item.siteId}|${item.wasteCode}`;
    codeTotals.set(key, (codeTotals.get(key) ?? 0) + Number(item.quantity));
  });
  const utilization = [...codeTotals].map(([key, value]) => {
    const [siteId, code] = key.split("|");
    const sameYear = activeFilters.dateFrom?.slice(0, 4) === activeFilters.dateTo?.slice(0, 4);
    const limit = sameYear ? state.sites.find((site) => site.id === siteId)?.limits[code] : null;
    return `<span>${siteName(siteId)} ${code}: ${formatNumber(value)}${limit ? ` / ${formatNumber(limit)} ton` : " ton"}</span>`;
  }).join("");
  document.querySelector("#reportSummary").innerHTML = `<strong>${rows.length} inleveranser</strong>${[...totals].map(([unit, value]) => `<span>${formatNumber(value)} ${unit}</span>`).join("")}${volume ? `<span>${formatNumber(volume)} m³</span>` : ""}${utilization}`;
}

function renderAll() {
  ["#dashboardSiteFilter", "#inventorySiteFilter"].forEach((selector) => fillSiteSelect(document.querySelector(selector), true));
  fillFormOptions();
  renderMetrics();
  renderBars();
  renderAlerts();
  renderRecentEvents();
  renderPlanList();
  renderStockList();
  renderNeeds();
  renderReport();
  renderPermits();
  renderUserPermissionList();
  applyAccess();
  applyReceiptMode();
}

function applyReceiptMode() {
  const active = document.querySelector("[data-receipt-mode].active") ?? document.querySelector('[data-receipt-mode="new"]');
  const mode = active?.dataset.receiptMode ?? "new";
  document.querySelectorAll("[data-receipt-mode]").forEach((item) => item.classList.toggle("active", item.dataset.receiptMode === mode));
  els.plannedReceiptForm.hidden = mode !== "planned";
  els.receiptForm.hidden = mode !== "new";
  const quickActions = document.querySelector(".quick-actions.receipt-mode-panel");
  if (quickActions) quickActions.hidden = mode !== "new" || currentUser?.role !== "anlaggningsansvarig";
}

function nextId(prefix, collection) {
  return `${prefix}-${today.getFullYear()}-${String(collection.length + 1).padStart(3, "0")}`;
}

function compatiblePile(data) {
  return approvedReceipts()
    .filter((item) => item.siteId === data.siteId && item.pile.trim().toLowerCase() === data.pile.trim().toLowerCase())
    .every((item) =>
      item.material === data.material &&
      (item.wasteCode || "") === (data.wasteCode || "") &&
      item.legalStatus === data.legalStatus &&
      item.unit === data.unit
    );
}

function migrateStockKey(oldKey, newKey) {
  if (oldKey === newKey) return;
  state.withdrawals
    .filter((item) => item.stockKey === oldKey)
    .forEach((item) => { item.stockKey = newKey; });
}

function setUserAdminStatus(message, tone = "") {
  const status = document.querySelector("#userAdminStatus");
  if (!status) return;
  status.textContent = message;
  status.dataset.tone = tone;
}

async function userAdminRequest(method, body) {
  if (!window.massvisAuth?.enabled || !window.massvisAuth.accessToken()) {
    throw new Error("Användaradmin kräver inloggning via Supabase.");
  }

  const headers = {
    Authorization: `Bearer ${window.massvisAuth.accessToken()}`
  };
  const options = { method, headers };

  if (body) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const response = await fetch("/api/admin-users", options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Användaråtgärden misslyckades.");
  return result;
}

function appendRoleOptions(select, selectedRole) {
  Object.entries(roleLabels).forEach(([value, label]) => {
    const optionElement = option(value, label);
    optionElement.selected = value === selectedRole;
    select.append(optionElement);
  });
}

function samePersonName(left, right) {
  return normalizeName(left).toLowerCase() === normalizeName(right).toLowerCase();
}

function delegationScopeLabel(delegation) {
  const parts = [
    ...(delegation.wasteCodes ?? []).map((code) => `Kod ${code}`),
    ...(delegation.materials ?? []).map((material) => `Material ${material}`),
    ...(delegation.legalStatuses ?? []).map((status) => statusLabel(status))
  ];
  return parts.join(", ") || "hela anläggningen";
}

function userSpecialPermissions(name) {
  const permissions = [];
  state.sites.forEach((site) => {
    if (samePersonName(site.permitResponsible, name)) {
      permissions.push({
        kind: "Övergripande",
        text: `${site.name}: hela anläggningen enligt miljötillstånd/anmälan`
      });
    }
    (site.responsibilityDelegations ?? [])
      .filter((delegation) => samePersonName(delegation.name, name))
      .forEach((delegation) => {
        const scope = delegationScopeLabel(delegation);
        permissions.push({
          kind: "Delegerat",
          text: `${site.name}: ${delegation.label || scope}${scope ? ` (${scope})` : ""}`
        });
      });
  });
  return permissions;
}

function userSpecialPermissionHtml(name) {
  const permissions = userSpecialPermissions(name);
  if (!permissions.length) return `<span class="muted-text">Ingen särskild mottagningsdelegation</span>`;
  return permissions.map((permission) =>
    `<span class="permission-chip"><strong>${escapeHtml(permission.kind)}</strong>${escapeHtml(permission.text)}</span>`
  ).join("");
}

function knownUserForName(name) {
  return knownUsers.find((user) => samePersonName(user.name, name) || samePersonName(user.email, name));
}

function personRoleText(name) {
  const user = knownUserForName(name);
  const person = (state.people ?? []).find((item) => samePersonName(item.name, name));
  const userRole = user?.role ? roleLabels[user.role] : "";
  return uniqueValues([userRole, person?.role]).join(" · ") || "Särskild behörighet";
}

function renderUserPermissionList() {
  if (!els.userPermissionList) return;
  const names = uniqueValues([
    ...knownUsers.map((user) => user.name || user.email),
    ...(state.people ?? []).map((person) => person.name),
    ...state.sites.map((site) => site.permitResponsible),
    ...state.sites.flatMap((site) => site.responsibilityDelegations ?? []).map((delegation) => delegation.name)
  ]).filter((name) => userSpecialPermissions(name).length);

  els.userPermissionList.replaceChildren();
  if (!names.length) return renderEmpty(els.userPermissionList);

  names.forEach((name) => {
    const row = document.createElement("article");
    row.className = "permission-card";
    row.innerHTML = `
      <div class="item-header"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(personRoleText(name))}</span></div>
      <div class="permission-stack">${userSpecialPermissionHtml(name)}</div>
    `;
    els.userPermissionList.append(row);
  });
}

function renderUserAdminList(users = [], currentUserId = "") {
  els.userAdminRows.replaceChildren();

  if (!users.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 5;
    cell.textContent = "Inga användare hittades.";
    row.append(cell);
    els.userAdminRows.append(row);
    renderUserPermissionList();
    return;
  }

  users.forEach((user) => {
    const isCurrentUser = user.user_id === currentUserId;
    const row = document.createElement("tr");
    row.dataset.userId = user.user_id;

    const nameCell = document.createElement("td");
    nameCell.textContent = user.name || "-";
    if (isCurrentUser) {
      const marker = document.createElement("span");
      marker.className = "status ok";
      marker.textContent = "Du";
      nameCell.append(" ", marker);
    }

    const emailCell = document.createElement("td");
    emailCell.textContent = user.email || "-";

    const roleCell = document.createElement("td");
    const roleSelect = document.createElement("select");
    roleSelect.className = "user-role-select";
    roleSelect.dataset.userRoleSelect = user.user_id;
    roleSelect.disabled = isCurrentUser;
    appendRoleOptions(roleSelect, user.role);
    roleCell.append(roleSelect);

    const permissionCell = document.createElement("td");
    permissionCell.innerHTML = `<div class="permission-stack compact">${userSpecialPermissionHtml(user.name || user.email)}</div>`;

    const actionCell = document.createElement("td");
    const actions = document.createElement("div");
    actions.className = "table-actions user-admin-actions";

    const saveButton = document.createElement("button");
    saveButton.className = "chip-button";
    saveButton.dataset.saveUserRole = user.user_id;
    saveButton.type = "button";
    saveButton.textContent = "Spara roll";
    saveButton.disabled = isCurrentUser;

    const deleteButton = document.createElement("button");
    deleteButton.className = "chip-button danger-button";
    deleteButton.dataset.deleteUser = user.user_id;
    deleteButton.dataset.userEmail = user.email || "";
    deleteButton.type = "button";
    deleteButton.textContent = "Ta bort";
    deleteButton.disabled = isCurrentUser;

    if (isCurrentUser) {
      saveButton.title = "Du kan inte ändra din egen roll här.";
      deleteButton.title = "Du kan inte ta bort användaren du själv är inloggad med.";
    }

    actions.append(saveButton, deleteButton);
    actionCell.append(actions);
    row.append(nameCell, emailCell, roleCell, permissionCell, actionCell);
    els.userAdminRows.append(row);
  });
  renderUserPermissionList();
}

async function loadUserAdminList({ silent = false } = {}) {
  if (currentUser?.role !== "anlaggningsansvarig") return;

  try {
    if (!silent) setUserAdminStatus("Hämtar användare...");
    const result = await userAdminRequest("GET");
    knownUsers = result.users || [];
    renderUserAdminList(result.users || [], result.currentUserId);
    fillFormOptions();
    if (!silent) setUserAdminStatus("");
  } catch (error) {
    setUserAdminStatus(error.message || "Kunde inte hämta användare.", "error");
  }
}

function findUserRoleSelect(userId) {
  return [...document.querySelectorAll("[data-user-role-select]")]
    .find((select) => select.dataset.userRoleSelect === userId);
}

async function updateUserAdminRole(userId) {
  const select = findUserRoleSelect(userId);
  if (!select) return;

  try {
    setUserAdminStatus("Sparar roll...");
    await userAdminRequest("PATCH", { userId, role: select.value });
    await loadUserAdminList({ silent: true });
    setUserAdminStatus("Rollen är uppdaterad.", "success");
  } catch (error) {
    setUserAdminStatus(error.message || "Kunde inte uppdatera rollen.", "error");
  }
}

async function deleteAdminUser(userId, email) {
  if (!confirm(`Ta bort ${email || "användaren"}? Kontot tas bort från Supabase Auth och appens behörighetsprofil.`)) return;

  try {
    setUserAdminStatus("Tar bort användare...");
    await userAdminRequest("DELETE", { userId });
    await loadUserAdminList({ silent: true });
    setUserAdminStatus("Användaren är borttagen.", "success");
  } catch (error) {
    setUserAdminStatus(error.message || "Kunde inte ta bort användaren.", "error");
  }
}

async function submitUserAdmin(event) {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;

  const form = event.currentTarget;
  const submitButton = form.querySelector("button[type='submit']");
  const data = Object.fromEntries(new FormData(form).entries());
  data.email = data.email.trim();
  data.name = data.name.trim();
  data.temporaryPassword = data.temporaryPassword.trim();

  if (!window.massvisAuth?.enabled || !window.massvisAuth.accessToken()) {
    setUserAdminStatus("Användaradmin kräver inloggning via Supabase.", "error");
    return;
  }

  try {
    submitButton.disabled = true;
    setUserAdminStatus("Skapar användare...");
    const response = await fetch("/api/admin-users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${window.massvisAuth.accessToken()}`
      },
      body: JSON.stringify(data)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Kunde inte skapa användaren.");
    form.reset();
    await loadUserAdminList({ silent: true });
    setUserAdminStatus(`${result.name || data.name} skapad med rollen ${roleLabels[result.role || data.role]}.`, "success");
  } catch (error) {
    setUserAdminStatus(error.message || "Kunde inte skapa användaren.", "error");
  } finally {
    submitButton.disabled = false;
  }
}

els.navTabs.forEach((tab) => tab.addEventListener("click", () => {
  const viewId = tab.dataset.view;
  switchView(viewId);
  if (viewId === "users-admin") loadUserAdminList({ silent: true });
}));

document.querySelectorAll("[data-open-view]").forEach((button) => button.addEventListener("click", () => {
  switchView(button.dataset.openView);
}));

document.querySelectorAll("[data-receipt-mode]").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll("[data-receipt-mode]").forEach((item) => item.classList.toggle("active", item === button));
  applyReceiptMode();
}));

document.querySelectorAll("#dashboardSiteFilter, #inventorySiteFilter")
  .forEach((select) => select.addEventListener("change", renderAll));
document.querySelectorAll("#eventDateFrom, #eventDateTo, #eventTypeFilter, #eventSiteFilter, #eventStatusFilter, #eventSearch, #eventSort")
  .forEach((element) => element.addEventListener(element.tagName === "INPUT" ? "input" : "change", renderRecentEvents));
document.querySelector("#clearEventFilters").addEventListener("click", () => {
  document.querySelector("#eventDateFrom").value = "";
  document.querySelector("#eventDateTo").value = "";
  document.querySelector("#eventTypeFilter").value = "all";
  document.querySelector("#eventSiteFilter").value = "all";
  document.querySelector("#eventStatusFilter").value = "all";
  document.querySelector("#eventSearch").value = "";
  document.querySelector("#eventSort").value = "date-desc";
  renderRecentEvents();
});
document.querySelectorAll("#inventoryTypeFilter, #inventoryGroupFilter")
  .forEach((select) => select.addEventListener("change", renderStockList));

els.receiptForm.elements.siteId.addEventListener("change", refreshReceiptFields);
els.receiptForm.elements.legalStatus.addEventListener("change", refreshReceiptFields);
els.receiptForm.elements.material.addEventListener("change", refreshReceiptFields);
els.receiptForm.elements.wasteCode.addEventListener("change", refreshReceiptFields);
els.planForm.elements.siteId.addEventListener("change", refreshPlanFields);
els.planForm.elements.legalStatus.addEventListener("change", refreshPlanFields);
els.planForm.elements.wasteCode.addEventListener("change", refreshPlanFields);
els.planForm.elements.material.addEventListener("change", refreshPlanFields);
els.planForm.elements.samplingLevel.addEventListener("change", refreshPlanFields);
els.fieldNewForm.elements.siteId.addEventListener("change", refreshFieldNewCodes);
els.fieldNewForm.elements.legalStatus.addEventListener("change", refreshFieldNewCodes);
els.fieldNewForm.elements.wasteCode.addEventListener("change", refreshFieldNewCodes);
els.fieldNewForm.elements.material.addEventListener("change", refreshFieldNewCodes);
els.fieldPlannedForm.elements.planId.addEventListener("change", renderFieldPlanPreview);
els.needForm.elements.material.addEventListener("change", () => {
  els.needForm.elements.unit.value = materialUnit(els.needForm.elements.material.value);
});

const presets = {
  waste: { legalStatus: "waste", material: "Jord", storagePurpose: "reuse" },
  byproduct: { legalStatus: "byproduct", material: "Jord" },
  product: { legalStatus: "product", material: "Makadam" }
};

document.querySelectorAll("[data-preset]").forEach((button) => button.addEventListener("click", () => {
  Object.entries(presets[button.dataset.preset]).forEach(([name, value]) => {
    els.receiptForm.elements[name].value = value;
  });
  refreshReceiptFields();
}));

els.planForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.planForm).entries());
  const planSampleFile = els.planForm.elements.samplingResultFile.files[0]?.name ?? "";
  data.samplingResultFile = planSampleFile;
  if (data.legalStatus !== "waste") data.wasteCode = "";
  data.unit = data.legalStatus === "waste" ? "ton" : materialUnit(data.material);
  if (data.legalStatus === "product") {
    data.samplingLevel = "";
    data.samplingOther = "";
    data.samplingReason = "";
  }
  if (!requireAuthorizedResponsible(data.attestant, data)) return;
  if (data.legalStatus !== "waste" && !data.needId) {
    alert("Biprodukt och inköpt produkt måste kopplas till ett öppet behov.");
    return;
  }
  if (data.legalStatus === "byproduct" && !data.holderAssessment.trim()) {
    alert("En planerad biprodukt måste kopplas till ett öppet behov och innehålla en dokumenterad biproduktbedömning.");
    return;
  }
  const hasPlanSample = Boolean(data.samplingResultFile?.trim());
  if (isSamplingApplicable(data) && data.samplingTiming === "before" && !hasPlanSample && data.samplingLevel !== "none") {
    alert("När färdigt provresultat finns ska provresultatet bifogas redan i leveransplanen.");
    return;
  }
  if (isSamplingApplicable(data) && !data.samplingLevel && !data.samplingOther.trim() && !hasPlanSample) {
    alert("Ange provkrav, provresultat eller underlag för den planerade högen.");
    return;
  }
  if (data.samplingLevel === "none" && !data.samplingReason.trim()) {
    alert("Motivering krävs när provtagning inte bedöms vara nödvändig.");
    return;
  }
  if (!isSamplingApplicable(data)) {
    data.samplingLevel = "";
    data.samplingOther = "";
    data.samplingReason = "";
    data.samplingTiming = "";
    data.samplingResultFile = "";
    data.samplingApprovedUse = "";
  }
  if (hasPlanSample && !data.samplingLevel) data.samplingLevel = "representative";
  data.samplingResultFile = data.samplingResultFile?.trim() ?? "";
  data.samplingApprovedUse = data.samplingApprovedUse?.trim() ?? '';
  data.id = nextId("LP", state.deliveryPlans);
  data.createdDate = dateString();
  data.createdAt = new Date().toISOString();
  data.status = "open";
  state.deliveryPlans.push(data);
  saveState();
  els.planForm.reset();
  renderAll();
});

function registerPlannedDelivery(entry) {
  const plan = state.deliveryPlans.find((item) => item.id === entry.planId && item.status === "open");
  if (!plan) {
    alert("Leveransplanen är inte längre öppen.");
    return false;
  }
  const deliveryNumber = state.receipts.filter((item) => item.planId === plan.id).length + 1;
  const receipt = {
    ...plan,
    id: nextId("M", state.receipts),
    planId: plan.id,
    date: entry.date,
    createdAt: new Date().toISOString(),
    quantity: Number(entry.quantity),
    volumeM3: Number(entry.volumeM3 || 0),
    unit: plan.unit || (plan.legalStatus === "waste" ? "ton" : materialUnit(plan.material)),
    originalLegalStatus: plan.legalStatus,
    documentId: plan.legalStatus === "waste" ? `${plan.id}-${String(deliveryNumber).padStart(3, "0")}` : "",
    note: `Inleverans registrerad mot attesterad leveransplan ${plan.id}. ${plan.note ?? ""}`.trim(),
    samplingResultFile: "",
    additionalSamplingPending: Boolean(plan.additionalSamplingPending),
    attestStatus: "pending",
    assignedAttestant: plan.attestant,
    planAttestant: plan.attestant,
    attestant: "",
    attestDate: "",
    samplingDecision: plan.samplingLevel || plan.samplingOther || ""
  };
  applySampleToReceipt(receipt, inheritedSampleForReceipt(receipt));
  const capacityError = annualCapacityError(receipt);
  if (capacityError) {
    alert(capacityError);
    return false;
  }
  if (!compatiblePile(receipt)) {
    alert("Högen innehåller material med annan avfallskod, materialtyp, status eller enhet.");
    return false;
  }
  state.receipts.push(receipt);
  saveState();
  return true;
}

els.plannedReceiptForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const entry = Object.fromEntries(new FormData(els.plannedReceiptForm).entries());
  if (!registerPlannedDelivery(entry)) return;
  els.plannedReceiptForm.reset();
  els.plannedReceiptForm.elements.date.value = dateString();
  renderAll();
});

els.fieldPlannedForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("transportor", "anlaggningsansvarig")) return;
  const entry = Object.fromEntries(new FormData(els.fieldPlannedForm).entries());
  if (!registerPlannedDelivery(entry)) return;
  els.fieldPlannedForm.reset();
  els.fieldPlannedForm.elements.date.value = dateString();
  renderAll();
  alert("Inleveransen är registrerad mot leveransplanen och skickad för attest.");
});

document.querySelectorAll("[data-delivery-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.deliveryMode;
    document.querySelectorAll("[data-delivery-mode]").forEach((item) => item.classList.toggle("active", item === button));
    els.fieldPlannedForm.hidden = mode !== "planned";
    els.fieldNewForm.hidden = mode !== "new";
    els.fieldWithdrawForm.hidden = mode !== "withdraw";
  });
});

els.fieldNewForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("transportor", "anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.fieldNewForm).entries());
  data.id = nextId("M", state.receipts);
  data.createdAt = new Date().toISOString();
  data.quantity = Number(data.quantity);
  data.volumeM3 = Number(data.volumeM3 || 0);
  data.unit = data.legalStatus === "waste" ? "ton" : materialUnit(data.material);
  data.originalLegalStatus = data.legalStatus;
  if (currentUser.role === "transportor" && state.receipts.some((item) =>
    item.attestStatus !== "rejected" &&
    item.siteId === data.siteId &&
    item.pile.trim().toLowerCase() === data.pile.trim().toLowerCase()
  )) {
    alert("Oplanerad fältinleverans från transportör måste skapa en ny hög. Välj planerad inleverans om materialet ska till en befintlig hög.");
    return;
  }
  if (data.legalStatus === "waste") {
    data.documentId = data.documentId || `TD-${data.date.replaceAll("-", "")}-${String(state.receipts.length + 1).padStart(3, "0")}`;
  } else {
    data.wasteCode = "";
    data.documentId = "";
    data.storagePurpose = "";
  }
  if (data.legalStatus === "product") {
    data.origin = "";
    data.responsible = "";
    data.holderAssessment = "";
  }
  if (!requireAuthorizedResponsible(data.assignedAttestant, data)) return;
  if (data.legalStatus !== "waste" && !data.needId) {
    alert("Biprodukt och inköpt produkt kräver ett öppet behov.");
    return;
  }
  if (data.legalStatus === "byproduct" && !data.holderAssessment.trim()) {
    alert("Biprodukt kräver ett öppet behov och en dokumenterad biproduktbedömning.");
    return;
  }
  data.samplingLevel = "";
  data.samplingOther = "";
  data.samplingResultFile = "";
  data.additionalSamplingPending = false;
  applySampleToReceipt(data, inheritedSampleForReceipt(data));
  data.attestStatus = "pending";
  data.attestant = "";
  data.attestDate = "";
  const capacityError = annualCapacityError(data);
  if (capacityError) {
    alert(capacityError);
    return;
  }
  if (!compatiblePile(data)) {
    alert("Högen innehåller redan material med annan avfallskod, materialtyp, status eller enhet.");
    return;
  }
  state.receipts.push(data);
  saveState();
  els.fieldNewForm.reset();
  els.fieldNewForm.elements.date.value = dateString();
  renderAll();
  alert("Transportdokumentet är registrerat och skickat för attest.");
});

els.fieldWithdrawForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("transportor", "anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.fieldWithdrawForm).entries());
  const stock = getStock().find((item) => item.key === data.stockKey);
  data.quantity = Number(data.quantity);
  if (!stock || data.quantity > stock.quantity) return alert("Uttaget överstiger tillgängligt saldo.");
  data.id = nextId("U", state.withdrawals);
  data.createdAt = new Date().toISOString();
  data.registeredBy = currentUser.name;
  state.withdrawals.push(data);
  saveState();
  els.fieldWithdrawForm.reset();
  els.fieldWithdrawForm.elements.date.value = dateString();
  renderAll();
  alert("Uttaget är registrerat.");
});

document.querySelector("#planList").addEventListener("click", (event) => {
  const planId = event.target.dataset.closePlan;
  if (!planId) return;
  if (!requireRole("anlaggningsansvarig")) return;
  const plan = state.deliveryPlans.find((item) => item.id === planId);
  if (!plan) return;
  plan.status = "closed";
  plan.closedDate = dateString();
  plan.closedAt = new Date().toISOString();
  saveState();
  renderAll();
});

function openAttestDialog(receipt) {
  const capacityError = annualCapacityError(receipt, receipt.id);
  if (capacityError) return alert(capacityError);
  if (!compatiblePile(receipt)) return alert("Attest kan inte genomföras: högen innehåller godkänt material med annan avfallskod, materialtyp, status eller enhet.");

  els.attestForm.reset();
  els.attestForm.elements.receiptId.value = receipt.id;
  els.attestForm.elements.samplingLevel.value = receipt.samplingLevel || "";
  els.attestForm.elements.samplingOther.value = receipt.samplingOther || "";
  els.attestForm.elements.samplingReason.value = receipt.samplingReason || "";
  document.querySelector("#attestReceiptSummary").innerHTML = `<strong>${receipt.id} – ${receipt.material}</strong><span>${siteName(receipt.siteId)}, ${formatNumber(receipt.quantity)} ${receipt.unit}</span>`;
  const samplingFields = document.querySelector("#attestDialog .sampling-attest-fields");
  samplingFields.hidden = !requiresAttestSamplingDecision(receipt);
  document.querySelector("#attestDialog .no-sampling-reason").hidden = els.attestForm.elements.samplingLevel.value !== "none";
  document.querySelector("#attestDialog").showModal();
}

function rejectReceipt(receipt) {
  const reason = prompt("Ange obligatorisk motivering till avvisningen:");
  if (!reason?.trim()) return;
  receipt.attestStatus = "rejected";
  receipt.attestant = currentUser.name;
  receipt.attestDate = dateString();
  receipt.attestAt = new Date().toISOString();
  receipt.attestNote = reason.trim();
  saveState();
  renderAll();
}

function openSampleRegistration(targetKey) {
  switchView("sample-register");
  if ([...els.sampleForm.elements.targetKey.options].some((item) => item.value === targetKey)) {
    els.sampleForm.elements.targetKey.value = targetKey;
  }
}

function openStockMeasureDialog(stockKey) {
  const stock = getStock().find((item) => item.key === stockKey);
  if (!stock) return;
  els.stockMeasureForm.reset();
  els.stockMeasureForm.elements.stockKey.value = stock.key;
  els.stockMeasureForm.elements.quantity.value = Number(stock.quantity.toFixed(1));
  els.stockMeasureForm.elements.date.value = dateString();
  document.querySelector("#stockMeasureSummary").innerHTML = `
    <strong>${escapeHtml(stock.pile)}</strong>
    <span>${escapeHtml(siteName(stock.siteId))} | ${escapeHtml(stock.material)} | Nuvarande saldo: ${formatNumber(stock.quantity)} ${escapeHtml(stock.unit)}</span>
  `;
  document.querySelector("#stockMeasureDialog").showModal();
}

els.receiptForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.receiptForm).entries());
  data.quantity = Number(data.quantity);
  data.volumeM3 = Number(data.volumeM3 || 0);
  data.id = nextId("M", state.receipts);
  data.createdAt = new Date().toISOString();
  data.originalLegalStatus = data.legalStatus;
  data.unit = data.legalStatus === "waste" ? "ton" : materialUnit(data.material);
  data.attestStatus = "pending";
  data.attestant = "";
  data.attestDate = "";
  ["continuedUse", "directUse", "integratedProduction", "lawfulSafeUse"].forEach((name) => {
    data[name] = els.receiptForm.elements[name].checked;
  });
  if (data.legalStatus !== "waste") {
    data.wasteCode = "";
    data.documentId = "";
    data.storagePurpose = "";
  }
  if (data.legalStatus === "product") {
    data.origin = "";
    data.responsible = "";
  }
  if (!requireAuthorizedResponsible(data.assignedAttestant, data)) return;
  data.samplingLevel = "";
  data.samplingOther = "";
  data.samplingResultFile = "";
  data.additionalSamplingPending = false;
  applySampleToReceipt(data, inheritedSampleForReceipt(data));
  if (data.legalStatus === "byproduct") {
    const fourConditions = data.continuedUse && data.directUse && data.integratedProduction && data.lawfulSafeUse;
    if (!fourConditions || !data.holderAssessment.trim() || !data.needId) {
      alert("Biprodukt kräver ett öppet behov, avfallsinnehavarens dokumenterade bedömning och att samtliga fyra villkor är uppfyllda.");
      return;
    }
  }
  if (data.legalStatus === "product" && !data.needId) {
    alert("Inköpt produkt kräver ett öppet behov.");
    return;
  }
  const capacityError = annualCapacityError(data);
  if (capacityError) {
    alert(capacityError);
    return;
  }
  if (!compatiblePile(data)) {
    alert("Högen innehåller redan material med annan avfallskod, materialtyp, status eller enhet.");
    return;
  }
  state.receipts.push(data);
  saveState();
  els.receiptForm.reset();
  els.receiptForm.elements.date.value = dateString();
  renderAll();
});

document.querySelector("#recentEvents").addEventListener("click", (event) => {
  const approveId = event.target.dataset.approve;
  const rejectId = event.target.dataset.reject;
  if (!approveId && !rejectId) return;
  if (!requireRole("anlaggningsansvarig")) return;
  const receipt = state.receipts.find((item) => item.id === (approveId || rejectId));
  if (rejectId) {
    const reason = prompt("Ange obligatorisk motivering till avvisningen:");
    if (!reason?.trim()) return;
    receipt.attestStatus = "rejected";
    receipt.attestant = currentUser.name;
    receipt.attestDate = dateString();
    receipt.attestAt = new Date().toISOString();
    receipt.attestNote = reason.trim();
    saveState();
    renderAll();
    return;
  }
  const capacityError = annualCapacityError(receipt, receipt.id);
  if (capacityError) return alert(capacityError);
  if (!compatiblePile(receipt)) return alert("Attest kan inte genomföras: högen innehåller godkänt material med annan avfallskod, materialtyp, status eller enhet.");

  els.attestForm.reset();
  els.attestForm.elements.receiptId.value = receipt.id;
  els.attestForm.elements.samplingLevel.value = receipt.samplingLevel || "";
  els.attestForm.elements.samplingOther.value = receipt.samplingOther || "";
  els.attestForm.elements.samplingReason.value = receipt.samplingReason || "";
  document.querySelector("#attestReceiptSummary").innerHTML = `<strong>${receipt.id} – ${receipt.material}</strong><span>${siteName(receipt.siteId)}, ${formatNumber(receipt.quantity)} ${receipt.unit}</span>`;
  const samplingFields = document.querySelector("#attestDialog .sampling-attest-fields");
  samplingFields.hidden = !requiresAttestSamplingDecision(receipt);
  document.querySelector("#attestDialog .no-sampling-reason").hidden = els.attestForm.elements.samplingLevel.value !== "none";
  document.querySelector("#attestDialog").showModal();
});

els.attestForm.elements.samplingLevel.addEventListener("change", () => {
  document.querySelector("#attestDialog .no-sampling-reason").hidden = els.attestForm.elements.samplingLevel.value !== "none";
});

els.attestForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.attestForm).entries());
  const receipt = state.receipts.find((item) => item.id === data.receiptId);
  if (!receipt) return;
  if (requiresAttestSamplingDecision(receipt)) {
    if (!data.samplingLevel && !data.samplingOther.trim()) return alert("Provtagningskrav är obligatoriskt för jord- och stenmassor.");
    if (data.samplingLevel === "none" && !data.samplingReason.trim()) return alert("Motivering krävs när provtagning inte är nödvändig.");
    receipt.samplingLevel = data.samplingLevel;
    receipt.samplingOther = data.samplingOther.trim();
    receipt.samplingReason = data.samplingReason.trim();
  } else if (!isSamplingApplicable(receipt)) {
    receipt.samplingLevel = "";
    receipt.samplingOther = "";
    receipt.samplingReason = "";
  }
  receipt.attestStatus = "approved";
  receipt.attestant = currentUser.name;
  receipt.attestDate = dateString();
  receipt.attestAt = new Date().toISOString();
  receipt.attestNote = data.attestNote.trim();
  saveState();
  document.querySelector("#attestDialog").close();
  renderAll();
});

els.withdrawForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.withdrawForm).entries());
  const stock = getStock().find((item) => item.key === data.stockKey);
  data.quantity = Number(data.quantity);
  if (!stock || data.quantity > stock.quantity) return alert("Uttaget överstiger tillgängligt saldo.");
  data.id = nextId("U", state.withdrawals);
  data.createdAt = new Date().toISOString();
  state.withdrawals.push(data);
  saveState();
  els.withdrawForm.reset();
  els.withdrawForm.elements.date.value = dateString();
  renderAll();
});

els.stockMeasureForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.stockMeasureForm).entries());
  const stock = getStock().find((item) => item.key === data.stockKey);
  if (!stock) return alert("Lagerposten finns inte längre.");
  const measured = Number(data.quantity);
  if (Number.isNaN(measured) || measured < 0) return alert("Ange en giltig inmätt mängd.");
  const delta = measured - Number(stock.quantity);
  if (Math.abs(delta) < 0.001) {
    document.querySelector("#stockMeasureDialog").close();
    return;
  }
  const adjustment = {
    id: nextId("J", state.withdrawals),
    date: data.date,
    createdAt: new Date().toISOString(),
    stockKey: stock.key,
    quantity: delta,
    kind: "measurement-adjustment",
    use: "Uppdatering av mängd enligt inmätning",
    recipient: stock.pile,
    measuredQuantity: measured,
    previousQuantity: Number(stock.quantity),
    reason: data.reason.trim(),
    registeredBy: currentUser.name
  };
  state.withdrawals.push(adjustment);
  logAudit("withdrawals", adjustment.id, "Uppdatering av mängd enligt inmätning", data.reason.trim(), { quantity: stock.quantity, stockKey: stock.key }, { quantity: measured, delta });
  saveState();
  document.querySelector("#stockMeasureDialog").close();
  renderAll();
});

els.mergePileForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.mergePileForm).entries());
  if (data.sourceKey === data.targetKey) return alert("Välj två olika högar.");
  const source = getStock().find((item) => item.key === data.sourceKey);
  const target = getStock().find((item) => item.key === data.targetKey);
  if (!source || !target) return alert("Hög saknas.");
  const sameBase =
    source.siteId === target.siteId &&
    source.material === target.material &&
    source.wasteCode === target.wasteCode &&
    source.legalStatus === target.legalStatus &&
    source.unit === target.unit;
  if (!sameBase) return alert("Högarna kan bara slås samman om anläggning, material, avfallskod, status och enhet är samma.");
  const sourceSample = sampleInfoForStock(source);
  const targetSample = sampleInfoForStock(target);
  if (sourceSample && targetSample && sourceSample.label !== targetSample.label) {
    return alert("Högarna har olika provresultat eller klassning. Sammanslagning behöver föregås av ny bedömning.");
  }
  source.receiptIds.forEach((id) => {
    const receipt = state.receipts.find((item) => item.id === id);
    if (!receipt) return;
    receipt.pile = target.pile;
    const inherited = inheritedSampleForReceipt({ ...receipt, pile: target.pile });
    applySampleToReceipt(receipt, inherited);
  });
  migrateStockKey(source.key, target.key);
  logAudit("receipts", source.receiptIds.join(","), "Sammanslagning av högar", data.reason.trim(), { sourceKey: data.sourceKey, targetKey: data.targetKey }, { targetPile: target.pile });
  saveState();
  els.mergePileForm.reset();
  renderAll();
});

els.treatmentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.treatmentForm).entries());
  const stock = getStock().find((item) => item.key === data.stockKey);
  if (!stock || stock.legalStatus !== "waste") return alert("Välj en lagerpost med avfallsstatus.");
  const quantity = Number(data.quantity);
  if (!quantity || quantity <= 0) return alert("Ange behandlad mängd.");
  if (quantity > stock.quantity) return alert("Behandlad mängd överstiger tillgänglig mängd i högen.");
  const treatmentId = nextId("BEH", state.treatments);
  const inheritedSample = sampleForStock(stock);
  const productReceipt = {
    id: nextId("M", state.receipts),
    date: dateString(),
    createdAt: new Date().toISOString(),
    siteId: stock.siteId,
    legalStatus: "product",
    originalLegalStatus: "product",
    wasteCode: "",
    material: stock.material,
    pile: data.productPile.trim() || `${stock.pile} - produkt`,
    quantity,
    unit: stock.unit,
    volumeM3: 0,
    storagePurpose: "",
    origin: `Behandling av ${stock.pile}`,
    responsible: currentUser.name,
    carrier: "Intern behandling",
    documentId: "",
    needId: data.needId === "lager" ? "" : data.needId,
    note: `Automatiskt skapad produktinleverans från ${treatmentId}. ${data.note}`.trim(),
    attestStatus: "approved",
    attestant: currentUser.name,
    attestDate: dateString(),
    attestAt: new Date().toISOString(),
    productDestination: data.needId === "lager" || !data.needId ? "Lager" : "Behov",
    productAttestant: currentUser.name,
    productDecisionDate: dateString(),
    sourceStockKey: data.stockKey,
    treatmentId
  };
  applySampleToReceipt(productReceipt, inheritedSample);
  if (!compatiblePile(productReceipt)) return alert("Produktlagret innehåller redan material med annan materialtyp, status eller enhet.");
  const withdrawal = {
    id: nextId("U", state.withdrawals),
    date: dateString(),
    createdAt: new Date().toISOString(),
    stockKey: data.stockKey,
    quantity,
    use: `Behandling: ${data.process}`,
    recipient: productReceipt.pile,
    treatmentId
  };
  state.withdrawals.push(withdrawal);
  state.receipts.push(productReceipt);
  state.treatments.push({ ...data, quantity, unit: stock.unit, id: treatmentId, date: dateString(), createdAt: new Date().toISOString(), sourceReceiptIds: stock.receiptIds, productReceiptId: productReceipt.id, withdrawalId: withdrawal.id });
  saveState();
  els.treatmentForm.reset();
  renderAll();
});

els.needForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.needForm).entries());
  data.id = nextId("B", state.needs);
  data.createdDate = dateString();
  data.createdAt = new Date().toISOString();
  data.quantity = Number(data.quantity);
  data.attachments = [...els.needForm.elements.attachments.files].map((file) => file.name);
  data.status = "Planerat";
  state.needs.push(data);
  saveState();
  els.needForm.reset();
  els.needForm.elements.deadline.value = dateString();
  renderAll();
});

els.sampleForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.sampleForm).entries());
  data.id = nextId("P", state.samples);
  data.createdAt = new Date().toISOString();
  data.reportFile = els.sampleForm.elements.reportFile.files[0]?.name ?? "";
  data.requiresAdditionalSampling = els.sampleForm.elements.requiresAdditionalSampling.checked;
  if (!data.reportFile) return alert("Ett provtagningsresultat måste bifogas.");
  const targetPlan = state.deliveryPlans.find((item) => item.id === data.targetKey);
  if (targetPlan) {
    targetPlan.samplingResultFile = data.reportFile;
    targetPlan.samplingResultDate = data.date;
    targetPlan.samplingLevel = data.classification;
    targetPlan.samplingOther = data.extraRequirements || targetPlan.samplingOther || "";
    targetPlan.samplingApprovedUse = data.approvedUse || "";
    targetPlan.additionalSamplingPending = data.requiresAdditionalSampling;
  }
  const targetReceipts = targetPlan
    ? state.receipts.filter((item) => item.planId === targetPlan.id)
    : data.targetKey.includes("|")
      ? (getPileSampleTargets().find((item) => item.key === data.targetKey)?.receiptIds ?? [])
        .map((id) => state.receipts.find((item) => item.id === id)).filter(Boolean)
      : [state.receipts.find((item) => item.id === data.targetKey)].filter(Boolean);
  targetReceipts.forEach((receipt) => {
    receipt.samplingResultFile = data.reportFile;
    receipt.samplingResultDate = data.date;
    receipt.samplingLevel = data.classification;
    receipt.samplingOther = data.extraRequirements || receipt.samplingOther || "";
    receipt.samplingApprovedUse = data.approvedUse || "";
    receipt.additionalSamplingPending = data.requiresAdditionalSampling;
  });
  if (!["Överskrider MKM", "Farligt avfall"].includes(data.classification)) {
    if (data.targetKey.includes("|")) {
      const stock = getStock().find((item) => item.key === data.targetKey);
      let newKey = data.targetKey;
      stock?.receiptIds.forEach((id) => {
        const receipt = state.receipts.find((item) => item.id === id);
        receipt.samplingLevel = data.classification;
        newKey = getStockKey(receipt);
      });
      migrateStockKey(data.targetKey, newKey);
    } else {
      const receipt = state.receipts.find((item) => item.id === data.targetKey);
      if (receipt) {
        const oldKey = getStockKey(receipt);
        const stock = getStock().find((item) => item.key === oldKey);
        let newKey = oldKey;
        (stock?.receiptIds ?? [receipt.id]).forEach((id) => {
          const groupedReceipt = state.receipts.find((item) => item.id === id);
          groupedReceipt.samplingLevel = data.classification;
          newKey = getStockKey(groupedReceipt);
        });
        migrateStockKey(oldKey, newKey);
      }
    }
  }
  state.samples.push(data);
  saveState();
  els.sampleForm.reset();
  els.sampleForm.elements.date.value = dateString();
  renderAll();
});

els.additionalSamplingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.additionalSamplingForm).entries());
  const targetPlan = state.deliveryPlans.find((item) => item.id === data.targetKey);
  if (targetPlan) {
    targetPlan.samplingOther = [targetPlan.samplingOther, data.requirement.trim()].filter(Boolean).join("; ");
    targetPlan.additionalSamplingPending = true;
  }
  const receipts = targetPlan
    ? state.receipts.filter((item) => item.planId === targetPlan.id)
    : data.targetKey.includes("|")
      ? (getPileSampleTargets().find((item) => item.key === data.targetKey)?.receiptIds ?? []).map((id) => state.receipts.find((item) => item.id === id)).filter(Boolean)
      : [state.receipts.find((item) => item.id === data.targetKey)].filter(Boolean);
  receipts.forEach((receipt) => {
    receipt.samplingOther = [receipt.samplingOther, data.requirement.trim()].filter(Boolean).join("; ");
    receipt.additionalSamplingPending = true;
  });
  state.samples.push({
    id: nextId("P", state.samples),
    date: dateString(),
    createdAt: new Date().toISOString(),
    targetKey: data.targetKey,
    type: "Kompletterande provkrav",
    classification: "Inväntar analys",
    extraRequirements: data.requirement.trim(),
    requiresAdditionalSampling: true,
    reportFile: ""
  });
  saveState();
  els.additionalSamplingForm.reset();
  renderAll();
});

els.reportForm.addEventListener("submit", (event) => {
  event.preventDefault();
  renderReport(Object.fromEntries(new FormData(els.reportForm).entries()));
});

function openRecordEditor(collection, recordId) {
  const record = state[collection]?.find((item) => item.id === recordId);
  if (!record) return false;
  const fields = document.querySelector("#editFields");
  els.editForm.elements.collection.value = collection;
  els.editForm.elements.recordId.value = recordId;
  els.editForm.elements.recordJson.value = JSON.stringify(record, null, 2);
  els.editForm.elements.reason.value = "";
  fields.replaceChildren(...Object.entries(record).map(([key, value]) => {
    const label = document.createElement("label");
    label.textContent = key;
    if (typeof value === "boolean") {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = value;
      input.dataset.editKey = key;
      label.append(input);
      return label;
    }
    if (Array.isArray(value) || (value && typeof value === "object")) {
      label.classList.add("wide");
      const textarea = document.createElement("textarea");
      textarea.rows = 3;
      textarea.value = JSON.stringify(value);
      textarea.dataset.editKey = key;
      textarea.dataset.editJson = "true";
      label.append(textarea);
      return label;
    }
    const input = document.createElement("input");
    input.value = value ?? "";
    input.dataset.editKey = key;
    if (key === "id") input.readOnly = true;
    if (String(key).toLowerCase().includes("date")) input.type = "date";
    if (typeof value === "number") {
      input.type = "number";
      input.step = "0.1";
    }
    label.append(input);
    return label;
  }));
  document.querySelector("#editDialog").showModal();
  return true;
}

function collectEditedRecord(original) {
  const updated = structuredClone(original);
  document.querySelectorAll("#editFields [data-edit-key]").forEach((field) => {
    const key = field.dataset.editKey;
    if (field.type === "checkbox") {
      updated[key] = field.checked;
      return;
    }
    if (field.dataset.editJson) {
      updated[key] = field.value.trim() ? JSON.parse(field.value) : Array.isArray(original[key]) ? [] : {};
      return;
    }
    if (typeof original[key] === "number") {
      updated[key] = Number(field.value);
      return;
    }
    updated[key] = field.value;
  });
  return updated;
}

function describeRecord(collection, record) {
  if (!record) return "";
  if (collection === "receipts") {
    return [
      ["ID", record.id],
      ["Datum", record.date],
      ["Anläggning", siteName(record.siteId)],
      ["Status", record.attestStatus === "approved" ? statusLabel(record.legalStatus) : record.attestStatus],
      ["Material", record.material],
      ["Hög", record.pile],
      ["Mängd", `${formatNumber(record.quantity)} ${record.unit}`],
      ["Plan", record.planId || ""],
      ["Prov", record.samplingResultFile || samplingRequirementLabel(record.samplingLevel, record.samplingOther)],
      ["Planerad attest/mottagningsansvarig", record.assignedAttestant || record.planAttestant || ""],
      ["Attestant", record.attestant || ""],
      ["Attestkommentar", record.attestNote || ""],
      ["Anteckning", record.note || ""]
    ];
  }
  if (collection === "deliveryPlans") {
    return [
      ["ID", record.id],
      ["Skapad", record.createdDate],
      ["Anläggning", siteName(record.siteId)],
      ["Status", record.status],
      ["Material", record.material],
      ["Hög", record.pile],
      ["Prov", record.samplingResultFile || samplingRequirementLabel(record.samplingLevel, record.samplingOther)],
      ["Provfråga", record.samplingTiming === "after" ? "Massor får läggas upp i väntan på provtagning" : "Provresultat finns på planen"],
      ["Behörig attestant", record.attestant],
      ["Anteckning", record.note || ""]
    ];
  }
  if (collection === "treatments") {
    return [
      ["ID", record.id],
      ["Datum", record.date],
      ["Behandling", record.process],
      ["Mängd", record.quantity ? `${formatNumber(record.quantity)} ${record.unit || ""}` : ""],
      ["Produktinleverans", record.productReceiptId || ""],
      ["Beslutsunderlag", record.note || ""]
    ];
  }
  if (collection === "samples") {
    return [
      ["ID", record.id],
      ["Datum", record.date],
      ["Mål", record.targetKey],
      ["Provtyp", record.type],
      ["Riktvärde", record.classification],
      ["Provresultat/PDF", record.reportFile || ""],
      ["Godkänd användning", record.approvedUse || ""],
      ["Kompletterande krav", record.extraRequirements || ""],
      ["Ytterligare provtagning", record.requiresAdditionalSampling ? "Ja" : "Nej"]
    ];
  }
  if (collection === "needs") {
    return [
      ["ID", record.id],
      ["Projekt eller plats", record.project],
      ["Utförande senast", record.deadline],
      ["Material", record.material],
      ["Riktvärde", record.requiredClass],
      ["Behov", record.quantity ? `${formatNumber(record.quantity)} ${record.unit}` : ""],
      ["Status", record.status],
      ["Diarienummer", record.caseNumber || ""],
      ["Bilagor", record.attachments?.join(", ") || ""],
      ["Kompletterande provkrav", record.samplingOther || ""],
      ["Användningskrav", record.requirement || ""]
    ];
  }
  if (collection === "withdrawals") {
    const stock = parseStockKey(record.stockKey);
    if (record.kind === "measurement-adjustment") {
      return [
        ["ID", record.id],
        ["Datum", record.date],
        ["Anläggning", siteName(stock.siteId)],
        ["Hög", stock.pile],
        ["Material", stock.material],
        ["Tidigare saldo", `${formatNumber(record.previousQuantity)} ${stock.unit}`],
        ["Inmätt mängd", `${formatNumber(record.measuredQuantity)} ${stock.unit}`],
        ["Justering", `${formatNumber(record.quantity)} ${stock.unit}`],
        ["Metod/motivering", record.reason || ""],
        ["Registrerad av", record.registeredBy || ""]
      ];
    }
    return [
      ["ID", record.id],
      ["Datum", record.date],
      ["Anläggning", siteName(stock.siteId)],
      ["Hög", stock.pile],
      ["Material", stock.material],
      ["Mängd", record.quantity ? `${formatNumber(record.quantity)} ${stock.unit}` : ""],
      ["Användning", record.use],
      ["Mottagare/projekt", record.recipient]
    ];
  }
  return Object.entries(record).map(([key, value]) => [key, typeof value === "object" ? JSON.stringify(value) : value]);
}

function openEventDetail(collection, recordId) {
  const record = state[collection]?.find((item) => item.id === recordId);
  if (!record) return;
  const rows = describeRecord(collection, record)
    .filter(([, value]) => value !== "" && value != null)
    .map(([label, value]) => `<div class="detail-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`)
    .join("");
  document.querySelector("#eventDetailContent").innerHTML = rows || "<p>Ingen detaljinformation hittades.</p>";
  const editButton = document.querySelector("#eventDetailEdit");
  editButton.hidden = currentUser?.role !== "anlaggningsansvarig";
  editButton.dataset.editCollection = collection;
  editButton.dataset.editId = recordId;
  document.querySelector("#eventDetailDialog").showModal();
}

document.body.addEventListener("click", (event) => {
  const approveButton = event.target.closest("[data-approve]");
  const rejectButton = event.target.closest("[data-reject]");
  if ((approveButton || rejectButton) && !event.target.closest("#recentEvents")) {
    if (!requireRole("anlaggningsansvarig")) return;
    const receipt = state.receipts.find((item) => item.id === (approveButton?.dataset.approve || rejectButton?.dataset.reject));
    if (!receipt) return;
    if (rejectButton) rejectReceipt(receipt);
    else openAttestDialog(receipt);
    return;
  }
  const sampleButton = event.target.closest("[data-register-sample]");
  if (sampleButton) {
    if (!requireRole("anlaggningsansvarig")) return;
    openSampleRegistration(sampleButton.dataset.registerSample);
    return;
  }
  const stockButton = event.target.closest("[data-open-stock]");
  if (stockButton) {
    switchView("stock-list");
    return;
  }
  const measureButton = event.target.closest("[data-measure-stock]");
  if (measureButton) {
    if (!requireRole("anlaggningsansvarig")) return;
    openStockMeasureDialog(measureButton.dataset.measureStock);
    return;
  }
  const editButton = event.target.closest("[data-edit-collection]");
  if (editButton) {
    if (!requireRole("anlaggningsansvarig")) return;
    event.target.closest("#eventDetailDialog")?.close();
    openRecordEditor(editButton.dataset.editCollection, editButton.dataset.editId);
    return;
  }
  const viewEventButton = event.target.closest("[data-view-event-collection]");
  if (viewEventButton) {
    openEventDetail(viewEventButton.dataset.viewEventCollection, viewEventButton.dataset.viewEventId);
  }
  if (event.target.closest("[data-close-dialog]")) {
    event.target.closest("dialog")?.close();
  }
});

els.editForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireRole("anlaggningsansvarig")) return;
  const data = Object.fromEntries(new FormData(els.editForm).entries());
  if (!data.reason.trim()) return alert("Rättelsemotivering är obligatorisk.");
  const collection = state[data.collection];
  const index = collection?.findIndex((item) => item.id === data.recordId);
  if (index < 0) return;
  const before = structuredClone(collection[index]);
  let updated;
  try {
    updated = collectEditedRecord(before);
  } catch {
    return alert("Något av fälten innehåller ogiltig strukturerad data.");
  }
  if (updated.id !== before.id) return alert("Postens ID får inte ändras.");
  collection[index] = updated;
  logAudit(data.collection, data.recordId, "Rättelse", data.reason.trim(), before, structuredClone(updated));
  saveState();
  document.querySelector("#editDialog").close();
  renderAll();
});
els.seedButton.addEventListener("click", () => {
  if (!requireSystemOwner()) return;
  state = structuredClone(initialState);
  saveState();
  renderAll();
});

els.userAdminForm.addEventListener("submit", submitUserAdmin);
els.userAdminRefresh.addEventListener("click", () => loadUserAdminList());
els.userAdminRows.addEventListener("click", (event) => {
  const saveButton = event.target.closest("[data-save-user-role]");
  if (saveButton) {
    updateUserAdminRole(saveButton.dataset.saveUserRole);
    return;
  }

  const deleteButton = event.target.closest("[data-delete-user]");
  if (deleteButton) {
    deleteAdminUser(deleteButton.dataset.deleteUser, deleteButton.dataset.userEmail);
  }
});

document.querySelector("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const status = document.querySelector("#loginStatus");
  const submitButton = form.querySelector("button[type='submit']");

  if (!window.massvisAuth?.enabled) {
    currentUser = { name: data.email.trim(), email: data.email.trim(), role: "anlaggningsansvarig" };
    saveUser();
    renderAll();
    hydrateSharedState();
    return;
  }

  try {
    submitButton.disabled = true;
    status.textContent = "Loggar in...";
    const profile = await window.massvisAuth.signIn(data.email.trim(), data.password);
    if (!profile) {
      window.massvisAuth.signOut();
      status.textContent = "Inloggningen lyckades, men ingen behörighetsprofil finns ännu. Be en administratör lägga till rollen i Supabase.";
      return;
    }
    currentUser = profile;
    saveUser();
    form.reset();
    status.textContent = "";
    renderAll();
    hydrateSharedState();
  } catch (error) {
    status.textContent = error.message || "Inloggningen misslyckades.";
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelectorAll("[data-logout]").forEach((button) => {
  button.addEventListener("click", () => {
    window.massvisAuth?.signOut();
    currentUser = null;
    saveUser();
    document.querySelector("#loginForm").reset();
    applyAccess();
  });
});

document.querySelectorAll('input[type="date"]').forEach((input) => input.value = dateString());
document.querySelector("#eventDateFrom").value = "";
document.querySelector("#eventDateTo").value = "";
els.reportForm.elements.dateFrom.value = `${today.getFullYear()}-01-01`;
els.reportForm.elements.dateTo.value = dateString();
renderAll();
hydrateAuthUser().then(() => hydrateSharedState());
