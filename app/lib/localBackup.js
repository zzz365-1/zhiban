// 本机通知备份的纯函数模块，不依赖 React，也不发任何网络请求。
// 导出 = 把 notices 包一层带元信息的信封；导入 = 校验信封 + 规划新增，绝不覆盖已有通知。

export const BACKUP_APP = "zhiban";
export const BACKUP_FORMAT = "notice-backup";
export const BACKUP_VERSION = 1;

// 生成备份信封：exportedAt 用 ISO 字符串，count 便于人眼核对。
export function buildBackup(notices, now) {
  const list = Array.isArray(notices) ? notices : [];
  const ts = now === undefined || now === null ? Date.now() : now;
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date(ts).toISOString(),
    count: list.length,
    notices: list,
  };
}

export function serializeBackup(notices, now) {
  return JSON.stringify(buildBackup(notices, now), null, 2);
}

// 备份文件名：带导出日期，便于本机多个备份文件区分
export function backupFileName(now) {
  const d = new Date(now === undefined || now === null ? Date.now() : now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return "知办通知备份-" + y + "-" + m + "-" + day + ".json";
}

// 把 ISO 时间格式化成界面可读的本地时间，坏值返回空串
export function formatExportedAt(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    "-" +
    pad(d.getMonth() + 1) +
    "-" +
    pad(d.getDate()) +
    " " +
    pad(d.getHours()) +
    ":" +
    pad(d.getMinutes())
  );
}

// 校验一条通知的最小可用结构：必须是为了本软件能安全存回 localStorage 的形态。
// 不要求字段齐全（老数据可能缺），但 id 必须是字符串，text 必须是字符串，analysis 若存在必须是对象。
function validateNoticeItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return "通知条目不是对象。";
  }
  if (typeof item.id !== "string" || item.id.trim() === "") {
    return "通知缺少有效的 id。";
  }
  if (typeof item.text !== "string") {
    return "通知缺少正文 text。";
  }
  if (item.analysis !== undefined && item.analysis !== null && typeof item.analysis !== "object") {
    return "通知的 analysis 字段格式不对。";
  }
  if (item.items !== undefined && item.items !== null && !Array.isArray(item.items)) {
    return "通知的 items 字段格式不对。";
  }
  return "";
}

// 解析并校验备份文本。
// 返回 { ok: true, backup } 或 { ok: false, error }，失败时不产出任何可用数据。
export function parseBackup(rawText) {
  if (typeof rawText !== "string" || rawText.trim() === "") {
    return { ok: false, error: "文件是空的，没读到任何内容。" };
  }
  let data;
  try {
    data = JSON.parse(rawText);
  } catch (e) {
    return { ok: false, error: "这个文件不是有效的备份文件（内容不是 JSON）。" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, error: "这不是知办导出的备份文件。" };
  }
  if (data.app !== BACKUP_APP || data.format !== BACKUP_FORMAT) {
    return { ok: false, error: "这不是知办导出的备份文件。" };
  }
  if (data.version !== BACKUP_VERSION) {
    return {
      ok: false,
      error:
        "备份文件版本不匹配（文件版本 " +
        String(data.version) +
        "，当前支持 " +
        BACKUP_VERSION +
        "）。",
    };
  }
  if (!Array.isArray(data.notices)) {
    return { ok: false, error: "备份文件里的通知列表格式不对。" };
  }
  if (
    data.exportedAt !== undefined &&
    data.exportedAt !== null &&
    typeof data.exportedAt !== "string"
  ) {
    return { ok: false, error: "备份文件的导出时间格式不对。" };
  }
  // 逐条校验，出问题就整份拒绝，避免半好半坏的导入
  for (let i = 0; i < data.notices.length; i++) {
    const msg = validateNoticeItem(data.notices[i]);
    if (msg) {
      return {
        ok: false,
        error: "备份文件第 " + (i + 1) + " 条有问题：" + msg,
      };
    }
  }
  // 文件内自身也要去重判据一致：同一 id 出现多次时只保留第一条，后续视为重复跳过
  const seenIds = new Set();
  const deduped = [];
  let internalDup = 0;
  for (const n of data.notices) {
    if (seenIds.has(n.id)) {
      internalDup++;
      continue;
    }
    seenIds.add(n.id);
    deduped.push(n);
  }
  return {
    ok: true,
    backup: {
      exportedAt:
        typeof data.exportedAt === "string" ? data.exportedAt : null,
      notices: deduped,
      // 原始条数便于界面如实说明文件里有多少条
      totalInFile: data.notices.length,
      internalDup,
    },
  };
}

// 规划导入：按 id 判重，本机已有的 id 一律跳过，绝不覆盖。
// 返回将要新增的数组、新增条数、跳过条数、被跳过的 id。
export function planImport(localNotices, backup) {
  const local = Array.isArray(localNotices) ? localNotices : [];
  const incoming =
    backup && Array.isArray(backup.notices) ? backup.notices : [];
  const existingIds = new Set();
  for (const n of local) {
    if (n && typeof n.id === "string") existingIds.add(n.id);
  }
  const toAdd = [];
  const skippedIds = [];
  for (const n of incoming) {
    if (existingIds.has(n.id)) {
      skippedIds.push(n.id);
    } else {
      toAdd.push(n);
    }
  }
  return {
    toAdd,
    addCount: toAdd.length,
    skipCount: skippedIds.length,
    skippedIds,
    totalInFile: incoming.length,
  };
}
