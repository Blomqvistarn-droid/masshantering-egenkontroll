const storageKey = "masskontroll-state-v1";

const catalog = {
  materials: [
    "Sopsand",
    "Schaktmassor",
    "Asfalt",
    "Fallunderlag sand",
    "Makadam",
    "Kantsten",
    "Matjord"
  ],
  wasteCodes: {
    "17 05 04": "Jord och sten utan farliga ämnen",
    "17 05 03*": "Jord och sten med farliga ämnen",
    "20 03 03": "Gaturenhållningsavfall",
    "17 03 02": "Bitumenblandningar utan stenkolstjära",
    "19 12 09": "Mineraler, sand och sten"
  }
};

const demoState = {
  sites: [
    {
      id: "gamla-cirkus",
      name: "Gamla Cirkus",
      storageLimitDays: 1095,
      allowedCodes: ["20 03 03", "17 05 04", "19 12 09"]
    },
    {
      id: "centralforradet",
      name: "Centralförrådet",
      storageLimitDays: 730,
      allowedCodes: ["17 05 04", "17 03 02", "19 12 09"]
    },
    {
      id: "ren-produkt",
      name: "Rent materiallager",
      storageLimitDays: 1825,
      allowedCodes: ["17 05 04", "19 12 09"]
    }
  ],
  transports: [
    {
      id: "T-2026-001",
      date: "2026-04-07",
      siteId: "gamla-cirkus",
      wasteCode: "20 03 03",
      material: "Sopsand",
      pile: "Sopsand 2026 A",
      volume: 42,
      origin: "Vinterupptagning centrum",
      carrier: "Egen regi",
      vehicle: "ABC123",
      documentId: "TD-260407-01",
      needsSampling: true,
      note: "Ingår i planerat kompositprov."
    },
    {
      id: "T-2026-002",
      date: "2026-05-16",
      siteId: "centralforradet",
      wasteCode: "17 05 04",
      material: "Schaktmassor",
      pile: "Vägprojekt Skranta",
      volume: 88,
      origin: "Ledningsschakt Skranta",
      carrier: "Entreprenad AB",
      vehicle: "XYZ789",
      documentId: "TD-260516-04",
      needsSampling: false,
      note: ""
    },
    {
      id: "T-2025-018",
      date: "2025-02-12",
      siteId: "gamla-cirkus",
      wasteCode: "20 03 03",
      material: "Sopsand",
      pile: "Sopsand 2025 B",
      volume: 61,
      origin: "Vinterupptagning öster",
      carrier: "Egen regi",
      vehicle: "DEF456",
      documentId: "TD-250212-03",
      needsSampling: true,
      note: ""
    }
  ],
  withdrawals: [
    {
      id: "U-2026-001",
      date: "2026-06-03",
      stockKey: "gamla-cirkus|Sopsand 2025 B|Sopsand|20 03 03",
      volume: 12,
      use: "Provsträcka återanvändning",
      recipient: "Gångväg Bregården"
    }
  ],
  samples: [
    {
      id: "P-2026-001",
      date: "2026-04-22",
      targetKey: "gamla-cirkus|Sopsand 2025 B|Sopsand|20 03 03",
      type: "Kompositprov",
      classification: "Mindre än ringa risk",
      reportId: "LAB-2026-144",
      approvedUse: "Återanvändning inom vägområde",
      note: "Avser volym upplagd under 2025."
    },
    {
      id: "P-2026-002",
      date: "2026-05-02",
      targetKey: "T-2026-001",
      type: "Enskilt lass",
      classification: "Inväntar analys",
      reportId: "",
      approvedUse: "",
      note: "Prov taget på enskilt lass med avvikande lukt."
    }
  ],
  needs: [
    {
      id: "B-2026-001",
      project: "Bullervall Storängen",
      deadline: "2026-10-01",
      material: "Schaktmassor",
      requiredClass: "MKM",
      volume: 650,
      status: "Planerat",
      requirement: "Fyllnad till förberett marklov. Massor ska ha känd klassning och provdokumentation."
    },
    {
      id: "B-2026-002",
      project: "Återställning gångväg Bregården",
      deadline: "2026-07-15",
      material: "Sopsand",
      requiredClass: "Mindre än ringa risk",
      volume: 80,
      status: "Pågående",
      requirement: "Endast massor med analysrapport och rekommenderad användning inom vägområde."
    }
  ]
};

