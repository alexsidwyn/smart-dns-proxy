Smart DNS & Proxy Extension (Node.js + Chrome Extension)
A lightweight and flexible routing solution for bypassing network restrictions using a custom Node.js proxy server and a Google Chrome extension. This project allows you to seamlessly manage target domains and leverage secure DNS servers (DoT — DNS-over-TLS) with built-in automatic fallback.
🛠️ Architecture
Node.js Proxy (`dns.js`) — A local/remote server that:
Handles `CONNECT` requests from the browser.
Performs DNS-over-TLS queries (port 853) with automatic fallback across multiple `dnsServers`.
Caches resolved IP addresses for optimal performance.
Exposes a REST API (`/status`, `/config`) for health monitoring and dynamic configuration updates.
Chrome Extension (Manifest V3) — The user interface:
Manages browser proxy settings using a PAC script (`proxy.settings`).
Provides a clean popup interface split into tabs for sites and DNS servers.
Allows adding the current active tab to the proxy list with a single click.
📂 Repository Structure
```text
dns_plugins/
├── extension/             # Chrome extension folder
│   ├── manifest.json      # Extension manifest (Manifest V3)
│   ├── background.js      # Background service worker (PAC script manager)
│   ├── popup.html         # Extension popup UI (HTML)
│   ├── popup.js           # Extension logic & communication with Node.js
│   └── icon.png           # Extension icon
├── dns.js                 # Core Node.js server (proxy + DoT resolver)
├── config.json            # Configuration file (port, TTL, DNS servers, sites)
├── .gitignore             # Git ignore file
└── README.md              # Project documentation
```
⚙️ Installation & Setup
Step 1. Server Setup (Node.js)
Make sure you have Node.js installed on your machine or server.
Place `dns.js` and `config.json` in the same directory.
Edit `config.json` if needed (adjust the port or configure your server IP):
```json
   {
     "port": 8888,
     "cacheTtlMinutes": 10,
     "dnsServers": [
       "pereval.portbuddy.tech",
       "free.pereval.top",
       "d.webshiftvpn.ru"
     ],
     "sites": [
       "gemini.google.com",
       "chatgpt.com",
       "openai.com"
     ]
   }
   ```
Run the proxy server:
```bash
   node dns.js
   ```
You should see: `Proxy running on ... (DoT 853, config: ...)`
Step 2. Chrome Extension Setup
Open `chrome://extensions/` in your browser.
Enable Developer mode in the top-right corner.
Click Load unpacked and select the folder containing your extension files.
💡 Usage
Click the extension icon in your browser toolbar to open the control panel.
Sites tab: Add domains you want to route through the proxy, or click "+ Add current tab".
DNS Servers tab: Manage DoT servers and change their priority (Main/Backup) using the `▲` and `▼` buttons.
Toggle switch: Instantly enable or disable proxying in your browser.
📜 License
Distributed under the MIT License. Feel free to use and modify!
