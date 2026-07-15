/* ============================================================
   AI CHATBOT — Express Server
   Serves static files and proxies Groq Chat Completions API
   ============================================================ */

const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Read API Key from Environment ───────────────────────────
const GROQ_API_KEY = process.env.GROQ_API_KEY;

if (!GROQ_API_KEY) {
  console.error('\n❌  GROQ_API_KEY environment variable is not set.');
  console.error('   Set it before starting the server:\n');
  console.error('   PowerShell:   $env:GROQ_API_KEY = "gsk_..."');
  console.error('   CMD:          set GROQ_API_KEY=gsk_...');
  console.error('   Linux/Mac:    export GROQ_API_KEY=gsk_...\n');
  console.error('   The web UI will still run; /api/chat will return 503 until the key is set.\n');
}

// ── Middleware ───────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ── Groq Chat Completions Proxy ─────────────────────────────
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'llama-3.3-70b-versatile';

function createOfflineReply(messages) {
  const lastUserMessage = [...messages].reverse().find((message) => message.role === 'user');
  const prompt = lastUserMessage?.content?.trim() || 'your message';

  return [
    `I can help with "${prompt}".`,
    '',
    'Groq is not connected yet, so I am running in local fallback mode. The app is working, and once you set `GROQ_API_KEY` and restart the server, this same chat box will use the live AI model.',
    '',
    'For now, tell me what you want to build, debug, write, or improve, and I will keep the conversation moving with a local response.',
  ].join('\n');
}

app.post('/api/chat', async (req, res) => {
  try {
    const { messages } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages array is required' });
    }

    if (!GROQ_API_KEY) {
      return res.json({ reply: createOfflineReply(messages), mode: 'offline' });
    }

    // Build the payload for Groq
    const payload = {
      model: MODEL,
      messages: [
        {
          role: 'system',
          content:
            'You are Nexus AI, a helpful, friendly, and knowledgeable AI assistant. ' +
            'Provide clear, concise, and accurate answers. ' +
            'Use markdown formatting when it improves readability.',
        },
        ...messages,
      ],
      temperature: 0.7,
      max_tokens: 2048,
    };

    // Call Groq API using native fetch (Node 18+)
    const groqRes = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    if (!groqRes.ok) {
      const errBody = await groqRes.text();
      console.error(`Groq API error ${groqRes.status}:`, errBody);
      return res.status(groqRes.status).json({
        error: `Groq API returned ${groqRes.status}`,
        details: errBody,
      });
    }

    const data = await groqRes.json();
    const reply = data.choices?.[0]?.message?.content ?? 'No response received.';

    res.json({ reply });
  } catch (err) {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Start Server ────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀  Nexus AI server running at  http://localhost:${PORT}\n`);
});