let state = loadState();

const today = new Date("2026-06-15T12:00:00");

const els = {
  navTabs: document.querySelectorAll(".nav-tab"),
  views: document.querySelectorAll(".view"),
  transportForm: document.querySelector("#transportForm"),
  withdrawForm: document.querySelector("#withdrawForm"),
  needForm: document.querySelector("#needForm"),
  sampleForm: document.querySelector("#sampleForm"),
  seedButton: document.querySelector("#seedButton")
};

function loadState() {
  const saved = localStorage.getItem(storageKey);
  const loaded = saved ? JSON.parse(saved) : structuredClone(demoState);
  return {
    ...structuredClone(demoState),
    ...loaded,
    needs: loaded.needs ?? structuredClone(demoState.needs)
  };
}

function saveState() {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function siteName(siteId) {
  return state.sites.find((site) => site.id === siteId)?.name ?? "Okänd anläggning";
}

function getStockKey(item) {
  return [item.siteId, item.pile, item.material, item.wasteCode].join("|");
}

function parseStockKey(key) {
  const [siteId, pile, material, wasteCode] = key.split("|");
  return { siteId, pile, material, wasteCode };
}

function daysBetween(date) {
  return Math.max(0, Math.floor((today - new Date(`${date}T12:00:00`)) / 86400000));
}

function formatNumber(value) {
  return new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 1 }).format(value);
}

function getStock() {
  const stock = new Map();

  state.transports.forEach((transport) => {
    const key = getStockKey(transport);
    const current = stock.get(key) ?? {
      key,
      siteId: transport.siteId,
      pile: transport.pile,
      material: transport.material,
      wasteCode: transport.wasteCode,
      volume: 0,
      firstDate: transport.date,
      lastDate: transport.date,
      loadIds: []
    };

    current.volume += Number(transport.volume);
    current.firstDate = transport.date < current.firstDate ? transport.date : current.firstDate;
    current.lastDate = transport.date > current.lastDate ? transport.date : current.lastDate;
    current.loadIds.push(transport.id);
    stock.set(key, current);
  });

  state.withdrawals.forEach((withdrawal) => {
    const current = stock.get(withdrawal.stockKey);
    if (current) current.volume -= Number(withdrawal.volume);
  });

  return [...stock.values()].filter((item) => item.volume > 0.001);
}

function getSampleForStock(stockKey) {
  return state.samples.find((sample) => sample.targetKey === stockKey);
}

function getSamplesForLoad(loadId) {
  return state.samples.filter((sample) => sample.targetKey === loadId);
}

function getTransportClassification(transport) {
  const samples = getSamplesForLoad(transport.id);
  if (samples[0]) return samples[0].classification;

  const assumptions = {
    "Inväntar provtagning": "Inväntar analys",
    "Känd klassning": "Känd klassning",
    "Misstänkt förorening": "Förorenade massor",
    "Ren produkt": "Ren produkt"
  };

  return assumptions[transport.classificationAssumption] ?? (transport.needsSampling ? "Ej provtagen" : "Registrerad");
}

function getClassification(stock) {
  const stockSample = getSampleForStock(stock.key);
  if (stockSample) return stockSample.classification;

  const loadSample = stock.loadIds.map(getSamplesForLoad).flat().find(Boolean);
  if (loadSample) return loadSample.classification;

  const assumptions = state.transports
    .filter((transport) => stock.loadIds.includes(transport.id))
    .map((transport) => transport.classificationAssumption)
    .filter(Boolean);

  if (assumptions.includes("Misstänkt förorening")) return "Förorenade massor";
  if (assumptions.every((item) => item === "Ren produkt")) return "Ren produkt";
  if (assumptions.some((item) => item === "Känd klassning")) return "Känd klassning";
  if (assumptions.some((item) => item === "Inväntar provtagning")) return "Inväntar analys";

  return "Ej provtagen";
}

