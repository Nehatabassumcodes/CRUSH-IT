import { CrushItAPI } from './api.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const HISTORY_KEY = 'crushit_ai_history';

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]').slice(-30);
  } catch {
    return [];
  }
}

function saveHistory(items) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(-30)));
  } catch {}
}

export class AiSection {
  constructor() {
    this.root = document.getElementById('ai-overlay');
    this.toastEl = document.getElementById('toast-pill');
    this.state = {
      mode: 'chat',
      history: loadHistory(),
      busy: false,
    };
    this.bindEvents();
    this.renderMessages();
  }

  showToast(message, isError = false) {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle('error', isError);
    this.toastEl.classList.add('visible');
    window.clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('visible');
    }, 3200);
  }

  setVisible(visible) {
    if (!this.root) return;
    this.root.classList.toggle('active', visible);
    if (visible) this.renderMessages();
  }

  bindEvents() {
    if (!this.root) return;
    this.root.querySelectorAll('[data-ai-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.mode = btn.dataset.aiMode;
        this.root.querySelectorAll('[data-ai-mode]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        const inp = document.getElementById('ai-prompt-input');
        if (inp) {
          inp.placeholder =
            this.state.mode === 'ask_notes'
              ? 'Ask a question about your saved notes…'
              : `Type your prompt for ${btn.textContent.trim()}…`;
          inp.focus();
        }
      });
    });

    const form = document.getElementById('ai-chat-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSubmit();
      });
    }

    const clearBtn = document.getElementById('ai-clear-history');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this.state.history = [];
        saveHistory([]);
        this.renderMessages();
        this.showToast('Conversation history cleared');
      });
    }
  }

  async handleSubmit() {
    if (this.state.busy) return;
    const input = document.getElementById('ai-prompt-input');
    const raw = input ? input.value.trim() : '';
    if (!raw && this.state.mode !== 'organize') return;
    const text = raw || 'Analyze and organize all my saved notes.';

    this.state.busy = true;
    input.value = '';
    this.state.history.push({ role: 'user', mode: this.state.mode, text, at: new Date().toISOString() });
    saveHistory(this.state.history);
    this.renderMessages();

    try {
      let res;
      if (this.state.mode === 'ask_notes') {
        res = await CrushItAPI.askNotes(text);
      } else {
        res = await CrushItAPI.aiAssist({ action: this.state.mode, prompt: text });
      }
      const reply = res?.data?.reply || 'No response received.';
      const sources = res?.data?.sources || [];
      this.state.history.push({ role: 'assistant', mode: this.state.mode, text: reply, sources, at: new Date().toISOString() });
      saveHistory(this.state.history);
      this.renderMessages();
    } catch (err) {
      this.state.history.push({
        role: 'assistant',
        mode: 'error',
        text: `Error: ${err.message}`,
        at: new Date().toISOString(),
      });
      saveHistory(this.state.history);
      this.renderMessages();
      this.showToast(err.message, true);
    } finally {
      this.state.busy = false;
      this.renderMessages();
    }
  }

  renderMessages() {
    const feed = document.getElementById('ai-chat-messages');
    if (!feed) return;

    if (this.state.history.length === 0) {
      feed.innerHTML = `<div class="notes-empty"><h4>Hey! I'm Crush. What can we create today?</h4><p>Pick an action above to generate notes, summarize, rewrite, check grammar, create study plans, or ask questions about your saved notes.</p></div>`;
      return;
    }

    feed.innerHTML = this.state.history
      .map((msg, idx) => {
        const isUser = msg.role === 'user';
        const sourcesHtml =
          msg.sources && msg.sources.length
            ? `<div class="ai-sources">Sources: ${msg.sources.map((s) => `<span class="fav-badge">${escapeHtml(s.title)}</span>`).join(' ')}</div>`
            : '';
        const saveBtn =
          !isUser && msg.mode !== 'error'
            ? `<button type="button" class="mini-btn ghost" data-save-ai-note="${idx}">Save as Note</button>`
            : '';
        return `
        <div class="ai-msg ${isUser ? 'user' : 'assistant'} ${msg.mode === 'error' ? 'is-error' : ''}">
          <div class="ai-msg-body">${escapeHtml(msg.text)}</div>
          ${sourcesHtml}
          ${saveBtn ? `<div class="ai-msg-actions">${saveBtn}</div>` : ''}
        </div>`;
      })
      .join('') + (this.state.busy ? `<div class="ai-msg assistant"><div class="ai-msg-body">Crush is thinking…</div></div>` : '');

    feed.scrollTop = feed.scrollHeight;

    feed.querySelectorAll('[data-save-ai-note]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const msg = this.state.history[Number(btn.dataset.saveAiNote)];
        if (!msg) return;
        try {
          await CrushItAPI.createNote({
            title: `AI Note — ${new Date().toLocaleDateString()}`,
            content: msg.text,
            noteType: msg.mode === 'checklist' ? 'Checklist' : 'AI',
          });
          this.showToast('Saved as AI Note in MongoDB');
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });
  }
}
