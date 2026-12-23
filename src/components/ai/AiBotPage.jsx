import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Label } from "../ui/label";
import { RoleLayout } from "../RoleLayout";

import { ArrowLeft, ImagePlus, Loader2, Send } from "lucide-react";

import { runAiCommand, captureAiEntry } from "../../api/ai";
import { useApiMutation } from "../../utils/useApiResource";
import { geminiChat } from "../../utils/ai/geminiClient";

function extractJsonObject(text) {
  const s = String(text || "");
  const firstBrace = s.indexOf("{");
  const lastBrace = s.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  const candidate = s.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(candidate);
  } catch (_e) {
    return null;
  }
}

function normalizeFormPayload(payload) {
  const p = payload && typeof payload === "object" ? payload : {};
  const fields = Array.isArray(p.fields) ? p.fields : [];
  const normalizedFields = fields
    .filter((f) => f && typeof f === "object")
    .map((f, idx) => ({
      key: String(f.key || f.name || `field_${idx}`),
      label: String(f.label || f.key || f.name || `Field ${idx + 1}`),
      value: f.value == null ? "" : String(f.value),
    }));

  return {
    entryType: String(p.entryType || p.type || "unknown"),
    fields: normalizedFields,
    notes: p.notes == null ? "" : String(p.notes),
  };
}