function classRank(classification) {
  const ranks = {
    "Mindre än ringa risk": 5,
    KM: 4,
    MKM: 3,
    "Känd klassning": 2,
    "Ren produkt": 5,
    "Ej provtagen": 0,
    "Inväntar analys": 0,
    "Förorenade massor": -1,
    "Farligt avfall": -2
  };
  return ranks[classification] ?? 0;
}

function isCompatibleClass(actual, required) {
  if (required === "Känd klassning") return classRank(actual) > 0;
  if (required === "Ren produkt") return actual === "Ren produkt" || classRank(actual) >= 5;
  return classRank(actual) >= classRank(required);
}

function getNeedBalance(need) {
  const matches = getStock()
    .map((stock) => ({ ...stock, classification: getClassification(stock) }))
    .filter((stock) => stock.material === need.material)
    .filter((stock) => isCompatibleClass(stock.classification, need.requiredClass));
  const available = matches.reduce((sum, stock) => sum + stock.volume, 0);
  const gap = Math.max(0, Number(need.volume) - available);

  return { available, gap, matches };
}

function statusClass(classification) {
  if (classification === "Inväntar analys" || classification === "Ej provtagen") return "wait";
  if (classification === "Förorenade massor" || classification === "Farligt avfall") return "stop";
  return "ok";
}

function option(value, label = value) {
  const item = document.createElement("option");
  item.value = value;
  item.textContent = label;
  return item;
}

function fillSiteFilter(select, includeAll = true) {
  select.replaceChildren();
  if (includeAll) select.append(option("all", "Alla anläggningar"));
  state.sites.forEach((site) => select.append(option(site.id, site.name)));
}

function fillTransportFormOptions() {
  const siteSelect = els.transportForm.elements.siteId;
  const codeSelect = els.transportForm.elements.wasteCode;
  const materialSelect = els.transportForm.elements.material;

  fillSiteFilter(siteSelect, false);
  materialSelect.replaceChildren(...catalog.materials.map((material) => option(material)));

  function refreshCodes() {
    const site = state.sites.find((item) => item.id === siteSelect.value);
    codeSelect.replaceChildren(
      ...site.allowedCodes.map((code) => option(code, `${code} - ${catalog.wasteCodes[code]}`))
    );
  }

  siteSelect.onchange = refreshCodes;
  refreshCodes();
}

function fillWithdrawOptions() {
  const select = els.withdrawForm.elements.stockKey;
  const stocks = getStock();
  select.replaceChildren(
    ...stocks.map((stock) =>
      option(
        stock.key,
        `${siteName(stock.siteId)} | ${stock.pile} | ${stock.material} | ${formatNumber(stock.volume)} m3`
      )
    )
  );
}

function fillSampleOptions() {
  const select = els.sampleForm.elements.targetKey;
  const stockOptions = getStock().map((stock) =>
    option(stock.key, `Lager: ${siteName(stock.siteId)} | ${stock.pile} | ${stock.material}`)
  );
  const loadOptions = state.transports.map((transport) =>
    option(transport.id, `Lass: ${transport.id} | ${transport.material} | ${transport.documentId}`)
  );
  select.replaceChildren(...stockOptions, ...loadOptions);
}

function fillNeedOptions() {
  const materialSelect = els.needForm.elements.material;
  materialSelect.replaceChildren(...catalog.materials.map((material) => option(material)));
}

