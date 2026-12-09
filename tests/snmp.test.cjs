// 回归测试：覆盖理光/佳能/惠普耗材分类、二元状态归一化、多色机 0% 区分及中文编码解码
const assert = require('node:assert/strict');

const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
const gb18030Decoder = new TextDecoder('gb18030');

function decodeSnmpValue(value) {
  if (value == null) return '';
  if (Buffer.isBuffer(value)) {
    const end = value.indexOf(0);
    const sliced = end >= 0 ? value.subarray(0, end) : value;
    try {
      return utf8Decoder.decode(sliced).trim();
    } catch {
      return gb18030Decoder.decode(sliced).trim();
    }
  }
  return String(value).trim();
}

function classifySupply(desc, supplyTypeCode, supplyClass) {
  const lower = desc.toLowerCase();
  if (
    supplyClass === 4 ||
    supplyTypeCode === 4 ||
    supplyTypeCode === 8 ||
    supplyTypeCode === 14 ||
    lower.includes('waste') ||
    desc.includes('废弃') ||
    desc.includes('废碳粉') ||
    desc.includes('废粉') ||
    desc.includes('废墨')
  ) {
    return 'waste';
  }
  if (
    supplyTypeCode === 9 ||
    supplyTypeCode === 10 ||
    supplyTypeCode === 15 ||
    supplyTypeCode === 18 ||
    supplyTypeCode === 20 ||
    lower.includes('drum') ||
    lower.includes('imaging') ||
    lower.includes('fuser') ||
    lower.includes('transfer') ||
    desc.includes('感光鼓') ||
    desc.includes('成像') ||
    desc.includes('定影')
  ) {
    return 'other';
  }
  if (
    supplyTypeCode === 3 ||
    supplyTypeCode === 5 ||
    supplyTypeCode === 6 ||
    supplyTypeCode === 21 ||
    lower.includes('toner') ||
    lower.includes('cartridge') ||
    lower.includes('black') ||
    lower.includes('cyan') ||
    lower.includes('magenta') ||
    lower.includes('yellow') ||
    desc.includes('碳粉') ||
    desc.includes('黑') ||
    desc.includes('青') ||
    desc.includes('品红') ||
    desc.includes('黄')
  ) {
    return 'toner';
  }
  return 'other';
}

function normalizeStandardRow(row, rule, errorFlags = { hasNoTonerError: false }) {
  const originalLevel = row.level;
  const originalMax = row.max;
  const type = classifySupply(row.desc, row.supplyTypeCode, row.supplyClass);

  const forceNoToner = rule?.quirks?.force_level_on_error?.no_toner;
  const forceLowToner = rule?.quirks?.force_level_on_error?.low_toner;
  const invMap = rule?.quirks?.invalid_value_mapping;

  let percent = 0;
  let level = originalLevel;
  let max = originalMax;
  let isBinary = false;

  if (
    type === 'toner' &&
    forceNoToner !== undefined &&
    forceLowToner !== undefined &&
    (originalLevel === -2 || originalLevel === -3)
  ) {
    percent = errorFlags.hasNoTonerError ? forceNoToner : forceLowToner;
    level = percent;
    max = 100;
    isBinary = true;
  } else if (originalLevel === -3) {
    percent = invMap?.some_remaining ?? 100;
    level = percent;
    max = 100;
    isBinary = true;
  } else if (originalLevel === -2 || originalMax === -2) {
    percent = invMap?.unknown ?? 50;
    level = percent;
    max = 100;
  } else if (originalLevel === -1) {
    percent = invMap?.other ?? 0;
    level = percent;
    max = 100;
  } else if (originalMax > 0 && originalLevel >= 0) {
    percent = Math.round((originalLevel / originalMax) * 100);
  }

  percent = Math.max(0, Math.min(100, percent));
  if (max <= 0) {
    level = percent;
    max = 100;
  }

  const isRicoh = rule?.brand?.toLowerCase() === 'ricoh';
  if (isRicoh && type === 'toner' && originalLevel === 0 && originalMax > 0) {
    isBinary = true;
  }

  return { color: row.desc, level, max, percent, type, isBinary, rawLevel: originalLevel };
}

