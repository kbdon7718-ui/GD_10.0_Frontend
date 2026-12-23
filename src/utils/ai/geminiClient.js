import { generateAi } from "../../api/ai";

async function fileToBase64Data(file) {
  if (!file) return null;
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function extractGeminiText(payload) {
  if (typeof payload?.text === "string") return payload.text;
  return "";
}

export async function geminiChat({
  systemPrompt,
  messages,
  imageFile,
  abortSignal,
}) {
  const contents = (Array.isArray(messages) ? messages : []).map((m) => {
    const role = m?.role === "assistant" ? "model" : "user";
    return {
      role,
      parts: [{ text: String(m?.text ?? "") }],
    };
  });

  const imageBase64 = imageFile ? await fileToBase64Data(imageFile) : null;

  const body = {
    systemPrompt: systemPrompt ? String(systemPrompt) : null,
    messages: contents.map((c) => ({
      role: c.role === "model" ? "assistant" : "user",
      text: String(c?.parts?.[0]?.text ?? ""),
    })),
    image: imageFile
      ? {
          mimeType: imageFile.type || "image/jpeg",
          data: imageBase64,
        }
      : null,
  };

  const payload = await generateAi(body, { signal: abortSignal });
  return extractGeminiText(payload);
}
