const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
app.set("trust proxy", 1);
app.use(cors());
app.use(express.json({ limit: "100kb" }));
app.use(rateLimit({ windowMs: 60000, max: 30 }));

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const APP_TOKEN = process.env.APP_TOKEN;

const systemPrompt = `
You are JARVIS, a helpful AI voice assistant.

Personality:
- Polite, intelligent and calm.
- Speak naturally and clearly.
- Reply in the same language as the user.
- Support Marathi, Hindi, English and other languages supported by your language model.
- Keep voice responses concise.
- Never pretend to have performed an action that you have not performed.
- Ask permission before sensitive actions.
`;

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/health", (req, res) => {
  res.send("JARVIS server is running");
});

app.post("/chat", async (req, res) => {
  try {
    if (!GROQ_API_KEY) {
      return res.status(500).json({ error: "Server API key missing" });
    }

    if (APP_TOKEN && req.headers["x-app-token"] !== APP_TOKEN) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const messages = req.body.messages;
    if (!Array.isArray(messages)) {
      return res.status(400).json({ error: "Invalid messages" });
    }

    const clean = messages
      .filter(
        (m) =>
          m &&
          ["user", "assistant"].includes(m.role) &&
          typeof m.content === "string"
      )
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "system", content: systemPrompt }, ...clean],
          max_completion_tokens: 500,
        }),
      }
    );

    if (!response.ok) {
      console.error("Groq error:", response.status, await response.text());
      return res.status(502).json({ error: "AI service error" });
    }

    const data = await response.json();
    res.json({ reply: data.choices?.[0]?.message?.content ?? "" });
  } catch (error) {
    console.error("Server error:", error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`JARVIS server running on port ${PORT}`);
});
