const Note = require('../models/Note');
const Category = require('../models/Category');
const { isValidObjectId } = require('../utils/validators');
const { logActivity } = require('./activityController');

const GEMINI_API_KEY = () => (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = () => (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();

/**
 * Calls the Google Gemini REST API strictly from the Node.js backend.
 * Throws HTTP 503 if GEMINI_API_KEY is not configured — never returns fake/canned text.
 */
async function callGemini({ prompt, systemInstruction, temperature = 0.5, maxOutputTokens = 1600 }) {
  const key = GEMINI_API_KEY();
  if (!key) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the backend server. Add GEMINI_API_KEY=<your-key> to backend/.env and restart the server.'
    );
    err.statusCode = 503;
    throw err;
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL())}:generateContent?key=${encodeURIComponent(key)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature, maxOutputTokens },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = data?.error?.message || `AI provider returned HTTP ${response.status}`;
    const err = new Error(msg);
    err.statusCode = 502;
    throw err;
  }

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim();

  if (!text) {
    const err = new Error('AI provider returned an empty response. Please try again with a clearer prompt.');
    err.statusCode = 502;
    throw err;
  }

  return text;
}

const MODE_CONFIG = {
  chat: {
    temperature: 0.7,
    system: 'You are Crush, a sharp, warm, conversational AI assistant inside the CRUSH IT productivity app. Answer directly and naturally without repeating the user prompt verbatim.',
    buildPrompt: (input) => input,
  },
  generate_note: {
    temperature: 0.65,
    system: 'You are an expert note-taker. Create a detailed, well-structured note with clear headings, explanations, and practical examples based on the user request. Do not echo the prompt back as the note.',
    buildPrompt: (input) => `Create a comprehensive, ready-to-save note about:

${input}`,
  },
  summarize: {
    temperature: 0.3,
    system: 'You are a precise summarization assistant. Produce an accurate, concise summary that captures the core meaning in fewer words than the original. Do not copy the input verbatim.',
    buildPrompt: (input) => `Summarize the following text clearly:

${input}`,
  },
  explain: {
    temperature: 0.5,
    system: 'You are a clear tutor. Explain concepts in plain, approachable language with concrete examples.',
    buildPrompt: (input) => `Explain the following clearly:

${input}`,
  },
  rewrite: {
    temperature: 0.6,
    system: 'You are a skilled editor. Actually rewrite the provided text to improve clarity, flow, and phrasing while preserving the original meaning. Do not return the unchanged input.',
    buildPrompt: (input) => `Rewrite the following text so it reads clearly and naturally:

${input}`,
  },
  grammar: {
    temperature: 0.15,
    system: 'You are a strict copyeditor. Fix all spelling, grammar, punctuation, and sentence-structure errors. First output "Corrected Text:" followed by the fixed version, then output "Key Fixes:" with concise bullets explaining what was corrected.',
    buildPrompt: (input) => `Proofread and correct the spelling and grammar in the following text:

${input}`,
  },
  key_points: {
    temperature: 0.25,
    system: 'You extract essential facts and insights. Return only the most important key points as clear, concise bullet points.',
    buildPrompt: (input) => `Extract the actual key points from the following text:

${input}`,
  },
  checklist: {
    temperature: 0.4,
    system: 'You turn goals and notes into actionable checklists. Return meaningful, specific individual tasks — one task per line starting with "- [ ] ". Do not output generic placeholders.',
    buildPrompt: (input) => `Create an actionable checklist of concrete individual tasks for:

${input}`,
  },
  study_plan: {
    temperature: 0.45,
    system: 'You are an expert academic planner. Follow the exact duration requested by the user (for example, if they ask for 3 days, 5 days, 2 weeks, or 4 hours, structure the schedule to match that exact timeframe unit-by-unit). Include concrete topics, practice, and review blocks.',
    buildPrompt: (input) => `Build a realistic study plan that follows the exact duration requested below:

${input}`,
  },
  translate: {
    temperature: 0.2,
    system: 'You are an accurate translator. Preserve tone and meaning.',
    buildPrompt: (input, language = 'Spanish') => `Translate the following text into ${language}:

${input}`,
  },
  organize: {
    temperature: 0.35,
    system: 'You are a knowledge-management specialist. Analyze the actual saved notes provided, group related notes into suggested categories, flag duplicates or outdated notes, highlight missing connections, and recommend concrete next actions.',
    buildPrompt: (input) => input,
  },
};