function renderMetrics() {
  const stocks = getStock();
  const total = stocks.reduce((sum, stock) => sum + stock.volume, 0);
  const pendingSamples = state.samples.filter((sample) => sample.classification === "Inväntar analys").length;
  const risks = getAlerts().filter((alert) => alert.level === "stop" || alert.level === "wait").length;
  const needGap = state.needs.reduce((sum, need) => sum + getNeedBalance(need).gap, 0);

  document.querySelector("#metricVolume").textContent = `${formatNumber(total)} m3`;
  document.querySelector("#metricLoads").textContent = String(state.transports.length);
  document.querySelector("#metricSamples").textContent = String(pendingSamples);
  document.querySelector("#metricStorageRisk").textContent = String(risks);
  document.querySelector("#metricNeedGap").textContent = `${formatNumber(needGap)} m3`;
  document.querySelector("#sidebarAlertCount").textContent = `${risks} öppna avvikelser`;
}

function renderBars() {
  const container = document.querySelector("#siteBars");
  const selectedSite = document.querySelector("#dashboardSiteFilter").value;
  const stocks = getStock().filter((stock) => selectedSite === "all" || stock.siteId === selectedSite);
  const bySite = state.sites
    .map((site) => ({
      name: site.name,
      volume: stocks.filter((stock) => stock.siteId === site.id).reduce((sum, stock) => sum + stock.volume, 0)
    }))
    .filter((site) => site.volume > 0);
  const max = Math.max(...bySite.map((site) => site.volume), 1);

  container.replaceChildren();
  if (!bySite.length) return renderEmpty(container);

  bySite.forEach((site) => {
    const row = document.createElement("div");
    row.className = "bar-row";
    row.innerHTML = `
      <div class="bar-label"><strong>${site.name}</strong><span>${formatNumber(site.volume)} m3</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${(site.volume / max) * 100}%"></div></div>
    `;
    container.append(row);
  });
}

function getAlerts() {
  const alerts = [];

  state.transports.forEach((transport) => {
    const site = state.sites.find((item) => item.id === transport.siteId);
    if (!site?.allowedCodes.includes(transport.wasteCode)) {
      alerts.push({
        level: "stop",
        title: "Otillåten avfallskod",
        text: `${transport.id} har ${transport.wasteCode} på ${siteName(transport.siteId)}.`
      });
    }
    if (!transport.documentId) {
      alerts.push({
        level: "stop",
        title: "Transportdokument saknas",
        text: `${transport.id} saknar dokumentnummer.`
      });
    }
    if (transport.needsSampling && getSamplesForLoad(transport.id).length === 0) {
      alerts.push({
        level: "wait",
        title: "Prov behöver kopplas",
        text: `${transport.id} är markerat för provtagning.`
      });
    }
  });

  getStock().forEach((stock) => {
    const site = state.sites.find((item) => item.id === stock.siteId);
    const age = daysBetween(stock.firstDate);
    const ratio = age / site.storageLimitDays;

    if (ratio >= 1) {
      alerts.push({
        level: "stop",
        title: "Lagringstid överskriden",
        text: `${stock.pile} på ${site.name} har legat ${age} dagar.`
      });
    } else if (ratio >= 0.8) {
      alerts.push({
        level: "wait",
        title: "Lagringstid nära gräns",
        text: `${stock.pile} på ${site.name} har ${site.storageLimitDays - age} dagar kvar.`
      });
    }
  });

  state.samples
    .filter((sample) => sample.classification === "Inväntar analys")
    .forEach((sample) => {
      alerts.push({
        level: "wait",
        title: "Analys inväntas",
        text: `${sample.id} saknar slutlig klassning.`
      });
    });

  return alerts;
}

function renderAlerts() {
  const container = document.querySelector("#alerts");
  const alerts = getAlerts();
  container.replaceChildren();
  if (!alerts.length) return renderEmpty(container);

  alerts.forEach((alert) => {
    const row = document.createElement("div");
    row.className = `alert ${alert.level === "stop" ? "stop" : ""}`;
    row.innerHTML = `<strong>${alert.title}</strong><div class="meta">${alert.text}</div>`;
    container.append(row);
  });
}

