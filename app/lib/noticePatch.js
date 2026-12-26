import { splitSentences } from "./noticeItems.js";
import { PATCH_WORDS, containsAny, firstIndexOfAny, isPatchSentence, CANCEL_WORDS, KEEP_OTHERS_WORDS, PENDING_WORDS, findDates, findTimes, extractLocation, extractMaterials, extractTargetHint, PENDING_ONLY_PATCH_WORDS, BACK_REFERENCE_WORDS, hasNonPendingPatchWord } from './noticePatch.extract.js';
import { firstPendingWord } from './noticePatch.match.js';

export function buildNoticePatch(rawText) {
  const text = rawText == null ? "" : String(rawText);
  const emptyResult = {
    isPatch: false,
    changes: [],
    keepOthers: false,
    targetHint: "",
    ambiguities: [],
    rawText: text,
  };
  if (!text.trim()) return emptyResult;

  // 切句前的前置判断：只有命中下面任一条才提前返回，
  // 其余情况维持原行为（另行通知照常进切句并记歧义）。
  // 条件一：除“另行通知”外还出现了待定/暂定/择期这类“信息未写全”的说法。
  // 条件二：第一句是完整通知抬头（关于……的通知），且整条原文
  //         没有回指词、也没有别的变更词。
  const hasOtherPendingWord = (function () {
    for (let i = 0; i < PENDING_ONLY_PATCH_WORDS.length; i++) {
      const w = PENDING_ONLY_PATCH_WORDS[i];
      if (w === "另行通知") continue;
      if (text.indexOf(w) !== -1) return true;
    }
    return false;
  })();

  const headSentence = splitSentences(text)[0];
  const headText = headSentence ? String(headSentence.text).trim() : "";
  const isFullNoticeHead =
    headText.indexOf("关于") === 0 &&
    headText.slice(-"的通知".length) === "的通知";

  const noBackRefAndNoOtherPatch =
    !containsAny(text, BACK_REFERENCE_WORDS) && !hasNonPendingPatchWord(text);

  if (
    containsAny(text, PENDING_ONLY_PATCH_WORDS) &&
    noBackRefAndNoOtherPatch &&
    (hasOtherPendingWord || isFullNoticeHead)
  ) {
    return emptyResult;
  }

  const sentences = splitSentences(text);
  const changes = [];
  const ambiguities = [];
  let isPatch = false;
  let keepOthers = false;
  let targetHint = "";

  for (let si = 0; si < sentences.length; si++) {
    const sentence = sentences[si];
    const sText = sentence.text;
    const sStart = sentence.start;

    // 其余不变
    if (containsAny(sText, KEEP_OTHERS_WORDS)) {
      keepOthers = true;
    }

    // 不是变更句：跳过
    if (!isPatchSentence(sText)) continue;
    isPatch = true;

    // 目标提示词（取第一个命中的）
    if (!targetHint) {
      const hint = extractTargetHint(sText);
      if (hint) targetHint = hint;
    }

    const quote = sText;
    const baseStart = sStart;

    // ---- 取消 ----
    const cancelIdx = firstIndexOfAny(sText, CANCEL_WORDS);
    const hasCancel = cancelIdx !== -1;

    // ---- 日期 ----
    const dates = findDates(sText);
    // ---- 时间 ----
    const times = findTimes(sText);

    // ---- 地点 ----
    const location = extractLocation(sText);
    // ---- 材料 ----
    const materials = extractMaterials(sText);

    // 先收集本句产生的变更
    const localChanges = [];

    // 取消：同一条通知里只保留一个。
    // 标题句和正文句常各命中一次，标题的「关于取消某某的通知」和
    // 正文的「因故取消某某」会被收成两条，变更项里带重复项是脏数据。
    // 保留第一次出现的那条，标题在前正文在后，取第一次稳定。
    if (hasCancel) {
      let alreadyHasCancel = false;
      for (let c = 0; c < changes.length; c++) {
        if (changes[c] && changes[c].field === "cancel") {
          alreadyHasCancel = true;
          break;
        }
      }
      if (!alreadyHasCancel) {
        localChanges.push({
          field: "cancel",
          op: "cancel",
          from: null,
          to: null,
          quote: quote,
          start: baseStart,
          end: baseStart + quote.length,
        });
      }
    }

    // 日期变更
    if (dates.length > 0) {
      const fromIdx = sText.indexOf("原定");
      if (fromIdx !== -1) {
        // 原定之后第一个日期是 from
        let fromDate = null;
        for (let i = 0; i < dates.length; i++) {
          if (dates[i].start >= fromIdx) {
            fromDate = dates[i];
            break;
          }
        }
        // 变更词之后第一个日期（且不是 from 那个）是 to
        const patchIdx = firstIndexOfAny(sText, PATCH_WORDS);
        let toDate = null;
        for (let i = 0; i < dates.length; i++) {
          if (fromDate && dates[i].start === fromDate.start) continue;
          if (patchIdx !== -1 && dates[i].start < patchIdx) continue;
          toDate = dates[i];
          break;
        }
        if (toDate) {
          localChanges.push({
            field: "date",
            op: "set",
            from: fromDate ? fromDate.text : null,
            to: toDate.text,
            quote: quote,
            start: baseStart,
            end: baseStart + quote.length,
          });
        } else {
          ambiguities.push("出现变更说法，但没找到新的日期");
        }
      } else {
        // 没有原定
        if (dates.length >= 2) {
          // 两个以上日期，确定不了哪个是新值
          // 仍尝试：变更词之后那个
          const patchIdx = firstIndexOfAny(sText, PATCH_WORDS);
          let toDate = null;
          if (patchIdx !== -1) {
            for (let i = 0; i < dates.length; i++) {
              if (dates[i].start >= patchIdx) {
                toDate = dates[i];
                break;
              }
            }
          }
          if (toDate) {
            localChanges.push({
              field: "date",
              op: "set",
              from: null,
              to: toDate.text,
              quote: quote,
              start: baseStart,
              end: baseStart + quote.length,
            });
          }
          ambiguities.push("一句话里出现多个日期，无法确定哪个是新的日期");
        } else if (dates.length === 1) {
          const patchIdx = firstIndexOfAny(sText, PATCH_WORDS);
          let toDate = null;
          if (patchIdx !== -1) {
            if (dates[0].start >= patchIdx) toDate = dates[0];
          } else {
            toDate = dates[0];
          }
          if (toDate) {
            localChanges.push({
              field: "date",
              op: "set",
              from: null,
              to: toDate.text,
              quote: quote,
              start: baseStart,
              end: baseStart + quote.length,
            });
          }
        }
      }
    }

    // 时间变更
    if (times.length > 0) {
      // 取一个时间作为新值：优先变更词之后的，否则第一个
      const patchIdx = firstIndexOfAny(sText, PATCH_WORDS);
      let toTime = null;
      if (patchIdx !== -1) {
        for (let i = 0; i < times.length; i++) {
          if (times[i].start >= patchIdx) {
            toTime = times[i];
            break;
          }
        }
      }
      if (!toTime) toTime = times[0];
      if (toTime) {
        localChanges.push({
          field: "time",
          op: "set",
          from: null,
          to: toTime.normalized,
          quote: quote,
          start: baseStart,
          end: baseStart + quote.length,
        });
      }
    }

    // 地点变更
    if (location) {
      localChanges.push({
        field: "location",
        op: "set",
        from: null,
        to: location.text,
        quote: quote,
        start: baseStart,
        end: baseStart + quote.length,
      });
    }

    // 材料变更
    if (materials) {
      localChanges.push({
        field: "materials",
        op: "add",
        from: null,
        to: materials,
        quote: quote,
        start: baseStart,
        end: baseStart + quote.length,
      });
    }

    // 歧义：有待定说法且本句没有具体值
    if (containsAny(sText, PENDING_WORDS)) {
      const hasConcrete =
        localChanges.length > 0 ||
        dates.length > 0 ||
        times.length > 0 ||
        location != null ||
        materials != null;
      if (!hasConcrete) {
        ambiguities.push("出现“" + firstPendingWord(sText) + "”，但没有给出具体的新时间或新地点");
      }
    }

    // 歧义：有变更词但抽不出任何新值
    if (localChanges.length === 0 && !containsAny(sText, PENDING_WORDS)) {
      ambiguities.push("这句话像是变更，但没抽到新的值，请核对原文");
    }

    for (let i = 0; i < localChanges.length; i++) {
      changes.push(localChanges[i]);
    }
  }

  return {
    isPatch: isPatch,
    changes: changes,
    keepOthers: keepOthers,
    targetHint: targetHint,
    ambiguities: ambiguities,
    rawText: text,
  };
}

// 对外导出集合与拆分前逐字一致
export { isPatchSentence } from './noticePatch.extract.js';
export { matchPatchTarget, buildPatchReview, applyPatch } from './noticePatch.match.js';
