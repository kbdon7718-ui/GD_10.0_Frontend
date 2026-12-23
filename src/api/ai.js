import { postData } from "./domain";

export const generateAi = (payload, options) =>
  postData("/api/ai/generate", payload, options);
export const captureAiEntry = (payload, options) =>
  postData("/api/ai/entry", payload, options);
export const runAiCommand = (payload, options) =>
  postData("/ai-command", typeof payload === "string" ? { commandText: payload } : payload, options);