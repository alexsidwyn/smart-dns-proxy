const net = require('net');
const tls = require('tls');
const fs = require('fs');
const path = require('path');

const CONFIG_PATH = path.join(__dirname, 'config.json');

const FALLBACK_CONFIG = {
  port: 8888,
  cacheTtlMinutes: 10,
  dnsServers: ['pereval.portbuddy.tech', 'free.pereval.top', 'd.webshiftvpn.ru'],
  sites: [
    'gemini.google.com',
    'aistudio.google.com',
    'makersuite.google.com',
    'clients6.google.com',
    'apis.google.com',
    'withgoogle.com',
    'chatgpt.com',
    'openai.com'
  ]
};

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      return {
        port: Number(raw.port) || 8888,
        cacheTtlMinutes: Number(raw.cacheTtlMinutes) || 10,
        dnsServers: Array.isArray(raw.dnsServers) && raw.dnsServers.length > 0
          ? raw.dnsServers
          : [...FALLBACK_CONFIG.dnsServers],
        sites: Array.isArray(raw.sites) ? raw.sites : [...FALLBACK_CONFIG.sites]
      };
    }
  } catch (err) {
    console.error('Ошибка чтения config.json:', err.message);
  }
  saveConfig(FALLBACK_CONFIG);
  return { ...FALLBACK_CONFIG };
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

let config = loadConfig();
const dnsCache = new Map();
const inFlight = new Map();

fs.watchFile(CONFIG_PATH, { interval: 1000 }, () => {
  config = loadConfig();
  dnsCache.clear();
  console.log('config.json обновлён, кэш очищен');
});

function buildDnsQuery(domain) {
  const labels = domain.split('.');
  const qname = Buffer.concat([
    ...labels.map(l => Buffer.concat([Buffer.from([l.length]), Buffer.from(l)])),
    Buffer.from([0])
  ]);
  const header = Buffer.from([0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  const question = Buffer.concat([qname, Buffer.from([0x00, 0x01, 0x00, 0x01])]);
  const query = Buffer.concat([header, question]);
  const len = Buffer.alloc(2);
  len.writeUInt16BE(query.length);
  return Buffer.concat([len, query]);
}

function parseARecord(dns) {
  if (dns.length < 12) return null;
  const anCount = dns.readUInt16BE(6);
  if (anCount === 0) return null;

  let offset = 12;
  while (offset < dns.length && dns[offset] !== 0) {
    offset += dns[offset] + 1;
  }
  offset += 5;

  for (let i = 0; i < anCount && offset < dns.length; i++) {
    if ((dns[offset] & 0xc0) === 0xc0) {
      offset += 2;
    } else {
      while (offset < dns.length && dns[offset] !== 0) offset += dns[offset] + 1;
      offset += 1;
    }

    if (offset + 10 > dns.length) return null;
    const type = dns.readUInt16BE(offset);
    const rdLength = dns.readUInt16BE(offset + 8);
    offset += 10;

    if (type === 1 && rdLength === 4 && offset + 4 <= dns.length) {
      return `${dns[offset]}.${dns[offset + 1]}.${dns[offset + 2]}.${dns[offset + 3]}`;
    }
    offset += rdLength;
  }
  return null;
}

function querySingleDoT(domain, dnsHost) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let chunks = [];
    let totalLen = 0;

    const done = (err, res) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve(res);
    };

    const socket = tls.connect(853, dnsHost, {
      servername: dnsHost,
      rejectUnauthorized: false
    }, () => {
      socket.write(buildDnsQuery(domain));
    });

    socket.setTimeout(2500);
    socket.on('timeout', () => done(new Error(`Timeout on ${dnsHost}`)));
    socket.on('error', (err) => done(err));

    socket.on('data', (chunk) => {
      chunks.push(chunk);
      totalLen += chunk.length;
      if (totalLen < 2) return;

      const buf = Buffer.concat(chunks, totalLen);
      const expectedLen = buf.readUInt16BE(0);
      if (buf.length < expectedLen + 2) return;

      const ip = parseARecord(buf.subarray(2, expectedLen + 2));
      if (ip) done(null, { ip, server: dnsHost });
      else done(new Error(`No A-record from ${dnsHost}`));
    });

    socket.on('end', () => done(new Error(`Unexpected EOF from ${dnsHost}`)));
  });
}