function renderRecentEvents() {
  const tbody = document.querySelector("#recentEvents");
  const transports = state.transports.map((item) => ({
    date: item.date,
    type: "In",
    material: item.material,
    site: siteName(item.siteId),
    volume: item.volume,
    status: getTransportClassification(item)
  }));
  const withdrawals = state.withdrawals.map((item) => {
    const stock = parseStockKey(item.stockKey);
    return {
      date: item.date,
      type: "Ut",
      material: stock.material,
      site: siteName(stock.siteId),
      volume: -item.volume,
      status: item.use
    };
  });

  tbody.replaceChildren(
    ...[...transports, ...withdrawals]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8)
      .map((event) => {
        const row = document.createElement("tr");
        row.innerHTML = `
          <td>${event.date}</td>
          <td>${event.type}</td>
          <td>${event.material}</td>
          <td>${event.site}</td>
          <td>${formatNumber(event.volume)} m3</td>
          <td>${event.status}</td>
        `;
        return row;
      })
  );
}

function renderTransportList() {
  const container = document.querySelector("#transportList");
  const selectedSite = document.querySelector("#transportSiteFilter").value;
  const transports = state.transports
    .filter((transport) => selectedSite === "all" || transport.siteId === selectedSite)
    .sort((a, b) => b.date.localeCompare(a.date));

  container.replaceChildren();
  if (!transports.length) return renderEmpty(container);

  transports.forEach((transport) => {
    const classification = getTransportClassification(transport);
    const row = document.createElement("article");
    row.className = "item";
    row.innerHTML = `
      <div class="item-header">
        <strong>${transport.id} - ${transport.material}</strong>
        <span class="status ${statusClass(classification)}">${classification}</span>
      </div>
      <div class="meta">
        <span>${transport.date}</span>
        <span>${siteName(transport.siteId)}</span>
        <span>${transport.pile}</span>
        <span>${formatNumber(transport.volume)} m3</span>
        <span>${transport.wasteCode}</span>
        <span>${transport.documentId}</span>
      </div>
    `;
    container.append(row);
  });
}

function renderStockList() {
  const container = document.querySelector("#stockList");
  const selectedSite = document.querySelector("#inventorySiteFilter").value;
  const stocks = getStock()
    .filter((stock) => selectedSite === "all" || stock.siteId === selectedSite)
    .sort((a, b) => siteName(a.siteId).localeCompare(siteName(b.siteId)) || a.pile.localeCompare(b.pile));

  container.replaceChildren();
  if (!stocks.length) return renderEmpty(container);

  stocks.forEach((stock) => {
    const site = state.sites.find((item) => item.id === stock.siteId);
    const age = daysBetween(stock.firstDate);
    const classification = getClassification(stock);
    const row = document.createElement("article");
    row.className = "stock-card";
    row.innerHTML = `
      <div class="stock-header">
        <strong>${stock.pile}</strong>
        <span class="status ${statusClass(classification)}">${classification}</span>
      </div>
      <div class="meta">
        <span>${site.name}</span>
        <span>${stock.material}</span>
        <span>${stock.wasteCode}</span>
        <span>${formatNumber(stock.volume)} m3</span>
        <span>Första in: ${stock.firstDate}</span>
        <span>${age} dagar lagrat</span>
        <span>Gräns: ${site.storageLimitDays} dagar</span>
      </div>
    `;
    container.append(row);
  });
}

