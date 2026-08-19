import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateRisk,
  classifyNetwork,
  compareLanguage,
  compareTimezone,
  parseOrganization,
  summarizeWebRtc,
} from '../quality.mjs';

test('parses ASN and organization', () => {
  assert.deepEqual(parseOrganization('AS137409 GSL Networks Pty LTD'), {
    asn: 'AS137409',
    organization: 'GSL Networks Pty LTD',
  });
});

test('classifies a known hosting organization as heuristic', () => {
  const result = classifyNetwork('AS137409 GSL Networks Pty LTD');
  assert.equal(result.type, '机房/托管网络');
  assert.equal(result.level, 'warn');
  assert.equal(result.confidence, 'heuristic');
});

test('compares timezone and country language', () => {
  assert.equal(compareTimezone('Asia/Tokyo', 'Asia/Shanghai').match, false);
  assert.equal(compareLanguage('JP', ['zh-CN', 'en-US']).match, false);
  assert.equal(compareLanguage('JP', ['ja-JP', 'en-US']).match, true);
});

test('detects an extra WebRTC public IP', () => {
  const result = summarizeWebRtc(['192.168.1.20', '198.51.100.9'], '203.0.113.5');
  assert.deepEqual(result.extraPublic, ['198.51.100.9']);
  assert.equal(result.state, 'bad');
});

test('builds a transparent risk score from hit rules', () => {
  const result = calculateRisk({
    network: { level: 'warn', reason: 'hosting' },
    timezoneComparison: { match: false, detail: 'mismatch' },
    languageComparison: { match: false, detail: 'mismatch' },
    webRtc: { extraPublic: [], privateAddresses: [], label: 'clear' },
  });
  assert.equal(result.score, 64);
  assert.equal(result.level, 'high');
  assert.deepEqual(
    result.rules.filter((rule) => rule.hit).map((rule) => rule.id),
    ['hosting-network', 'timezone-mismatch', 'language-mismatch'],
  );
});
