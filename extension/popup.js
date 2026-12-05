const toggle = document.getElementById("toggle");
const nodeStatus = document.getElementById("nodeStatus");
const dnsStatus = document.getElementById("dnsStatus");
const activeServer = document.getElementById("activeServer");
const resolvedIp = document.getElementById("resolvedIp");
const recheckBtn = document.getElementById("recheckBtn");

const sitesListEl = document.getElementById("sitesList");
const siteInput = document.getElementById("siteInput");
const addSiteBtn = document.getElementById("addSiteBtn");
const addCurrentBtn = document.getElementById("addCurrentBtn");

const dnsListEl = document.getElementById("dnsList");
const dnsInput = document.getElementById("dnsInput");
const addDnsBtn = document.getElementById("addDnsBtn");

let currentSites = [];
let currentDnsServers = [];

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab, .panel").forEach(el => el.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.tab).classList.add("active");
  });
});

chrome.storage.local.get(["enabled", "sites"], (res) => {
  toggle.checked = res.enabled !== false;
  currentSites = Array.isArray(res.sites) ? res.sites : [];
  renderSites();
});

toggle.addEventListener("change", () => {
  chrome.runtime.sendMessage({ type: "TOGGLE_PROXY", enabled: toggle.checked });
});

function cleanDomain(raw) {
  return raw.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "");
}

async function pushConfigToNode(payload) {
  try {
    await fetch("http://192.168.2.4:8888/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  } catch {}
}

function saveSites(newSites) {
  currentSites = [...new Set(newSites)];
  chrome.runtime.sendMessage({ type: "UPDATE_SITES", sites: currentSites });
  pushConfigToNode({ sites: currentSites });
  renderSites();
}

function renderSites() {
  sitesListEl.innerHTML = "";
  currentSites.forEach((site, idx) => {
    const row = document.createElement("div");
    row.className = "list-item";
    row.innerHTML = `<span>${site}</span><button class="icon-btn del" title="Удалить">✕</button>`;
    row.querySelector(".del").addEventListener("click", () => {
      saveSites(currentSites.filter((_, i) => i !== idx));
    });
    sitesListEl.appendChild(row);
  });
}

addSiteBtn.addEventListener("click", () => {
  const domain = cleanDomain(siteInput.value);
  if (domain) {
    saveSites([domain, ...currentSites]);
    siteInput.value = "";
  }
});

addCurrentBtn.addEventListener("click", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url && tabs[0].url.startsWith("http")) {
      const domain = cleanDomain(tabs[0].url);
      if (domain) saveSites([domain, ...currentSites]);
    }
  });
});

async function saveDnsOrder(newOrder) {
  if (newOrder.length === 0) return;
  currentDnsServers = newOrder;
  renderDnsList();
  await pushConfigToNode({ dnsServers: newOrder });
  checkConnection();
}

function renderDnsList() {
  dnsListEl.innerHTML = "";
  currentDnsServers.forEach((srv, idx) => {
    const isMain = idx === 0;
    const row = document.createElement("div");
    row.className = "list-item";
    row.innerHTML = `
      <div>
        <span class="role-tag ${isMain ? "role-main" : "role-backup"}">${isMain ? "ОСН" : "РЕЗ"}</span>
        <span>${srv}</span>
      </div>
      <div class="item-actions">
        ${idx > 0 ? '<button class="icon-btn up" title="Сделать выше">▲</button>' : ""}
        ${idx < currentDnsServers.length - 1 ? '<button class="icon-btn down" title="Опустить ниже">▼</button>' : ""}
        ${currentDnsServers.length > 1 ? '<button class="icon-btn del" title="Удалить">✕</button>' : ""}
      </div>
    `;

    const upBtn = row.querySelector(".up");
    if (upBtn) {
      upBtn.addEventListener("click", () => {
        const copy = [...currentDnsServers];
        [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
        saveDnsOrder(copy);
      });
    }

    const downBtn = row.querySelector(".down");
    if (downBtn) {
      downBtn.addEventListener("click", () => {
        const copy = [...currentDnsServers];
        [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
        saveDnsOrder(copy);
      });
    }

    const delBtn = row.querySelector(".del");
    if (delBtn) {
      delBtn.addEventListener("click", () => {
        saveDnsOrder(currentDnsServers.filter((_, i) => i !== idx));
      });
    }

    dnsListEl.appendChild(row);
  });
}

addDnsBtn.addEventListener("click", () => {
  const srv = cleanDomain(dnsInput.value);
  if (srv && !currentDnsServers.includes(srv)) {
    saveDnsOrder([...currentDnsServers, srv]);
    dnsInput.value = "";
  }
});

async function checkConnection() {
  nodeStatus.textContent = "Проверка...";
  nodeStatus.className = "badge wait";
  dnsStatus.textContent = "Проверка...";
  dnsStatus.className = "badge wait";
  activeServer.textContent = "—";
  activeServer.style.color = "#f8fafc";
  resolvedIp.textContent = "—";

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);

    const res = await fetch("http://192.168.2.4:8888/status", { signal: controller.signal });
    clearTimeout(timer);
    const data = await res.json();

    nodeStatus.textContent = "Работает";
    nodeStatus.className = "badge ok";

    if (Array.isArray(data.dnsServers)) {
      currentDnsServers = data.dnsServers;
      renderDnsList();
    }

    if (Array.isArray(data.sites) && data.sites.length > 0) {
      currentSites = data.sites;
      chrome.runtime.sendMessage({ type: "UPDATE_SITES", sites: currentSites });
      renderSites();
    }

    if (data.ok) {
      const isPrimary = data.dns === data.primaryDns;
      dnsStatus.textContent = isPrimary ? `Основной (${data.ping} мс)` : `Резерв (${data.ping} мс)`;
      dnsStatus.className = isPrimary ? "badge ok" : "badge warn";
      activeServer.textContent = data.dns;
      activeServer.style.color = isPrimary ? "#4ade80" : "#facc15";
      resolvedIp.textContent = data.resolvedIp;
    } else {
      dnsStatus.textContent = "Все упали";
      dnsStatus.className = "badge err";
      activeServer.textContent = "Нет ответа";
      activeServer.style.color = "#f87171";
      resolvedIp.textContent = "Ошибка DNS";
    }
  } catch {
    nodeStatus.textContent = "Не запущен";
    nodeStatus.className = "badge err";
    dnsStatus.textContent = "Нет связи";
    dnsStatus.className = "badge err";
  }
}

recheckBtn.addEventListener("click", checkConnection);
checkConnection();