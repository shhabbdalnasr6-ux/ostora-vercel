const DEFAULT_CREDITS = 3;
const CREDIT_COST = 1;

// تخزين مؤقت للرصيد داخل تشغيل الدالة بدون Supabase
const creditsStore = globalThis.__smartServiceCreditsStore || new Map();
globalThis.__smartServiceCreditsStore = creditsStore;

// قائمة الموديلات بالترتيب للتبديل التلقائي عند الفشل
const MODEL_CANDIDATES = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-flash"
];

function getClientKey(req, body) {
  if (body && body.userId && String(body.userId).trim()) {
    return `user:${String(body.userId).trim()}`;
  }
  const forwarded = req.headers["x-forwarded-for"];
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : String(forwarded || req.socket?.remoteAddress || "anonymous").split(",")[0].trim();
  return `ip:${ip || "anonymous"}`;
}

function getCurrentCredits(key) {
  if (!creditsStore.has(key)) {
    creditsStore.set(key, DEFAULT_CREDITS);
  }
  return creditsStore.get(key);
}

async function callGeminiWithModel({ apiKey, model, systemInstruction, finalPrompt }) {
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(geminiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: [
        {
          role: "user",
          parts: [{ text: finalPrompt }]
        }
      ],
      generationConfig: {
        temperature: 0.7
      }
    })
  });

  const data = await response.json();

  if (!response.ok) {
    const message = data?.error?.message || "حدث خطأ أثناء الاتصال بـ Gemini API.";
    const err = new Error(message);
    err.status = response.status;
    err.details = data;
    throw err;
  }

  const outputText =
    data?.candidates?.[0]?.content?.parts
      ?.map((part) => part?.text || "")
      .join("")
      .trim() || "";

  if (!outputText) {
    const err = new Error("لم يتم استلام نص من النموذج.");
    err.status = 502;
    err.details = data;
    throw err;
  }

  return outputText;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_API_KEY is missing in Vercel Environment Variables."
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const {
      url = "",
      prompt = "",
      serviceType = "content",
      language = "Arabic",
      model = ""
    } = body;

    const userInput = prompt || url;
    if (!userInput || !String(userInput).trim()) {
      return res.status(400).json({
        error: "يرجى إدخال رابط أو نص أو طلب للتوليد."
      });
    }

    const clientKey = getClientKey(req, body);
    const currentCredits = getCurrentCredits(clientKey);

    if (currentCredits < CREDIT_COST) {
      return res.status(402).json({
        error: "رصيدك غير كافٍ لإتمام التوليد.",
        remainingCredits: currentCredits
      });
    }

    const modelsToTry = Array.from(
      new Set([
        ...(model && String(model).trim() ? [String(model).trim()] : []),
        ...MODEL_CANDIDATES
      ])
    );

    const systemInstruction = `
أنت مساعد ذكي متخصص في معالجة الروابط والأفكار وتوليد محتوى عالي الجودة ومنظم.
نوع الخدمة المطلوبة: ${serviceType}
اللغة المطلوبة: ${language}
قدّم إجابة واضحة، عملية، ومباشرة دون حشو غير ضروري.
إذا تم إرسال رابط فقط، لخّص الفكرة المحتملة المرتبطة به واستخرج النقاط الرئيسية والأفكار القابلة للتنفيذ بأسلوب منظم.
`.trim();

    const finalPrompt = url && prompt
      ? `الرابط: ${url}\n\nالمطلوب:\n${prompt}`
      : url
      ? `الرابط أو المدخل: ${url}\n\nقم بتحليله وتوليد محتوى مفيد ومنظم بناءً عليه.`
      : String(prompt);

    let outputText = "";
    let usedModel = "";
    let lastError = null;

    for (const candidateModel of modelsToTry) {
      try {
        outputText = await callGeminiWithModel({
          apiKey,
          model: candidateModel,
          systemInstruction,
          finalPrompt
        });
        usedModel = candidateModel;
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!outputText) {
      return res.status(lastError?.status || 502).json({
        error: lastError?.message || "تعذر التوليد من جميع الموديلات المتاحة.",
        triedModels: modelsToTry,
        remainingCredits: currentCredits
      });
    }

    // خصم الرصيد تلقائياً بعد نجاح التوليد فقط
    const remainingCredits = Math.max(0, currentCredits - CREDIT_COST);
    creditsStore.set(clientKey, remainingCredits);

    return res.status(200).json({
      ok: true,
      result: outputText,
      text: outputText,
      modelUsed: usedModel,
      deductedCredits: CREDIT_COST,
      remainingCredits
    });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || "خطأ غير متوقع في الخادم."
    });
  }
}
