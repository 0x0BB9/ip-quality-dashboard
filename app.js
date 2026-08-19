import {
  buildReport,
  calculateRisk,
  classifyNetwork,
  compareLanguage,
  compareTimezone,
  detectLocalEnvironment,
  parseOrganization,
  summarizeWebRtc,
} from './quality.mjs';

const IPINFO_URL = 'https://ipinfo.io/json';
const DEMO_DATA = {
  ip: '203.0.113.50',
  city: 'Tokyo',
  region: 'Tokyo',
  country: 'JP',
  loc: '35.6762,139.6503',
  org: 'AS64500 Example Hosting Network',
  postal: '150-0002',
  timezone: 'Asia/Tokyo',
};

const state = {
  report: null,
  running: false,
};

const elements = {
  rerun: document.querySelector('#rerun-button'),
  copyIp: document.querySelector('#copy-ip'),
  copyReport: document.querySelector('#copy-report'),
  ip: document.querySelector('#ip-address'),
  ipSource: document.querySelector('#ip-source'),
  asn: document.querySelector('#asn-value'),
  org: document.querySelector('#org-value'),
  networkType: document.querySelector('#network-type'),
  country: document.querySelector('#country-code'),
  location: document.querySelector('#location-value'),
  timezone: document.querySelector('#timezone-value'),
  networkEvidence: document.querySelector('#network-evidence'),
  environmentEvidence: document.querySelector('#environment-evidence'),
  ruleList: document.querySelector('#rule-list'),
  raw: document.querySelector('#raw-output'),
  checkedAt: document.querySelector('#checked-at'),
  banner: document.querySelector('#status-banner'),
  statusSymbol: document.querySelector('#status-symbol'),
  statusKicker: document.querySelector('#status-kicker'),
  statusTitle: document.querySelector('#status-title'),
  statusDescription: document.querySelector('#status-description'),
  score: document.querySelector('#risk-score'),
  heroScore: document.querySelector('#hero-score'),
  meter: document.querySelector('#risk-meter'),
};

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function evidenceRow(label, value, stateValue = 'neutral') {
  return `
    <div class="evidence-row is-${stateValue}">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <i aria-hidden="true"></i>
    </div>`;
}

function countryName(code) {
  try {
    return new Intl.DisplayNames(['zh-CN'], { type: 'region' }).of(code) || code;
  } catch {
    return code || '未知';
  }
}

function renderLocalEnvironment(local) {
  elements.environmentEvidence.innerHTML = [
    evidenceRow('系统时区', local.timezone, 'neutral'),
    evidenceRow('浏览器语言', local.languages.join(', ') || '未知', 'neutral'),
    evidenceRow('Intl locale', local.locale, 'neutral'),
    evidenceRow('时区一致性', '等待公网位置数据', 'neutral'),
    evidenceRow('语言一致性', '等待公网位置数据', 'neutral'),
  ].join('');
}