function renderNeedList() {
  const container = document.querySelector("#needList");
  const needs = [...state.needs].sort((a, b) => a.deadline.localeCompare(b.deadline));

  container.replaceChildren();
  if (!needs.length) return renderEmpty(container);

  needs.forEach((need) => {
    const balance = getNeedBalance(need);
    const covered = Math.min(100, (balance.available / Number(need.volume)) * 100);
    const status = balance.gap === 0 ? "Täckt" : balance.available > 0 ? "Delvis täckt" : "Brist";
    const row = document.createElement("article");
    row.className = "need-card";
    row.innerHTML = `
      <div class="stock-header">
        <strong>${need.project}</strong>
        <span class="status ${balance.gap === 0 ? "ok" : "wait"}">${status}</span>
      </div>
      <div class="meta">
        <span>${need.material}</span>
        <span>Krav: ${need.requiredClass}</span>
        <span>Senast: ${need.deadline}</span>
        <span>${need.status}</span>
      </div>
      <div class="balance-grid">
        <div class="progress-track"><div class="progress-fill" style="width:${covered}%"></div></div>
        <div class="balance-row"><span>Behov</span><strong>${formatNumber(need.volume)} m3</strong></div>
        <div class="balance-row"><span>Tillgängligt matchande lager</span><strong>${formatNumber(balance.available)} m3</strong></div>
        <div class="balance-row"><span>Kvar att hitta</span><strong>${formatNumber(balance.gap)} m3</strong></div>
        <div class="meta">${balance.matches.length ? balance.matches.map((stock) => `${siteName(stock.siteId)}: ${stock.pile} (${formatNumber(stock.volume)} m3)`).join(" · ") : "Inga matchande lagerposter ännu."}</div>
      </div>
    `;
    container.append(row);
  });
}

function renderSampleList() {
  const container = document.querySelector("#sampleList");
  const samples = [...state.samples].sort((a, b) => b.date.localeCompare(a.date));

  container.replaceChildren();
  if (!samples.length) return renderEmpty(container);

  samples.forEach((sample) => {
    const target = sample.targetKey.includes("|") ? parseStockKey(sample.targetKey).pile : sample.targetKey;
    const row = document.createElement("article");
    row.className = "item";
    row.innerHTML = `
      <div class="item-header">
        <strong>${sample.id} - ${sample.type}</strong>
        <span class="status ${statusClass(sample.classification)}">${sample.classification}</span>
      </div>
      <div class="meta">
        <span>${sample.date}</span>
        <span>${target}</span>
        <span>${sample.reportId || "Rapport saknas"}</span>
        <span>${sample.approvedUse || "Användning ej beslutad"}</span>
      </div>
    `;
    container.append(row);
  });
}

function renderPermits() {
  const permitList = document.querySelector("#permitList");
  permitList.replaceChildren(
    ...state.sites.map((site) => {
      const row = document.createElement("article");
      row.className = "permit-card";
      row.innerHTML = `
        <strong>${site.name}</strong>
        <div class="meta">
          <span>Lagringstid ${site.storageLimitDays} dagar</span>
          <span>${site.allowedCodes.join(", ")}</span>
        </div>
      `;
      return row;
    })
  );

  const catalogList = document.querySelector("#catalogList");
  catalogList.replaceChildren(
    ...Object.entries(catalog.wasteCodes).map(([code, text]) => {
      const row = document.createElement("article");
      row.className = "catalog-card";
      row.innerHTML = `<strong>${code}</strong><div class="meta">${text}</div>`;
      return row;
    })
  );
}

function renderEmpty(container) {
  container.append(document.querySelector("#emptyTemplate").content.cloneNode(true));
}

function renderAll() {
  document.querySelectorAll("#dashboardSiteFilter, #transportSiteFilter, #inventorySiteFilter").forEach((select) => {
    const current = select.value;
    fillSiteFilter(select);
    if ([...select.options].some((item) => item.value === current)) select.value = current;
  });
  fillTransportFormOptions();
  fillWithdrawOptions();
  fillSampleOptions();
  fillNeedOptions();
  renderMetrics();
  renderBars();
  renderAlerts();
  renderRecentEvents();
  renderTransportList();
  renderStockList();
  renderNeedList();
  renderSampleList();
  renderPermits();
}

function switchView(viewId) {
  els.navTabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.view === viewId));
  els.views.forEach((view) => view.classList.toggle("active", view.id === viewId));
}