function finalizeSupplies(supplies) {
  const toners = supplies.filter((s) => s.type === 'toner');
  const hasIntermediate = toners.some((s) => !s.isBinary && s.percent > 0 && s.percent < 100);
  if (hasIntermediate) {
    for (const s of toners) {
      if (s.rawLevel === 0) s.isBinary = false;
    }
  }
  return supplies;
}

function test(name, fn) {
  try {
    fn();
    console.log('ok  -', name);
  } catch (e) {
    console.error('FAIL -', name);
    console.error(e);
    process.exitCode = 1;
  }
}

const ricoh = {
  brand: 'ricoh',
  quirks: { invalid_value_mapping: { some_remaining: 100, unknown: 50, other: 0 } },
};
const canonLbp = {
  brand: 'canon',
  quirks: { force_level_on_error: { no_toner: 0, low_toner: 100 } },
};

test('Ricoh -3 is normalized to level=100, max=100, isBinary=true (fixes -3% bug)', () => {
  const out = normalizeStandardRow({ desc: 'Black Toner', level: -3, max: 100 }, ricoh);
  assert.equal(out.isBinary, true);
  assert.equal(out.percent, 100);
  assert.equal(out.level, 100);
  assert.equal(out.max, 100);
});

test('Ricoh mono toner at 0% is binary exhausted (MPC 3054)', () => {
  const rows = finalizeSupplies([normalizeStandardRow({ desc: 'cartridge', level: 0, max: 100 }, ricoh)]);
  assert.equal(rows[0].isBinary, true);
  assert.equal(rows[0].percent, 0);
  assert.equal(rows[0].type, 'toner');
});

test('Ricoh color printer with 0% on one toner keeps percentage mode when others have exact %', () => {
  const rows = finalizeSupplies([
    normalizeStandardRow({ desc: 'Cyan Toner', level: 60, max: 100 }, ricoh),
    normalizeStandardRow({ desc: 'Black Toner', level: 0, max: 100 }, ricoh),
  ]);
  assert.equal(rows[0].isBinary, false);
  assert.equal(rows[1].isBinary, false);
  assert.equal(rows[1].percent, 0);
});

test('Canon LBP6300n -2 without noToner error becomes 100% binary normal', () => {
  const out = normalizeStandardRow(
    { desc: 'Cartridge for LBP6300', level: -2, max: 100 },
    canonLbp,
    { hasNoTonerError: false }
  );
  assert.equal(out.isBinary, true);
  assert.equal(out.percent, 100);
  assert.equal(out.level, 100);
});

test('Canon LBP621CW real percentages are preserved and not forced to 100', () => {
  const out = normalizeStandardRow(
    { desc: 'Cyan Cartridge 054', level: 42, max: 100 },
    canonLbp,
    { hasNoTonerError: false }
  );
  assert.equal(out.isBinary, false);
  assert.equal(out.percent, 42);
});

test('Drum / Imaging Unit is classified as other, not toner', () => {
  assert.equal(classifySupply('Black Drum Cartridge', 9, 3), 'other');
  assert.equal(classifySupply('Imaging Unit', undefined, 3), 'other');
  assert.equal(classifySupply('废弃碳粉瓶', undefined, 4), 'waste');
});

test('GB18030 Chinese SNMP string buffer decodes cleanly without mojibake', () => {
  // "黑色碳粉" in GBK: BA DA C9 AB CC BC B7 DB
  const gbkBuf = Buffer.from([0xba, 0xda, 0xc9, 0xab, 0xcc, 0xbc, 0xb7, 0xdb, 0x00]);
  assert.equal(decodeSnmpValue(gbkBuf), '黑色碳粉');
});

console.log('all tests done');