async function fetchIpData() {
  if (new URLSearchParams(location.search).get('demo') === '1') {
    await new Promise((resolve) => setTimeout(resolve, 450));
    return { data: DEMO_DATA, source: '演示数据（?demo=1）' };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(IPINFO_URL, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (response.status === 429) {
      throw new Error('IPinfo 公共接口请求次数受限（HTTP 429），这不代表网络不通。');
    }
    if (!response.ok) {
      throw new Error(`IPinfo 返回 HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data.ip) throw new Error('IPinfo 响应中没有公网 IP。');
    return { data, source: 'IPinfo 公共接口' };
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('连接 IPinfo 超过 8 秒，请检查本机网络或代理设置。');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function detectWebRtcAddresses(timeoutMs = 1800) {
  if (!('RTCPeerConnection' in window)) return [];
  const addresses = new Set();
  const connection = new RTCPeerConnection({ iceServers: [] });
  connection.createDataChannel('network-observation');
  connection.onicecandidate = (event) => {
    const candidate = event.candidate?.candidate || '';
    const match = candidate.match(/(?:\d{1,3}\.){3}\d{1,3}|(?:[a-f0-9]{1,4}:){2,7}[a-f0-9]{1,4}/i);
    if (match) addresses.add(match[0]);
  };
  try {
    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);
    await new Promise((resolve) => setTimeout(resolve, timeoutMs));
  } catch {
    return [];
  } finally {
    connection.close();
  }
  return [...addresses];
}

function renderReport({ ipData, source, local, network, timezone, language, webRtc, risk }) {
  const organization = parseOrganization(ipData.org);
  const country = countryName(ipData.country);

  elements.ip.textContent = ipData.ip;
  elements.ipSource.textContent = `数据来源：${source}`;
  elements.copyIp.disabled = false;
  elements.asn.textContent = organization.asn;
  elements.org.textContent = organization.organization;
  elements.networkType.textContent = network.type;
  elements.networkType.className = `tag ${network.level === 'warn' ? 'tag-warn' : 'tag-neutral'}`;
  elements.country.textContent = ipData.country || '--';
  elements.location.textContent = [country, ipData.region, ipData.city].filter(Boolean).join(' · ');
  elements.timezone.textContent = ipData.timezone || '时区未知';
  elements.timezone.className = `tag ${timezone.match === false ? 'tag-bad' : 'tag-good'}`;

  elements.networkEvidence.innerHTML = [
    evidenceRow('IP 类型', network.type, network.level),
    evidenceRow('代理/VPN 情报', '未接入商业数据源', 'neutral'),
    evidenceRow('滥用记录', '未接入滥用数据库', 'neutral'),
    evidenceRow('WebRTC 地址', webRtc.label, webRtc.state),
  ].join('');

  elements.environmentEvidence.innerHTML = [
    evidenceRow('系统时区', local.timezone, timezone.match === false ? 'bad' : 'good'),
    evidenceRow('浏览器语言', local.languages.join(', ') || '未知', language.match === false ? 'bad' : 'good'),
    evidenceRow('Intl locale', local.locale, 'neutral'),
    evidenceRow('时区一致性', timezone.label, timezone.match === false ? 'bad' : timezone.match ? 'good' : 'neutral'),
    evidenceRow('语言一致性', language.label, language.match === false ? 'warn' : language.match ? 'good' : 'neutral'),
  ].join('');

  elements.ruleList.innerHTML = risk.rules
    .map(
      (rule) => `
        <div class="rule-card ${rule.hit ? 'is-hit' : 'is-clear'}">
          <div class="rule-topline">
            <strong>${escapeHtml(rule.title)}</strong>
            <span class="rule-points">${rule.hit ? `+${rule.points}` : '+0'}</span>
          </div>
          <p>${escapeHtml(rule.detail)}</p>
        </div>`,
    )
    .join('');

  elements.score.textContent = String(risk.score);
  elements.heroScore.textContent = String(risk.score).padStart(2, '0');
  elements.meter.style.width = `${risk.score}%`;
  elements.banner.dataset.level = risk.level;
  elements.statusSymbol.className = 'status-symbol is-complete';

  const messages = {
    low: ['低风险信号', '未发现明显环境冲突', '仍需结合稳定性、共享程度和业务平台实际规则判断。'],
    attention: ['需要关注', '存在可解释的环境差异', '展开评分依据，优先检查机房网络、时区和浏览器语言。'],
    high: ['高风险信号', '多项网络环境特征不一致', '该结果用于排查环境，不代表任何第三方平台的正式判定。'],
  };
  const [kicker, title, description] = messages[risk.level];
  elements.statusKicker.textContent = kicker;
  elements.statusTitle.textContent = title;
  elements.statusDescription.textContent = description;

  state.report = buildReport({ ipData, local, network, timezone, language, webRtc, risk });
  elements.raw.textContent = JSON.stringify(state.report, null, 2);
  elements.copyReport.disabled = false;
  elements.checkedAt.textContent = new Date().toLocaleString('zh-CN', { hour12: false });
}

function renderError(error, local) {
  elements.banner.dataset.level = 'error';
  elements.statusSymbol.className = 'status-symbol is-error';
  elements.statusKicker.textContent = '检测未完成';
  elements.statusTitle.textContent = '无法获取公网出口信息';
  elements.statusDescription.textContent = error.message || String(error);
  elements.ip.textContent = '获取失败';
  elements.ipSource.textContent = '请确认当前网络可以访问 ipinfo.io';
  elements.raw.textContent = JSON.stringify(
    {
      error: error.message || String(error),
      checkedAt: new Date().toISOString(),
      localEnvironment: local,
      troubleshooting: [
        '在 Terminal 执行 curl -v https://ipinfo.io/json',
        '确认 DNS 解析与 HTTPS 443 连接正常',
        'HTTP 429 表示共享公共接口限流，不是网络中断',
      ],
    },
    null,
    2,
  );
  elements.checkedAt.textContent = new Date().toLocaleString('zh-CN', { hour12: false });
}

async function runDetection() {
  if (state.running) return;
  state.running = true;
  elements.rerun.disabled = true;
  elements.banner.dataset.level = '';
  elements.statusSymbol.className = 'status-symbol';
  elements.statusKicker.textContent = '正在建立网络画像';
  elements.statusTitle.textContent = '检测公网出口与本地环境';
  elements.statusDescription.textContent = '通常需要 2–5 秒，请保持当前页面打开。';
  const local = detectLocalEnvironment(window);
  renderLocalEnvironment(local);
  try {
    const [{ data: ipData, source }, webRtcAddresses] = await Promise.all([
      fetchIpData(),
      detectWebRtcAddresses(),
    ]);
    const network = classifyNetwork(ipData.org);
    const timezone = compareTimezone(ipData.timezone, local.timezone);
    const language = compareLanguage(ipData.country, local.languages);
    const webRtc = summarizeWebRtc(webRtcAddresses, ipData.ip);
    const risk = calculateRisk({ network, timezoneComparison: timezone, languageComparison: language, webRtc });
    renderReport({ ipData, source, local, network, timezone, language, webRtc, risk });
  } catch (error) {
    renderError(error, local);
  } finally {
    state.running = false;
    elements.rerun.disabled = false;
  }
}

async function copyText(text, button, originalLabel) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = '已复制';
    setTimeout(() => { button.textContent = originalLabel; }, 1200);
  } catch {
    button.textContent = '复制失败';
    setTimeout(() => { button.textContent = originalLabel; }, 1200);
  }
}

elements.rerun.addEventListener('click', runDetection);
elements.copyIp.addEventListener('click', () => copyText(elements.ip.textContent, elements.copyIp, '复制'));
elements.copyReport.addEventListener('click', () => {
  if (state.report) copyText(JSON.stringify(state.report, null, 2), elements.copyReport, '复制报告');
});

runDetection();
