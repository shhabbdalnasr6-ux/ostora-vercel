export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "الطريقة غير مسموحة. استخدم POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "متغير البيئة GEMINI_API_KEY غير مضبوط في إعدادات Vercel."
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const url = (body.url || "").trim();
    const format = (body.format || "مقال").trim();
    const currentCredits = Number.isFinite(Number(body.credits)) ? Number(body.credits) : 3;

    if (!url) {
      return res.status(400).json({ error: "يرجى إدخال رابط يوتيوب أو مقال أولاً." });
    }

    if (currentCredits <= 0) {
      return res.status(402).json({
        error: "انتهت المحاولات المجانية المتاحة (0 نقطة).",
        credits: 0
      });
    }

    const prompt = [
      "أنت مساعد تحرير عربي محترف لمنصة (مداد).",
      `المطلوب: توليد محتوى عربي منظم وجاهز للنشر بصيغة (${format}) بناءً على الرابط التالي: ${url}`,
      "إذا كان الرابط لصفحة ويب أو فيديو خارجي تعذر فتحه مباشرة، قدم مسودة منظمة ومفيدة مبنية على موضوع الرابط وعنوانه أو سياقه دون اختلاق حقائق مؤكدة كوقائع حتمية، ووضح ذلك بإيجاز.",
      "اجعل التنسيق واضحاً بعناوين وفقرات مرتبة باللغة العربية."
    ].join("\n");

    const preferredModels = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"];
    const candidateModels = [...preferredModels];

    try {
      const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
      const listRes = await fetch(listUrl);
      if (listRes.ok) {
        const listData = await listRes.json();
        const available = (listData?.models || [])
          .filter((m) => Array.isArray(m?.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
          .map((m) => String(m?.name || "").replace(/^models\//, ""))
          .filter((name) => name && name.includes("gemini"));

        for (const name of available) {
          if (!candidateModels.includes(name)) {
            candidateModels.push(name);
          }
        }
      }
    } catch {
      // في حال تعذر جلب قائمة الموديلات نستمر بالقائمة الافتراضية
    }

    let generatedText = "";
    let usedModel = "";
    let lastError = "تعذر الاتصال بنموذج التوليد حالياً.";

    for (const model of candidateModels) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }]
          })
        });

        const data = await response.json();

        if (!response.ok) {
          lastError = data?.error?.message || `فشل النموذج ${model} (${response.status})`;
          continue;
        }

        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((part) => part?.text || "")
            .join("")
            .trim() || "";

        if (text) {
          generatedText = text;
          usedModel = model;
          break;
        } else {
          lastError = `لم يُرجع النموذج ${model} نصاً.`;
        }
      } catch (err) {
        lastError = err?.message || `خطأ أثناء استدعاء ${model}`;
      }
    }

    if (!generatedText) {
      return res.status(502).json({
        error: `تعذر توليد المحتوى حالياً: ${lastError}`,
        credits: currentCredits
      });
    }

    const remainingCredits = Math.max(0, currentCredits - 1);

    return res.status(200).json({
      ok: true,
      content: generatedText,
      model: usedModel,
      credits: remainingCredits
    });
  } catch (error) {
    return res.status(500).json({
      error: error?.message || "حدث خطأ غير متوقع في الخادم."
    });
  }
}
