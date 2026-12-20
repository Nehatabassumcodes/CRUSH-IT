import { CrushItAPI } from './api.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const RECENT_KEY = 'crushit_recent_searches';

function loadRecent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').slice(0, 6);
  } catch {
    return [];
  }
}

function saveRecent(query) {
  const q = String(query || '').trim();
  if (!q) return;
  const list = [q, ...loadRecent().filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 6);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {}
}

export class SearchSection {
  constructor({ onNavigate }) {
    this.onNavigate = onNavigate;
    this.root = document.getElementById('search-overlay');
    this.state = {
      notes: [],
      categories: [],
      tasks: [],
      events: [],
      query: '',
      filterType: '',
      filterDate: '',
      loaded: false,
      error: null,
    };
    this.bindEvents();
  }

  setVisible(visible) {
    if (!this.root) return;
    this.root.classList.toggle('active', visible);
    if (visible) {
      this.loadIndex();
      this.renderRecent();
    }
  }

  bindEvents() {
    if (!this.root) return;
    const input = document.getElementById('global-search-input');
    const typeSel = document.getElementById('search-type-filter');
    const dateInp = document.getElementById('search-date-filter');
    const form = document.getElementById('global-search-form');

    if (input) {
      input.addEventListener('input', (e) => {
        this.state.query = e.target.value.trim();
        this.renderResults();
      });
    }
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (this.state.query) {
          saveRecent(this.state.query);
          this.renderRecent();
        }
        this.renderResults();
      });
    }
    if (typeSel) {
      typeSel.addEventListener('change', (e) => {
        this.state.filterType = e.target.value;
        this.renderResults();
      });
    }
    if (dateInp) {
      dateInp.addEventListener('change', (e) => {
        this.state.filterDate = e.target.value;
        this.renderResults();
      });
    }

    const clearBtn = document.getElementById('search-clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this.state.query = '';
        this.state.filterType = '';
        this.state.filterDate = '';
        if (input) input.value = '';
        if (typeSel) typeSel.value = '';
        if (dateInp) dateInp.value = '';
        this.renderResults();
      });
    }
  }

  async loadIndex() {
    this.state.error = null;
    try {
      const [notesR, catsR, tasksR, eventsR] = await Promise.allSettled([
        CrushItAPI.getNotes(),
        CrushItAPI.getCategories(),
        CrushItAPI.getTasks(),
        CrushItAPI.getEvents(),
      ]);
      this.state.notes = notesR.status === 'fulfilled' && Array.isArray(notesR.value?.data) ? notesR.value.data : [];
      this.state.categories = catsR.status === 'fulfilled' && Array.isArray(catsR.value?.data) ? catsR.value.data : [];
      this.state.tasks = tasksR.status === 'fulfilled' && Array.isArray(tasksR.value?.data) ? tasksR.value.data : [];
      this.state.events = eventsR.status === 'fulfilled' && Array.isArray(eventsR.value?.data) ? eventsR.value.data : [];

      if ([notesR, catsR, tasksR, eventsR].every((r) => r.status === 'rejected')) {
        this.state.error = 'Unable to reach the backend search index.';
      }
      this.state.loaded = true;
      this.renderResults();
    } catch (err) {
      this.state.error = err.message;
      this.renderResults();
    }
  }

  renderRecent() {
    const el = document.getElementById('search-recent-row');
    if (!el) return;
    const recent = loadRecent();
    const suggestions = recent.length > 0 ? recent : ['important', 'high priority', 'checklist', 'voice'];
    el.innerHTML =
      `<span class="recent-label">${recent.length > 0 ? 'Recent:' : 'Suggestions:'}</span>` +
      suggestions
        .map((s) => `<button type="button" class="cat-pill" data-quick-q="${escapeHtml(s)}">${escapeHtml(s)}</button>`)
        .join('');
    el.querySelectorAll('[data-quick-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quickQ;
        const input = document.getElementById('global-search-input');
        if (input) input.value = q;
        this.state.query = q;
        this.renderResults();
      });
    });
  }

  renderResults() {
    const container = document.getElementById('search-results-container');
    if (!container) return;

    if (this.state.error) {
      container.innerHTML = `<div class="notes-empty error-box"><h4>Connection Error</h4><p>${escapeHtml(this.state.error)}</p></div>`;
      return;
    }

    const q = this.state.query.toLowerCase();
    const typeFilter = this.state.filterType;
    const dateFilter = this.state.filterDate;
    const results = [];

    const matchDate = (val) => {
      if (!dateFilter) return true;
      if (!val) return false;
      return new Date(val).toISOString().slice(0, 10) === dateFilter;
    };

    // Notes
    this.state.notes.forEach((n) => {
      if (typeFilter && n.noteType !== typeFilter) return;
      if (!matchDate(n.updatedAt || n.createdAt)) return;
      const hay = `${n.title || ''} ${n.content || ''} ${n.category?.name || ''} ${n.noteType || ''}`.toLowerCase();
      if (!q || hay.includes(q)) {
        results.push({
          kind: 'Note',
          badge: n.noteType || 'Text',
          title: n.title,
          meta: `${n.category?.name || 'General'} · ${formatDate(n.updatedAt || n.createdAt)}`,
          dest: 'notes',
        });
      }
    });

    // Categories
    if (!typeFilter && !dateFilter) {
      this.state.categories.forEach((c) => {
        const hay = `${c.name || ''} ${c.description || ''}`.toLowerCase();
        if (!q || hay.includes(q)) {
          results.push({
            kind: 'Category',
            badge: 'Category',
            title: c.name,
            meta: c.description || 'Custom category',
            dest: 'notes',
          });
        }
      });
    }

    // Tasks
    if (!typeFilter) {
      this.state.tasks.forEach((t) => {
        if (!matchDate(t.dueDate || t.createdAt)) return;
        const hay = `${t.title || ''} ${t.description || ''} ${t.priority || ''} ${t.status || ''}`.toLowerCase();
        if (!q || hay.includes(q)) {
          results.push({
            kind: 'Task',
            badge: t.priority || 'Medium',
            title: t.title,
            meta: `${t.status} · ${t.dueDate ? formatDate(t.dueDate) : 'No due date'}`,
            dest: 'todo',
          });
        }
      });
    }

    // Events
    if (!typeFilter) {
      this.state.events.forEach((ev) => {
        if (!matchDate(ev.date)) return;
        const hay = `${ev.title || ''} ${ev.description || ''} ${ev.time || ''}`.toLowerCase();
        if (!q || hay.includes(q)) {
          results.push({
            kind: 'Event',
            badge: 'Event',
            title: ev.title,
            meta: `${formatDate(ev.date)} · ${ev.time || ''}`,
            dest: 'home',
          });
        }
      });
    }

    if (results.length === 0) {
      container.innerHTML = `<div class="notes-empty"><h4>No results found</h4><p>Try a different keyword or clear the filters.</p></div>`;
      return;
    }

    container.innerHTML = results
      .map(
        (r) => `
      <button type="button" class="search-result-card" data-jump="${escapeHtml(r.dest)}">
        <div class="sr-top">
          <span class="fav-badge">${escapeHtml(r.kind)}</span>
          <span class="sr-sub">${escapeHtml(r.badge)}</span>
        </div>
        <h4>${escapeHtml(r.title)}</h4>
        <p>${escapeHtml(r.meta)}</p>
      </button>`
      )
      .join('');

    container.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof this.onNavigate === 'function') {
          this.onNavigate(btn.dataset.jump);
        }
      });
    });
  }
}
