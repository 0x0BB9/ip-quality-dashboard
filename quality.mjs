const DATA_CENTER_KEYWORDS = [
  'amazon',
  'aws',
  'azure',
  'cloud',
  'cloudflare',
  'colo',
  'data center',
  'datacenter',
  'digitalocean',
  'gsl networks',
  'google cloud',
  'hetzner',
  'hosting',
  'leaseweb',
  'linode',
  'microsoft',
  'oracle',
  'ovh',
  'server',
  'vultr',
];

const COUNTRY_LANGUAGES = {
  BR: ['pt'],
  CN: ['zh'],
  DE: ['de'],
  ES: ['es', 'ca', 'eu', 'gl'],
  FR: ['fr'],
  GB: ['en'],
  HK: ['zh', 'en'],
  ID: ['id'],
  IN: ['hi', 'en'],
  JP: ['ja'],
  KR: ['ko'],
  MX: ['es'],
  MY: ['ms', 'en', 'zh'],
  NG: ['en'],
  PH: ['en', 'fil'],
  PT: ['pt'],
  SG: ['en', 'zh', 'ms', 'ta'],
  TH: ['th'],
  TW: ['zh'],
  US: ['en', 'es'],
  VN: ['vi'],
};

export function parseOrganization(org = '') {
  const match = String(org).trim().match(/^(AS\d+)\s*(.*)$/i);
  return {
    asn: match?.[1]?.toUpperCase() || '未知',
    organization: match?.[2]?.trim() || String(org).trim() || '未知网络',
  };
}

export function classifyNetwork(org = '') {
  const normalized = String(org).toLowerCase();
  const keyword = DATA_CENTER_KEYWORDS.find((item) => normalized.includes(item));
  if (keyword) {
    return {
      type: '机房/托管网络',
      level: 'warn',
      confidence: 'heuristic',
      reason: `网络组织名称命中“${keyword}”特征词，仅作为启发式判断。`,
    };
  }
  return {
    type: '未识别为机房',
    level: 'neutral',
    confidence: 'unknown',
    reason: '组织名称未命中内置机房特征词，但不能据此证明是住宅或办公网络。',
  };
}

export function detectLocalEnvironment(source = globalThis) {
  const navigatorValue = source.navigator || {};
  let timezone = '未知';
  let locale = '未知';
  try {
    const resolved = source.Intl.DateTimeFormat().resolvedOptions();
    timezone = resolved.timeZone || '未知';
    locale = resolved.locale || '未知';
  } catch {
    // Older or restricted browsers may not expose Intl metadata.
  }
  const languages = Array.isArray(navigatorValue.languages)
    ? navigatorValue.languages.filter(Boolean)
    : [navigatorValue.language].filter(Boolean);
  return {
    timezone,
    locale,
    languages,
    platform: navigatorValue.platform || '未知',
    userAgent: navigatorValue.userAgent || '未知',
  };
}

export function compareTimezone(ipTimezone, localTimezone) {
  if (!ipTimezone || !localTimezone || localTimezone === '未知') {
    return { match: null, label: '数据不足', detail: '缺少 IP 或系统时区。' };
  }
  const match = ipTimezone === localTimezone;
  return {
    match,
    label: match ? '一致' : '不一致',
    detail: match
      ? `${localTimezone} 与 IP 位置时区一致。`
      : `${localTimezone} ≠ ${ipTimezone}`,
  };
}

export function compareLanguage(countryCode, languages = []) {
  const expected = COUNTRY_LANGUAGES[String(countryCode || '').toUpperCase()];
  const normalized = languages.map((value) => String(value).toLowerCase().split('-')[0]);
  if (!countryCode || !expected || normalized.length === 0) {
    return {
      match: null,
      label: '未判断',
      detail: expected ? '浏览器未提供语言。' : '当前国家未配置语言基线。',
    };
  }
  const match = normalized.some((language) => expected.includes(language));
  return {
    match,
    label: match ? '基本一致' : '存在差异',
    detail: match
      ? `语言 ${normalized.join(', ')} 与 ${countryCode} 基线有交集。`
      : `语言 ${normalized.join(', ')} 与 ${countryCode} 常用语言基线无交集。`,
  };
}

