const DEFAULT_SITES = [
  "gemini.google.com",
  "aistudio.google.com",
  "makersuite.google.com",
  "clients6.google.com",
  "apis.google.com",
  "withgoogle.com",
  "chatgpt.com",
  "openai.com"
];

function buildPacScript(sitesList) {
  return `
function FindProxyForURL(url, host) {
  const list = ${JSON.stringify(sitesList)};
  for (let i = 0; i < list.length; i++) {
    if (dnsDomainIs(host, list[i]) || shExpMatch(host, "*." + list[i])) {
      return "PROXY 192.168.2.4:8888";
    }
  }
  return "DIRECT";
}
`;
}

function applyProxyState(enabled, sitesList) {
  if (enabled) {
    chrome.proxy.settings.set({
      value: { mode: "pac_script", pacScript: { data: buildPacScript(sitesList) } },
      scope: "regular"
    });
    chrome.action.setBadgeText({ text: "ON" });
    chrome.action.setBadgeBackgroundColor({ color: "#22c55e" });
  } else {
    chrome.proxy.settings.set({
      value: { mode: "system" },
      scope: "regular"
    });
    chrome.action.setBadgeText({ text: "OFF" });
    chrome.action.setBadgeBackgroundColor({ color: "#64748b" });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["enabled"], (res) => {
    const isEnabled = res.enabled !== undefined ? res.enabled : true;
    chrome.storage.local.set({ enabled: isEnabled, sites: DEFAULT_SITES });
    applyProxyState(isEnabled, DEFAULT_SITES);
  });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.get(["enabled", "sites"], (res) => {
    const isEnabled = res.enabled !== false;
    const sites = Array.isArray(res.sites) && res.sites.length > 0 ? res.sites : DEFAULT_SITES;
    applyProxyState(isEnabled, sites);
  });
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "TOGGLE_PROXY") {
    chrome.storage.local.get(["sites"], (res) => {
      const sites = Array.isArray(res.sites) && res.sites.length > 0 ? res.sites : DEFAULT_SITES;
      chrome.storage.local.set({ enabled: msg.enabled });
      applyProxyState(msg.enabled, sites);
    });
  }

  if (msg.type === "UPDATE_SITES") {
    const sites = Array.isArray(msg.sites) ? msg.sites : DEFAULT_SITES;
    chrome.storage.local.set({ sites });
    chrome.storage.local.get(["enabled"], (res) => {
      if (res.enabled !== false) {
        applyProxyState(true, sites);
      }
    });
  }
});