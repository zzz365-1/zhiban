import { materialNames } from "./correction.js";

export const COMPLETION_ACKS = [
  {
    key: "checkedSource",
    label: "我已回到原文核对这项的时间、地点和材料",
  },
  {
    key: "knowBoundary",
    label: "我知道知办不会替我报名、缴费、发送或提交",
  },
  {
    key: "useOfficialChannel",
    label: "我会到官方原渠道办理，并自行确认结果",
  },
];

function displayDate(value) {
  if (value == null || value === "") return "原文未提及";
  if (value instanceof Date) {
    return (
      value.getFullYear() +
      "年" +
      String(value.getMonth() + 1).padStart(2, "0") +
      "月" +
      String(value.getDate()).padStart(2, "0") +
      "日"
    );
  }
  return String(value);
}

function displayTime(value) {
  return value == null || value === "" ? "原文未提及" : String(value);
}

export function buildCompletionChecklist(item, fallbackText = "") {
  const source = item && typeof item === "object" ? item : {};
  const materials = materialNames(source.materials);
  const evidence =
    (source.evidence && source.evidence.quote) ||
    source.quote ||
    (typeof fallbackText === "string" ? fallbackText : "") ||
    "原文依据未记录";
  const timeParts = [displayDate(source.date), displayTime(source.time)].filter(
    (part) => part !== "原文未提及"
  );

  return {
    name: source.name || "未命名事项",
    time: timeParts.length > 0 ? timeParts.join(" ") : "原文未提及",
    location: source.location || "原文未提及",
    materials: materials.length > 0 ? materials.join("、") : "这类事不用交材料",
    evidence,
    boundary: "已办理只是本机记录，不代表学校或外部平台已受理。",
  };
}

export function canConfirmCompletion(checks) {
  const values = checks && typeof checks === "object" ? checks : {};
  return COMPLETION_ACKS.every((ack) => values[ack.key] === true);
}
