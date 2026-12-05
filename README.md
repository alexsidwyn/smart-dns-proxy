Smart DNS & Proxy Extension (Node.js + Chrome Extension)
A lightweight and flexible routing solution for bypassing network restrictions using a custom Node.js proxy server and a Google Chrome extension. This project allows you to seamlessly manage target domains and leverage secure DNS servers (DoT — DNS-over-TLS) with built-in automatic fallback.
🛠 Architecture
1. Node.js Proxy (dns.js) — A local/remote server that:
   * Handles CONNECT requests from the browser.
   * Performs DNS-over-TLS queries (port 853) with automatic fallback across multiple dnsServers.
   * Caches resolved IP addresses for optimal performance.
   * Exposes a REST API (/status, /config) for health monitoring and dynamic configuration updates.
2. Chrome Extension (Manifest V3) — The user interface:
   * Manages browser proxy settings using a PAC script (proxy.settings).
   * Provides a clean popup interface split into tabs for sites and DNS servers.
   * Allows adding the current active tab to the proxy list with a single click.
📂 Repository Structure
├── dns.js          # Core Node.js server (proxy + DoT resolver)
├── config.json     # Configuration file (port, TTL, DNS servers, sites)
├── manifest.json   # Chrome extension manifest (Manifest V3)
├── background.js   # Background service worker (PAC script manager)
├── popup.html      # Extension popup UI (HTML)
├── popup.js        # Extension logic & communication with Node.js
└── icon.png        # Extension icon

⚙️ Installation & Setup
Step 1. Server Setup (Node.js)
1. Make sure you have Node.js installed on your machine or server.
2. Place dns.js and config.json in the same directory.
3. Edit config.json if needed (adjust the port or configure your server IP):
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

4. Run the proxy server:
node dns.js

You should see: Proxy running on ... (DoT 853, config: ...)
Step 2. Chrome Extension Setup
   1. Open Google Chrome and navigate to chrome://extensions/.
   2. Enable Developer mode using the toggle in the top-right corner.
   3. Click Load unpacked and select the folder containing your extension files (manifest.json, background.js, popup.js, popup.html, icon.png).
   4. Note: If your Node.js proxy runs on a remote or local IP other than 127.0.0.1, make sure the host_permissions in manifest.json and the fetch URL in popup.js match your server's IP address.
💡 Usage
   * Click the extension icon in your browser toolbar to open the control panel.
   * Sites Tab: Add custom domains to proxy or click "+ Add current tab" to instantly tunnel the website you are currently viewing.
   * DNS Servers Tab: Manage your DoT servers and adjust their priority (Main/Backup) using the ▲ and ▼ arrows.
   * Toggle Switch: Instantly enable or disable the proxy routing in your browser.
📜 License
Distributed under the MIT License. Feel free to use and modify this code as you like.




Редактируйте самостоятельно или с помощью Gemini
Нажмите в любом месте, чтобы писать самому, или выделите текст, чтобы Gemini помог с правками