export default function AiBotPage({ role = "owner" }) {
  const navigate = useNavigate();

  const fileInputRef = useRef(null);

  const [imageFile, setImageFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [chatPending, setChatPending] = useState(false);
  const [chatDraft, setChatDraft] = useState("");

  const [botMessages, setBotMessages] = useState(() => [
    {
      role: "assistant",
      text: "Hello! Add a photo and press Done. I will prepare the form for you.",
    },
  ]);

  const [formDraft, setFormDraft] = useState(null);
  const { mutate: executeAiCommand } = useApiMutation(runAiCommand, {
    successMessage: "",
    errorMessage: () => "",
    refreshOnSuccess: false,
  });
  const { mutate: submitAiEntry, loading: submitting } = useApiMutation(captureAiEntry, {
    successMessage: "Entry submitted",
    refreshOnSuccess: false,
  });

  const chatSystemPrompt = useMemo(() => {
    const roleLabel = role === "manager" ? "Manager" : "Owner";
    return [
      "You are Godam AI Assistant.",
      `The user is a ${roleLabel} using Godam software for data collection and data entry.`,
      "Be helpful and practical.",
      "Ask short clarifying questions if needed.",
      "Reply in simple Hindi (mix Hindi/English ok).",
    ].join("\n");
  }, [role]);

  const imageToFormSystemPrompt = useMemo(() => {
    const roleLabel = role === "manager" ? "Manager" : "Owner";
    return [
      "You are Godam AI Assistant.",
      `The user is a ${roleLabel} using Godam software for data collection.`,
      "You will receive an image. Extract structured data suitable for data-entry.",
      "Return ONLY valid JSON (no markdown, no backticks).",
      "JSON schema:",
      "{",
      '  \"entryType\": \"...\",',
      '  \"fields\": [ { \"key\": \"...\", \"label\": \"...\", \"value\": \"...\" } ],',
      '  \"notes\": \"...\"',
      "}",
      "Use Hindi labels where helpful.",
    ].join("\n");
  }, [role]);

  const pickPhoto = () => {
    fileInputRef.current?.click?.();
  };

  const onPhotoSelected = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setFormDraft(null);
    setBotMessages((prev) => [
      ...prev,
      { role: "user", text: `Photo added: ${file.name}` },
      { role: "assistant", text: "Ok. Ab Done dabao to main analyze karu." },
    ]);
    e.target.value = "";
  };

  const sendChat = async () => {
    const text = String(chatDraft || "").trim();
    if (!text) return;
    if (chatPending || analyzing || submitting) return;

    setChatPending(true);
    setBotMessages((prev) => [...prev, { role: "user", text }]);
    setChatDraft("");

    try {
      // Slash-command: structured entry parsing
      // Usage: /entry Raju kabadiwala iron 12kg rate 32 cash
      if (text.toLowerCase().startsWith("/entry ")) {
        const cmd = text.slice("/entry ".length).trim();
        if (!cmd) throw new Error("/entry ke baad command likho");

        const data = await executeAiCommand(cmd);
        const pretty = JSON.stringify(data, null, 2);
        setBotMessages((prev) => [
          ...prev,
          { role: "assistant", text: pretty || "{}" },
        ]);
        return;
      }

      const nextMessages = [...botMessages, { role: "user", text }];
      const reply = await geminiChat({
        systemPrompt: chatSystemPrompt,
        messages: nextMessages,
      });

      setBotMessages((prev) => [...prev, { role: "assistant", text: reply || "(No response)" }]);
    } catch (e) {
      toast.error("AI error", { description: e?.message || "Failed" });
      setBotMessages((prev) => [...prev, { role: "assistant", text: "Sorry, I could not reply right now. Please try again." }]);
    } finally {
      setChatPending(false);
    }
  };

  const analyzeToForm = async () => {
    if (!imageFile) {
      toast.error("Add a photo first");
      return;
    }
    if (analyzing) return;

    setAnalyzing(true);
    setBotMessages((prev) => [...prev, { role: "user", text: "Done" }]);

    try {
      const responseText = await geminiChat({
        systemPrompt: imageToFormSystemPrompt,
        messages: [{ role: "user", text: "Analyze this image and generate the JSON form." }],
        imageFile,
      });

      const parsed = extractJsonObject(responseText);
      if (!parsed) {
        setBotMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: "The image was analyzed, but the form data could not be read. Please try again.",
          },
        ]);
        return;
      }

      const nextForm = normalizeFormPayload(parsed);
      setFormDraft(nextForm);

      setBotMessages((prev) => [
        ...prev,
        { role: "assistant", text: "The form is ready. Review or edit it, then press Done below." },
      ]);
    } catch (e) {
      toast.error("Gemini error", { description: e?.message || "Failed" });
      setBotMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Sorry, the image could not be analyzed right now. Please try again shortly." },
      ]);
    } finally {
      setAnalyzing(false);
    }
  };

  const updateField = (idx, patch) => {
    setFormDraft((prev) => {
      if (!prev) return prev;
      const fields = Array.isArray(prev.fields) ? [...prev.fields] : [];
      fields[idx] = { ...fields[idx], ...patch };
      return { ...prev, fields };
    });
  };

  const submitEntry = async () => {
    if (!formDraft) {
      toast.error("The form is not ready yet");
      return;
    }
    if (submitting) return;

    try {
      await submitAiEntry({
        role,
        entryType: formDraft.entryType,
        fields: formDraft.fields,
        notes: formDraft.notes,
        source: "gemini-image",
        image: imageFile
          ? { name: imageFile.name, type: imageFile.type, size: imageFile.size }
          : null,
      });

      setBotMessages((prev) => [
        ...prev,
        { role: "user", text: "Done" },
        { role: "assistant", text: "Done. Entry system me chali gayi." },
      ]);

      // Reset for next entry
      setImageFile(null);
      setFormDraft(null);
    } catch (_e) {
      // useApiMutation surfaces the normalized server message.
    }
  };

  return (
    <RoleLayout
      role={role}
      contentWidth="wide"
      sectionKey={`${role}:ai-bot`}
      sectionName="AI Bot"
      headerActions={(
        <>
          <Button variant="ghost" size="icon" aria-label="Back" title="Back" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <Button variant="outline" onClick={() => navigate("/")}>Home</Button>
        </>
      )}
    >
      <div className="min-w-0 space-y-4 app-content-safe-bottom">
        <div>
          <h1 className="text-base font-semibold text-foreground">AI Bot</h1>
          <p className="text-xs text-muted-foreground">Photo → Form → Done</p>
        </div>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Chat</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2" aria-live="polite">
              {botMessages.map((m, idx) => (
                <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] break-words rounded-xl border px-3 py-2 text-sm ${m.role === "user" ? "bg-card" : "bg-muted"}`}>
                    <div className="whitespace-pre-wrap break-words">{m.text}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2">
              <Label htmlFor="ai-chat-message">Chat message</Label>
              <Textarea
                id="ai-chat-message"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Yaha normal chat message likho..."
                disabled={chatPending || analyzing || submitting}
              />
              <Button onClick={sendChat} disabled={!chatDraft.trim() || chatPending || analyzing || submitting}>
                {chatPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                Send
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Photo</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <input ref={fileInputRef} id="ai-photo" aria-label="Pickup photo" type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhotoSelected} />
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 truncate text-sm text-foreground">{imageFile ? imageFile.name : "No photo added"}</div>
              <Button variant="outline" onClick={pickPhoto} disabled={analyzing || chatPending || submitting}>
                <ImagePlus className="h-4 w-4 mr-2" /> Add Photo
              </Button>
            </div>
            <Button className="w-full" onClick={analyzeToForm} disabled={!imageFile || analyzing || submitting || chatPending}>
              {analyzing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}Done
            </Button>
          </CardContent>
        </Card>

        {formDraft ? (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Generated Form (Editable)</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="ai-entry-type">Entry Type</Label>
                <Input id="ai-entry-type" value={formDraft.entryType} onChange={(e) => setFormDraft((p) => ({ ...p, entryType: e.target.value }))} />
              </div>
              <div className="space-y-3">
                {formDraft.fields.map((f, idx) => (
                  <div key={`${f.key}-${idx}`} className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input aria-label={`Field ${idx + 1} label`} value={f.label} onChange={(e) => updateField(idx, { label: e.target.value })} />
                    <Input aria-label={`${f.label || `Field ${idx + 1}`} value`} value={f.value} onChange={(e) => updateField(idx, { value: e.target.value })} placeholder="Value" />
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <Label htmlFor="ai-entry-notes">Notes</Label>
                <Textarea id="ai-entry-notes" value={formDraft.notes} onChange={(e) => setFormDraft((p) => ({ ...p, notes: e.target.value }))} placeholder="Optional" />
              </div>
              <Button className="w-full" onClick={submitEntry} disabled={submitting || analyzing || chatPending}>
                {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}Done
              </Button>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </RoleLayout>
  );
}
