const RISK_RULES = [
  {
    kind: "pending",
    label: "安排待定",
    keyword: "待定",
    message: "通知还没有给出确定安排，办理前请回原渠道确认。",
  },
  {
    kind: "later",
    label: "另行通知",
    keyword: "另行通知",
    message: "具体时间或地点可能后续补充，先不要按猜测安排行动。",
  },
  {
    kind: "teacher",
    label: "以老师通知为准",
    keyword: "以老师通知为准",
    message: "最终要求可能来自后续口头通知，需自行确认。",
  },
  {
    kind: "payment",
    label: "涉及缴费",
    keyword: "需缴费",
    message: "涉及费用时不要转账或付款，先到官方渠道核对。",
  },
  {
    kind: "link",
    label: "含链接",
    keyword: "链接",
    message: "知办不会打开链接，请自行确认链接来源和内容。",
  },
  {
    kind: "attachment",
    label: "含附件",
    keyword: "附件",
    message: "知办不会下载附件，重要要求可能在附件里。",
  },
  {
    kind: "qrcode",
    label: "含二维码",
    keyword: "二维码",
    message: "二维码内容无法由本系统判断，请确认来源后再扫码。",
  },
  {
    kind: "groupfile",
    label: "含群文件",
    keyword: "群文件",
    message: "群文件可能包含关键材料，请到原群或官方渠道查看。",
  },
  {
    kind: "urgent",
    label: "报名从速",
    keyword: "报名从速",
    message: "催促式说法不能替代正式要求，请核对截止时间和名额说明。",
  },
];

export function detectNoticeRisks(text) {
  const source = String(text == null ? "" : text);
  const seen = new Set();
  const hints = [];

  for (const rule of RISK_RULES) {
    if (seen.has(rule.kind)) continue;
    const start = source.indexOf(rule.keyword);
    if (start < 0) continue;
    seen.add(rule.kind);
    hints.push({
      kind: rule.kind,
      label: rule.label,
      message: rule.message,
      quote: source.slice(start, start + rule.keyword.length),
      start,
    });
  }

  return hints;
}