function isPublicIp(value) {
  if (!value || typeof value !== 'string') return false;
  if (value.includes(':')) {
    const lower = value.toLowerCase();
    return !(
      lower === '::1' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd')
    );
  }
  const parts = value.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return false;
  return !(
    parts[0] === 10 ||
    parts[0] === 127 ||
    (parts[0] === 169 && parts[1] === 254) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168)
  );
}

export function summarizeWebRtc(addresses = [], publicIp = '') {
  const unique = [...new Set(addresses.filter(Boolean))];
  const extraPublic = unique.filter((address) => isPublicIp(address) && address !== publicIp);
  const privateAddresses = unique.filter((address) => !isPublicIp(address));
  if (extraPublic.length > 0) {
    return {
      state: 'bad',
      label: `发现额外公网地址：${extraPublic.join(', ')}`,
      extraPublic,
      privateAddresses,
    };
  }
  if (privateAddresses.length > 0) {
    return {
      state: 'warn',
      label: `观察到本地地址：${privateAddresses.join(', ')}`,
      extraPublic,
      privateAddresses,
    };
  }
  return {
    state: 'good',
    label: '未观察到额外地址',
    extraPublic,
    privateAddresses,
  };
}

export function calculateRisk({
  network,
  timezoneComparison,
  languageComparison,
  webRtc,
}) {
  const rules = [
    {
      id: 'hosting-network',
      title: '机房网络特征',
      points: 30,
      hit: network?.level === 'warn',
      detail: network?.reason || '没有网络类型信息。',
    },
    {
      id: 'timezone-mismatch',
      title: '时区不一致',
      points: 22,
      hit: timezoneComparison?.match === false,
      detail: timezoneComparison?.detail || '没有时区对比信息。',
    },
    {
      id: 'language-mismatch',
      title: '语言区域差异',
      points: 12,
      hit: languageComparison?.match === false,
      detail: languageComparison?.detail || '没有语言对比信息。',
    },
    {
      id: 'webrtc-public-leak',
      title: '额外公网地址',
      points: 28,
      hit: (webRtc?.extraPublic?.length || 0) > 0,
      detail: webRtc?.label || '没有 WebRTC 检测信息。',
    },
    {
      id: 'webrtc-local-address',
      title: '本地地址可见',
      points: 8,
      hit:
        (webRtc?.privateAddresses?.length || 0) > 0 &&
        (webRtc?.extraPublic?.length || 0) === 0,
      detail: webRtc?.label || '没有 WebRTC 检测信息。',
    },
  ];
  const score = Math.min(
    100,
    rules.filter((rule) => rule.hit).reduce((total, rule) => total + rule.points, 0),
  );
  const level = score >= 55 ? 'high' : score >= 25 ? 'attention' : 'low';
  return { score, level, rules };
}

export function buildReport({ ipData, local, network, timezone, language, webRtc, risk }) {
  return {
    generatedAt: new Date().toISOString(),
    publicNetwork: {
      ip: ipData.ip || '未知',
      city: ipData.city || '未知',
      region: ipData.region || '未知',
      country: ipData.country || '未知',
      timezone: ipData.timezone || '未知',
      organization: ipData.org || '未知',
      networkType: network.type,
      networkTypeBasis: network.reason,
    },
    browserEnvironment: local,
    comparisons: {
      timezone,
      language,
      webRtc,
    },
    heuristicRisk: risk,
    limitations: [
      '风险评分仅来自页面展示的本地规则。',
      '未接入商业代理/VPN、住宅代理或滥用历史数据库。',
      'WebRTC 未观察到地址不等于不存在其他指纹或网络暴露。',
    ],
  };
}