// POST /api/ai/assist
const assist = async (req, res, next) => {
  try {
    const {
      action = 'chat',
      prompt = '',
      language = 'Spanish',
      noteId = null,
      saveAsNote = false,
      noteTitle = '',
    } = req.body || {};

    const config = MODE_CONFIG[action] || MODE_CONFIG.chat;
    let sourceText = String(prompt || '').trim();
    let sources = [];

    // For organize mode, always inspect actual saved notes from MongoDB
    if (action === 'organize') {
      const [notes, categories] = await Promise.all([
        Note.find({ deletedAt: null })
          .populate('category', 'name')
          .sort({ updatedAt: -1 })
          .limit(50)
          .lean(),
        Category.find().lean(),
      ]);

      if (notes.length === 0) {
        return res.status(200).json({
          success: true,
          data: {
            action,
            reply: 'You have no saved notes in MongoDB yet. Create a few notes first, then run Organize Notes so I can analyze and group them.',
            sources: [],
            savedNote: null,
            provider: 'gemini',
          },
        });
      }

      const catList = categories.map((c) => c.name).join(', ') || 'None yet';
      const notesBlock = notes
        .map(
          (n, i) =>
            `[${i + 1}] Title: ${n.title} | Type: ${n.noteType} | Category: ${n.category?.name || 'Uncategorized'} | Favourite: ${n.isFavourite}
Snippet: ${(n.content || '(empty)').slice(0, 350)}`
        )
        .join('\n\n');

      sourceText = `Existing categories: ${catList}

Saved Notes (${notes.length}):
${notesBlock}${
        sourceText
          ? `

Extra user request: ${sourceText}`
          : `

Please analyze these saved notes, group them into clear categories, flag any duplicates or messy notes, and suggest a clean organization plan.`
      }`;
      sources = notes.slice(0, 12).map((n) => ({ _id: n._id, title: n.title, noteType: n.noteType }));
    } else if (noteId) {
      if (!isValidObjectId(noteId)) {
        return res.status(400).json({ success: false, message: 'Invalid noteId' });
      }
      const note = await Note.findOne({ _id: noteId, deletedAt: null }).lean();
      if (!note) {
        return res.status(404).json({ success: false, message: 'Note not found' });
      }
      sourceText = sourceText
        ? `${sourceText}

Note Title: ${note.title}
Note Content:
${note.content}`
        : `Note Title: ${note.title}
Note Content:
${note.content}`;
      sources = [{ _id: note._id, title: note.title, noteType: note.noteType }];
    }

    if (!sourceText) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a prompt or select a saved note.',
      });
    }

    const fullPrompt =
      action === 'translate'
        ? config.buildPrompt(sourceText, language)
        : config.buildPrompt(sourceText);

    const reply = await callGemini({
      prompt: fullPrompt,
      systemInstruction: config.system,
      temperature: config.temperature,
    });

    let savedNote = null;
    if (saveAsNote) {
      const title = String(noteTitle || `AI Note — ${action.replace(/_/g, ' ')}`)
        .trim()
        .slice(0, 160);
      savedNote = await Note.create({
        title,
        content: reply,
        noteType: action === 'checklist' ? 'Checklist' : 'AI',
        deletedAt: null,
      });
      await logActivity({
        activityType: 'CREATE',
        description: `Generated AI note "${savedNote.title}"`,
        itemType: 'Note',
        itemId: savedNote._id,
        title: savedNote.title,
      });
    }

    res.status(200).json({
      success: true,
      data: {
        action,
        reply,
        sources,
        savedNote,
        provider: 'gemini',
      },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/ai/ask-notes ("Talk to Your Notes")
const askNotes = async (req, res, next) => {
  try {
    const question = String(req.body?.question || '').trim();
    if (!question) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a question about your saved notes.',
      });
    }

    const terms = question
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2);

    const allNotes = await Note.find({ deletedAt: null })
      .populate('category', 'name')
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    if (allNotes.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          reply: "I couldn't find any saved notes in MongoDB yet. Create a few notes first, then ask me anything about them!",
          sources: [],
        },
      });
    }

    const scored = allNotes
      .map((n) => {
        const hay = `${n.title || ''} ${n.content || ''} ${n.category?.name || ''} ${n.noteType || ''}`.toLowerCase();
        const score = terms.reduce((acc, term) => acc + (hay.includes(term) ? 1 : 0), 0);
        return { note: n, score };
      })
      .sort((a, b) => b.score - a.score);

    const positiveMatches = scored.filter((s) => s.score > 0);
    const relevant = (positiveMatches.length > 0 ? positiveMatches : scored)
      .slice(0, 8)
      .map((s) => s.note);

    const contextBlock = relevant
      .map(
        (n, i) =>
          `[Note ${i + 1}] Title: ${n.title} | Type: ${n.noteType} | Category: ${n.category?.name || 'General'}
${n.content || '(empty)'}`
      )
      .join('\n\n---\n\n');

    const reply = await callGemini({
      systemInstruction:
        'You answer questions using ONLY the saved notes provided by the user. Cite note titles when referencing facts. If the saved notes do not contain the answer, state that clearly.',
      prompt: `Saved Notes:
${contextBlock}

User Question: ${question}`,
      temperature: 0.25,
    });

    res.status(200).json({
      success: true,
      data: {
        reply,
        sources: relevant.map((n) => ({ _id: n._id, title: n.title, noteType: n.noteType })),
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { assist, askNotes };