function nextId(prefix, collection) {
  return `${prefix}-${today.getFullYear()}-${String(collection.length + 1).padStart(3, "0")}`;
}

els.navTabs.forEach((tab) => tab.addEventListener("click", () => switchView(tab.dataset.view)));
document.querySelectorAll("[data-open-view]").forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.openView));
});

document.querySelectorAll("#dashboardSiteFilter, #transportSiteFilter, #inventorySiteFilter").forEach((select) => {
  select.addEventListener("change", renderAll);
});

const transportPresets = {
  sopsand: {
    siteId: "gamla-cirkus",
    material: "Sopsand",
    originType: "Väghållning",
    wasteCode: "20 03 03",
    pile: `Sopsand ${today.getFullYear()} A`,
    carrier: "Egen regi",
    responsible: "Gata/Park",
    classificationAssumption: "Inväntar provtagning",
    needsSampling: true
  },
  schakt: {
    siteId: "centralforradet",
    material: "Schaktmassor",
    originType: "Projekt",
    wasteCode: "17 05 04",
    pile: `Schaktmassor ${today.getFullYear()}`,
    carrier: "Entreprenör",
    responsible: "Projektledare",
    classificationAssumption: "Känd klassning",
    needsSampling: false
  },
  produkt: {
    siteId: "ren-produkt",
    material: "Makadam",
    originType: "Övrigt",
    wasteCode: "19 12 09",
    pile: "Rent materiallager",
    carrier: "Leverantör",
    responsible: "Förråd",
    classificationAssumption: "Ren produkt",
    needsSampling: false
  }
};

document.querySelectorAll("#transportPresets [data-preset]").forEach((button) => {
  button.addEventListener("click", () => {
    const preset = transportPresets[button.dataset.preset];
    if (preset.siteId) {
      els.transportForm.elements.siteId.value = preset.siteId;
      els.transportForm.elements.siteId.onchange();
    }
    Object.entries(preset).forEach(([name, value]) => {
      const field = els.transportForm.elements[name];
      if (!field) return;
      if (field.type === "checkbox") {
        field.checked = Boolean(value);
      } else {
        field.value = value;
      }
    });
  });
});

els.transportForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(els.transportForm).entries());
  data.id = nextId("T", state.transports);
  data.documentId = data.documentId || `TD-${data.date.replaceAll("-", "")}-${String(state.transports.length + 1).padStart(3, "0")}`;
  data.volume = Number(data.volume);
  data.needsSampling = els.transportForm.elements.needsSampling.checked;
  state.transports.push(data);
  saveState();
  els.transportForm.reset();
  els.transportForm.elements.date.valueAsDate = today;
  renderAll();
});

els.withdrawForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(els.withdrawForm).entries());
  const stock = getStock().find((item) => item.key === data.stockKey);
  const requested = Number(data.volume);

  if (!stock || requested > stock.volume) {
    alert("Uttaget är större än tillgängligt lagersaldo.");
    return;
  }

  data.id = nextId("U", state.withdrawals);
  data.volume = requested;
  state.withdrawals.push(data);
  saveState();
  els.withdrawForm.reset();
  els.withdrawForm.elements.date.valueAsDate = today;
  renderAll();
});

els.needForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(els.needForm).entries());
  data.id = nextId("B", state.needs);
  data.volume = Number(data.volume);
  state.needs.push(data);
  saveState();
  els.needForm.reset();
  els.needForm.elements.deadline.valueAsDate = today;
  renderAll();
});

els.sampleForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(els.sampleForm).entries());
  data.id = nextId("P", state.samples);
  state.samples.push(data);
  saveState();
  els.sampleForm.reset();
  els.sampleForm.elements.date.valueAsDate = today;
  renderAll();
});

els.seedButton.addEventListener("click", () => {
  state = structuredClone(demoState);
  saveState();
  renderAll();
});

document.querySelectorAll('input[type="date"]').forEach((input) => {
  input.valueAsDate = today;
});

renderAll();
