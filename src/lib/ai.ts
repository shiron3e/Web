const KEY = process.env.OPENROUTER_API_KEY;

const MODELS = [
  "openai/gpt-4o-mini",
  "google/gemini-2.0-flash-001",
  "deepseek/deepseek-chat",
];

type Msg = { role: "system" | "user" | "assistant"; content: string };

export async function chatJson(system: string, user: string, maxTokens = 2200) {
  if (!KEY) throw new Error("OPENROUTER_API_KEY не задан");
  let lastError = "unknown";

  for (const model of MODELS) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "http://localhost:3000",
          "X-Title": "Konspekt",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system } as Msg,
            { role: "user", content: user } as Msg,
          ],
          temperature: 0.4,
          max_tokens: maxTokens,
        }),
      });
      if (!res.ok) {
        lastError = `${model}: ${res.status} ${(await res.text()).slice(0, 300)}`;
        continue;
      }
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        lastError = `${model}: пустой ответ`;
        continue;
      }
      return { model, text: content };
    } catch (e) {
      lastError = `${model}: ${(e as Error).message}`;
    }
  }
  throw new Error(`ИИ недоступен — ${lastError}`);
}

export function parseJson<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(json)?/i, "")
    .replace(/```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("ИИ вернул не JSON");
  return JSON.parse(cleaned.slice(start, end + 1)) as T;
}
