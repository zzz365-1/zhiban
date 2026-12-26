#!/usr/bin/env node
// scripts/live-material-normalizer.mjs
// 材料列表清洗模块：normalizeMaterials
// 仅依赖 Node 自带 assert，直接用 node 运行本文件即可执行内置测试；
// 被其它文件 import 时不会自动打印测试日志。

import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

/**
 * 清洗通知中解析出来的材料列表。
 *
 * @param {unknown} input 字符串数组、带 name 字段的对象数组，或其它任意值
 * @returns {string[]} 清洗后的材料名称（保序去重）
 */
export function normalizeMaterials(input) {
  // 规则一：根本不是数组 → 返回空数组
  if (!Array.isArray(input)) return [];

  const result = [];

  for (const item of input) {
    // 规则一：空值 / 缺 name 字段的元素跳过，不抛错
    if (item === null || item === undefined) continue;

    let raw;
    if (typeof item === 'string') {
      raw = item;
    } else if (typeof item === 'object' && typeof item.name === 'string') {
      raw = item.name;
    } else {
      continue; // 数字、嵌套数组、无 name 字段的对象等一律跳过
    }

    // 规则二：去首尾空白，内部连续空白压成一个空格
    let name = raw.replace(/\s+/g, ' ').trim();

    // 规则三：清洗后为空字符串 → 丢弃
    if (name === '') continue;

    // 规则四：书名号处理
    //  - 成对书名号完整保留
    //  - 只有左书名号《而漏了右书名号》→ 补全
    const openIdx = name.indexOf('《');
    if (openIdx !== -1 && name.includes('《', openIdx + 1) === false) {
      const rest = name.slice(openIdx + 1);
      if (!rest.includes('》')) {
        name = name + '》';
      }
    }

    // 规则三：清洗后仅剩孤立碎片（复印件 / 附件 等）→ 丢弃
    //  注意：只丢弃"整项仅是碎片"的情况；"家庭经济困难证明复印件"这类完整名称结尾的复印件必须保留。
    if (isIsolatedFragment(name)) continue;

    // 规则四：按原顺序去重
    if (!result.includes(name)) {
      result.push(name);
    }
  }

  return result;
}

/**
 * 判断清洗后的名称是否仅为孤立碎片。
 * 仅当去掉空白、标点、书名号后，整项内容全部由碎片关键词组成时，才视为碎片。
 */
function isIsolatedFragment(name) {
  // 去掉书名号与常见标点、空白
  const core = name.replace(/[《》【】\[\]()（）<>“”"'、,，。.．:：;；\-—_·\s]/g, '');
  if (core === '') return true; // 只剩标点/书名号

  const fragments = ['复印件', '复制件', '附件', '材料', '证明'];
  let rest = core;
  for (const frag of fragments) {
    rest = rest.split(frag).join('');
  }
  // 整项内容全被碎片关键词消耗掉 → 孤立碎片
  return rest === '';
}


// ============================================================
// 内置测试：仅在直接以 node 运行本文件时执行
// 其它文件 import { normalizeMaterials } 时不会打印测试日志
// ============================================================

// 用当前文件地址和命令行入口地址比较，判断是否为直接运行
const isDirectRun =
  typeof process.argv[1] === 'string' &&
  process.argv[1].length > 0 &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

function runTests() {
  const cases = [];

  const check = (label, fn) => {
    fn();
    cases.push(label);
    console.log(`PASS: ${label}`);
  };

  // 1. 带书名号的材料完整保留
  check('带书名号的材料完整保留', () => {
    const out = normalizeMaterials(['《家庭经济困难认定表》', '《助学贷款申请表》']);
    assert.deepEqual(out, ['《家庭经济困难认定表》', '《助学贷款申请表》']);
  });

  // 2. 带 name 字段的对象数组
  check('带 name 字段的对象数组', () => {
    const out = normalizeMaterials([
      { name: '家庭经济困难认定表' },
      { name: '《助学贷款申请表》' },
    ]);
    assert.deepEqual(out, ['家庭经济困难认定表', '《助学贷款申请表》']);
  });

  // 3. 漏右书名号 → 补全 → 再去重
  check('漏右书名号补全后去重', () => {
    const out = normalizeMaterials(['《家庭经济困难认定表', '《家庭经济困难认定表》']);
    assert.deepEqual(out, ['《家庭经济困难认定表》']);
  });

  // 4. 纯碎片丢弃，但完整复印件名称保留
  check('纯碎片丢弃但完整复印件名称保留', () => {
    const out = normalizeMaterials([
      '复印件',
      '附件',
      '   ',
      '家庭经济困难证明复印件',
    ]);
    assert.deepEqual(out, ['家庭经济困难证明复印件']);
  });

  // 5. 中间多空格压缩
  check('内部多空格压缩', () => {
    const out = normalizeMaterials(['  家庭  经济  困难   认定表  ']);
    assert.deepEqual(out, ['家庭 经济 困难 认定表']);
  });

  // 6. 重复项去重且保序
  check('重复项去重保序', () => {
    const out = normalizeMaterials([
      '乙材料',
      '甲材料',
      '乙材料',
      '丙材料',
      '甲材料',
    ]);
    assert.deepEqual(out, ['乙材料', '甲材料', '丙材料']);
  });

  // 7. 边界：传入 null、undefined、字符串等非数组时返回空数组
  check('非数组输入返回空数组', () => {
    assert.deepEqual(normalizeMaterials(null), []);
    assert.deepEqual(normalizeMaterials(undefined), []);
    assert.deepEqual(normalizeMaterials('家庭经济困难认定表'), []);
    assert.deepEqual(normalizeMaterials(123), []);
    assert.deepEqual(normalizeMaterials({ name: 'x' }), []);
  });

  // 8. 边界：嵌套数组与数字元素跳过不抛错
  check('嵌套数组与数字元素跳过不抛错', () => {
    const out = normalizeMaterials([
      ['嵌套', '数组'],
      42,
      null,
      undefined,
      { foo: 'bar' },
      { name: '正常材料' },
      '  正常材料  ',
    ]);
    assert.deepEqual(out, ['正常材料']);
  });

  console.log(`PASS: ${cases.length} / TOTAL: ${cases.length}`);
}

if (isDirectRun) {
  runTests();
}
