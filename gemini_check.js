/**
 * Surge 二合一脚本 v5（免 MITM 版）：Gemini可用测试
 * 打开 Gemini 自动检测不可用弹窗 + 首页 Panel 手动检测（已去除延迟显示）
 */

const TARGET_HOST = "robinfrontend-pa.googleapis.com";
const CHECK_URL = "https://gemini.google.com/";
const COOLDOWN_SEC = 60; // 自动检测冷却时间（秒）
const TS_KEY = "gemini_v5_auto_ts";

// Gemini 明确不支持的地区（三位 ISO 国家码）
const BLOCKED_REGIONS = new Set([
  "CHN", // 中国大陆
  "HKG", // 中国香港
  "MAC", // 中国澳门
  "RUS", // 俄罗斯
  "BLR", // 白俄罗斯
  "IRN", // 伊朗
  "PRK", // 朝鲜
  "SYR", // 叙利亚
  "CUB", // 古巴
]);

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
};

function checkGemini(callback) {
  $httpClient.get(
    {
      url: CHECK_URL,
      timeout: 8,
      headers: HEADERS,
    },
    (error, response, data) => {
      if (error || !data) {
        callback({
          ok: null,
          region: "未知",
          msg: error ? String(error) : "响应为空",
        });
        return;
      }

      const body = String(data);
      // 提取 Google 判定的三位国家码（如 USA / JPN / SGP / HKG / CHN）
      const regionMatch = body.match(/,2,1,200,"([A-Z]{3})"/);
      const region = regionMatch ? regionMatch[1] : null;

      if (region) {
        callback({
          ok: !BLOCKED_REGIONS.has(region),
          region,
          msg: BLOCKED_REGIONS.has(region)
            ? `当前不可用(${region})`
            : `当前可用(${region})`,
        });
        return;
      }

      // 兜底：未提取到国家码时检查页面是否包含不可用提示
      if (
        /not\s+(?:yet\s+)?available\s+in\s+your\s+(?:country|location)/i.test(
          body
        )
      ) {
        callback({
          ok: false,
          region: "未知",
          msg: "当前不可用(未知)",
        });
      } else {
        callback({
          ok: null,
          region: "未知",
          msg: `未能解析地区码 (HTTP ${response ? response.status : 0})`,
        });
      }
    }
  );
}

// ==========================================
// 模式一：打开 Gemini App 自动旁路检测 (type=rule)
// ==========================================
if (typeof $request !== "undefined") {
  if ($request.hostname !== TARGET_HOST) {
    $done({ matched: false });
  } else {
    const now = Date.now();
    const last = Number($persistentStore.read(TS_KEY) || 0);

    if (now - last < COOLDOWN_SEC * 1000) {
      $done({ matched: false });
    } else {
      $persistentStore.write(String(now), TS_KEY);
      checkGemini((res) => {
        if (res.ok === false) {
          $notification.post("Gemini可用测试", "", `当前不可用(${res.region})`);
        }
        // 始终放行，交给你原本的分流规则
        $done({ matched: false });
      });
    }
  }
}

// ==========================================
// 模式二：首页 Panel 手动点击检测 (type=generic)
// ==========================================
else {
  checkGemini((res) => {
    if (res.ok === null) {
      $done({
        title: "Gemini可用测试",
        content: `检测异常: ${res.msg}`,
        icon: "exclamationmark.triangle.fill",
        "icon-color": "#FF9500",
      });
    } else if (res.ok === false) {
      $done({
        title: "Gemini可用测试",
        content: `当前不可用(${res.region})`,
        icon: "xmark.octagon.fill",
        "icon-color": "#FF3B30",
      });
    } else {
      $done({
        title: "Gemini可用测试",
        content: `当前可用(${res.region})`,
        icon: "checkmark.seal.fill",
        "icon-color": "#34C759",
      });
    }
  });
}