async function resolveWithFallback(domain) {
  const cached = dnsCache.get(domain);
  if (cached && cached.expires > Date.now()) {
    return cached;
  }

  if (inFlight.has(domain)) {
    return inFlight.get(domain);
  }

  const task = (async () => {
    let lastErr;
    const ttlMs = config.cacheTtlMinutes * 60 * 1000;
    for (const dnsHost of config.dnsServers) {
      try {
        const res = await querySingleDoT(domain, dnsHost);
        const entry = { ip: res.ip, server: res.server, expires: Date.now() + ttlMs };
        dnsCache.set(domain, entry);
        return entry;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('All DNS servers failed');
  })();

  inFlight.set(domain, task);
  try {
    return await task;
  } finally {
    inFlight.delete(domain);
  }
}

async function checkHealth(testDomain = 'gemini.google.com') {
  dnsCache.delete(testDomain);
  const start = Date.now();
  try {
    const res = await resolveWithFallback(testDomain);
    return {
      ok: true,
      dns: res.server,
      primaryDns: config.dnsServers[0],
      dnsServers: config.dnsServers,
      sites: config.sites,
      resolvedIp: res.ip,
      ping: Date.now() - start
    };
  } catch (err) {
    return {
      ok: false,
      dnsServers: config.dnsServers,
      primaryDns: config.dnsServers[0],
      sites: config.sites,
      error: err.message
    };
  }
}

function sendJson(socket, statusCode, payload) {
  const body = JSON.stringify(payload);
  socket.write(
    `HTTP/1.1 ${statusCode} OK\r\n` +
    'Content-Type: application/json\r\n' +
    'Access-Control-Allow-Origin: *\r\n' +
    'Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n' +
    'Access-Control-Allow-Headers: Content-Type\r\n' +
    `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n` +
    body
  );
  socket.end();
}

const server = net.createServer((clientSocket) => {
  clientSocket.setNoDelay(true);
  clientSocket.setTimeout(60000);
  clientSocket.on('timeout', () => clientSocket.destroy());
  clientSocket.on('error', () => clientSocket.destroy());

  clientSocket.once('data', async (chunk) => {
    const headerEnd = chunk.indexOf('\r\n\r\n');
    const headerStr = (headerEnd !== -1 ? chunk.subarray(0, headerEnd) : chunk).toString();
    const extraData = headerEnd !== -1 ? chunk.subarray(headerEnd + 4) : Buffer.alloc(0);

    if (headerStr.startsWith('OPTIONS ')) {
      return sendJson(clientSocket, 200, { ok: true });
    }

    if (headerStr.startsWith('GET /status')) {
      const status = await checkHealth();
      return sendJson(clientSocket, 200, status);
    }

    if (headerStr.startsWith('POST /config')) {
      try {
        const body = JSON.parse(extraData.toString());
        if (Array.isArray(body.dnsServers) && body.dnsServers.length > 0) {
          config.dnsServers = body.dnsServers.map(s => s.trim()).filter(Boolean);
        }
        if (Array.isArray(body.sites)) {
          config.sites = body.sites.map(s => s.trim()).filter(Boolean);
        }
        saveConfig(config);
        dnsCache.clear();
        return sendJson(clientSocket, 200, { ok: true, config });
      } catch {
        return sendJson(clientSocket, 400, { ok: false, error: 'Invalid JSON' });
      }
    }

    const match = headerStr.match(/^CONNECT ([^:]+):(\d+)/);
    if (!match) return clientSocket.destroy();

    const [, host, port] = match;
    try {
      const target = await resolveWithFallback(host);
      const serverSocket = net.connect(Number(port), target.ip, () => {
        serverSocket.setNoDelay(true);
        clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (extraData.length > 0) serverSocket.write(extraData);
        serverSocket.pipe(clientSocket);
        clientSocket.pipe(serverSocket);
      });

      serverSocket.setTimeout(60000);
      serverSocket.on('timeout', () => serverSocket.destroy());
      serverSocket.on('error', () => clientSocket.destroy());
      clientSocket.on('close', () => serverSocket.destroy());
      serverSocket.on('close', () => clientSocket.destroy());
    } catch {
      clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
      clientSocket.destroy();
    }
  });
});

server.listen(config.port, '0.0.0.0', () => {
  console.log(`Прокси запущен на 0.0.0.0:${config.port} (DoT 853, конфиг: ${CONFIG_PATH})`);
});