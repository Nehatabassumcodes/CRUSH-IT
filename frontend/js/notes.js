import { CrushItAPI } from './api.js';

const NOTE_TYPES = ['Text', 'Voice', 'Audio', 'Image', 'Video', 'AI', 'Checklist', 'Link'];
const DEFAULT_CATEGORIES = [
  { name: 'Personal', colour: '#f7b2d5', description: 'Personal thoughts & journaling' },
  { name: 'College', colour: '#b8a3f8', description: 'Lectures, assignments & exams' },
  { name: 'Work', colour: '#9fd0ff', description: 'Meetings, tasks & work notes' },
  { name: 'Ideas', colour: '#ffd97d', description: 'Brainstorms & creative sparks' },
  { name: 'Projects', colour: '#9be7cc', description: 'Project plans & milestones' },
  { name: 'Important', colour: '#ff9ec8', description: 'High-priority pinned notes' },
];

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

function safeParseChecklist(content) {
  try {
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  return String(content || '')
    .split('\n')
    .filter(Boolean)
    .map((line) => ({ text: line.replace(/^\[[ xX]\]\s*/, ''), done: /^\[[xX]\]/.test(line) }));
}

function safeParseLink(content) {
  try {
    const parsed = JSON.parse(content);
    if (parsed && typeof parsed === 'object' && parsed.url) return parsed;
  } catch {}
  return { url: String(content || '').trim(), description: '' };
}

export class NotesSection {
  constructor() {
    this.root = document.getElementById('notes-overlay');
    this.toastEl = document.getElementById('toast-pill');

    this.state = {
      notes: [],
      trashedNotes: [],
      categories: [],
      tab: 'active', // 'active' | 'archived' | 'trash'
      viewMode: 'grid', // 'grid' | 'list'
      searchQuery: '',
      filterCategory: '',
      filterType: '',
      sortBy: 'updatedAt', // 'updatedAt' | 'createdAt' | 'title'
      editingNoteId: null,
      checklistItems: [],
      mediaRecorder: null,
      audioChunks: [],
      recordedBlob: null,
      recordedUrl: null,
      recognition: null,
      seededDefaults: false,
    };

    this.bindEvents();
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
    if (visible) {
      this.loadAll();
    } else {
      this.stopRecordingIfActive();
    }
  }

  bindEvents() {
    if (!this.root) return;

    // Tabs: Active / Archived / Trash
    this.root.querySelectorAll('[data-notes-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.tab = btn.dataset.notesTab;
        this.root.querySelectorAll('[data-notes-tab]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        this.renderNotes();
      });
    });

    // View mode: Grid / List
    this.root.querySelectorAll('[data-notes-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.viewMode = btn.dataset.notesView;
        this.root.querySelectorAll('[data-notes-view]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        this.renderNotes();
      });
    });

    // Search
    const searchInput = document.getElementById('notes-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.state.searchQuery = e.target.value.trim().toLowerCase();
        this.renderNotes();
      });
    }

    // Filters & Sort
    const typeFilter = document.getElementById('notes-type-filter');
    if (typeFilter) {
      typeFilter.addEventListener('change', (e) => {
        this.state.filterType = e.target.value;
        this.renderNotes();
      });
    }

    const catFilter = document.getElementById('notes-category-filter');
    if (catFilter) {
      catFilter.addEventListener('change', (e) => {
        this.state.filterCategory = e.target.value;
        this.renderNotes();
      });
    }

    const sortSelect = document.getElementById('notes-sort-select');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        this.state.sortBy = e.target.value;
        this.renderNotes();
      });
    }

    // New Note & Manage Categories buttons
    const newNoteBtn = document.getElementById('notes-new-btn');
    if (newNoteBtn) {
      newNoteBtn.addEventListener('click', () => this.openEditorModal(null));
    }

    const manageCatsBtn = document.getElementById('notes-cats-btn');
    if (manageCatsBtn) {
      manageCatsBtn.addEventListener('click', () => this.openCategoriesModal());
    }
  }

  async loadAll() {
    this.root.classList.add('is-loading');
    this.state.loadError = null;
    try {
      const [notesR, trashR, catsR] = await Promise.allSettled([
        CrushItAPI.getNotes(),
        CrushItAPI.getTrashedNotes(),
        CrushItAPI.getCategories(),
      ]);

      if (catsR.status === 'fulfilled' && Array.isArray(catsR.value?.data)) {
        this.state.categories = catsR.value.data;
        if (!this.state.seededDefaults && this.state.categories.length === 0) {
          this.state.seededDefaults = true;
          await this.ensureDefaultCategories();
          const freshCats = await CrushItAPI.getCategories().catch(() => null);
          if (freshCats && Array.isArray(freshCats.data)) {
            this.state.categories = freshCats.data;
          }
        }
      } else if (catsR.status === 'rejected') {
        this.state.loadError = catsR.reason?.message || 'Unable to load categories';
      }

      if (notesR.status === 'fulfilled' && Array.isArray(notesR.value?.data)) {
        this.state.notes = notesR.value.data;
      } else if (notesR.status === 'rejected') {
        this.state.loadError = notesR.reason?.message || 'Unable to connect to the Notes API';
      }

      if (trashR.status === 'fulfilled' && Array.isArray(trashR.value?.data)) {
        this.state.trashedNotes = trashR.value.data;
      } else if (trashR.status === 'rejected' && !this.state.loadError) {
        this.state.loadError = trashR.reason?.message || 'Unable to load trash';
      }

      if (this.state.loadError) {
        this.showToast(`Connection error: ${this.state.loadError}`, true);
      }

      this.renderCategoryControls();
      this.renderNotes();
      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      this.state.loadError = err.message;
      this.showToast(`Failed to load notes: ${err.message}`, true);
      this.renderNotes();
    } finally {
      this.root.classList.remove('is-loading');
    }
  }

  async ensureDefaultCategories() {
    for (const cat of DEFAULT_CATEGORIES) {
      try {
        await CrushItAPI.createCategory(cat);
      } catch {
        // Ignore 409 conflicts if already created
      }
    }
  }

  renderCategoryControls() {
    const select = document.getElementById('notes-category-filter');
    if (select) {
      const prev = this.state.filterCategory;
      select.innerHTML =
        `<option value="">All Categories</option>` +
        this.state.categories
          .map((c) => `<option value="${escapeHtml(c._id)}">${escapeHtml(c.name)}</option>`)
          .join('');
      select.value = prev;
    }

    const pills = document.getElementById('notes-category-pills');
    if (pills) {
      pills.innerHTML =
        `<button type="button" class="cat-pill ${this.state.filterCategory === '' ? 'active' : ''}" data-cat-pill="">All</button>` +
        this.state.categories
          .map(
            (c) =>
              `<button type="button" class="cat-pill ${this.state.filterCategory === c._id ? 'active' : ''}" data-cat-pill="${escapeHtml(c._id)}" style="--pill-col:${escapeHtml(c.colour || '#b8a3f8')}">
                <span class="cat-dot"></span>${escapeHtml(c.name)}
              </button>`
          )
          .join('');

      pills.querySelectorAll('[data-cat-pill]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.state.filterCategory = btn.dataset.catPill;
          if (select) select.value = this.state.filterCategory;
          this.renderCategoryControls();
          this.renderNotes();
        });
      });
    }
  }

  getFilteredNotes() {
    let source = [];
    if (this.state.tab === 'trash') {
      source = this.state.trashedNotes;
    } else if (this.state.tab === 'archived') {
      source = this.state.notes.filter((n) => n.isArchived);
    } else {
      source = this.state.notes.filter((n) => !n.isArchived);
    }

    const q = this.state.searchQuery;
    const filtered = source.filter((n) => {
      if (this.state.filterType && n.noteType !== this.state.filterType) return false;
      if (this.state.filterCategory && (n.category?._id || n.category) !== this.state.filterCategory) {
        return false;
      }
      if (q) {
        const hay = `${n.title || ''} ${n.content || ''} ${n.noteType || ''} ${n.category?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (this.state.sortBy === 'title') {
        return (a.title || '').localeCompare(b.title || '');
      }
      if (this.state.sortBy === 'createdAt') {
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      }
      return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
    });

    return filtered;
  }

  renderNoteBodyPreview(note) {
    const type = note.noteType || 'Text';
    if (type === 'Image' && note.fileUrl) {
      return `<div class="note-media-wrap"><img src="${escapeHtml(note.fileUrl)}" alt="${escapeHtml(note.title)}" loading="lazy" /></div>
              ${note.content ? `<p class="note-snippet">${escapeHtml(note.content)}</p>` : ''}`;
    }
    if (type === 'Video' && note.fileUrl) {
      return `<div class="note-media-wrap"><video src="${escapeHtml(note.fileUrl)}" controls preload="metadata"></video></div>
              ${note.content ? `<p class="note-snippet">${escapeHtml(note.content)}</p>` : ''}`;
    }
    if ((type === 'Voice' || type === 'Audio') && note.fileUrl) {
      return `<div class="note-audio-wrap"><audio src="${escapeHtml(note.fileUrl)}" controls preload="metadata"></audio></div>
              ${note.content ? `<p class="note-snippet">${escapeHtml(note.content)}</p>` : ''}`;
    }
    if (type === 'Checklist') {
      const items = safeParseChecklist(note.content);
      if (items.length === 0) return `<p class="note-snippet">Empty checklist</p>`;
      return `<ul class="note-checklist-preview">
        ${items
          .slice(0, 4)
          .map(
            (it) => `<li class="${it.done ? 'done' : ''}">
              <span>${it.done ? '☑' : '☐'}</span> ${escapeHtml(it.text)}
            </li>`
          )
          .join('')}
        ${items.length > 4 ? `<li class="more">+${items.length - 4} more</li>` : ''}
      </ul>`;
    }
    if (type === 'Link') {
      const link = safeParseLink(note.content);
      const href = /^https?:\/\//i.test(link.url) ? link.url : `https://${link.url}`;
      return `<a class="note-link-preview" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.url || 'Open link')}</a>
              ${link.description ? `<p class="note-snippet">${escapeHtml(link.description)}</p>` : ''}`;
    }
    return `<p class="note-snippet">${escapeHtml(note.content || 'No content yet.')}</p>`;
  }

  renderNotes() {
    const container = document.getElementById('notes-list-container');
    if (!container) return;

    if (this.state.loadError) {
      container.className = 'notes-container view-grid';
      container.innerHTML = `<div class="notes-empty error-box"><h4>Connection Error</h4><p>${escapeHtml(this.state.loadError)}. Make sure the Express backend is running and MongoDB Atlas is connected.</p></div>`;
      return;
    }

    const list = this.getFilteredNotes();
    container.className = `notes-container view-${this.state.viewMode}`;

    if (list.length === 0) {
      const emptyLabel =
        this.state.tab === 'trash'
          ? 'Your trash is clean and empty.'
          : this.state.tab === 'archived'
          ? 'No archived notes yet.'
          : 'No notes match your current view. Click "+ New Note" to capture a thought!';
      container.innerHTML = `<div class="notes-empty"><h4>Nothing here yet</h4><p>${emptyLabel}</p></div>`;
      return;
    }

    container.innerHTML = list
      .map((note) => {
        const catColor = note.category?.colour || '#b8a3f8';
        const catName = note.category?.name || 'Uncategorized';
        const isTrash = this.state.tab === 'trash';
        return `
        <article class="note-card" data-note-id="${escapeHtml(note._id)}" style="--note-accent:${escapeHtml(catColor)}">
          <div class="note-card-head">
            <span class="fav-badge">${escapeHtml(note.noteType || 'Text')}</span>
            <span class="note-cat-tag"><i style="background:${escapeHtml(catColor)}"></i>${escapeHtml(catName)}</span>
          </div>
          <h4 class="note-card-title">${escapeHtml(note.title)}</h4>
          <div class="note-card-body">${this.renderNoteBodyPreview(note)}</div>
          <div class="note-card-foot">
            <span class="note-date">${escapeHtml(formatDate(note.updatedAt || note.createdAt))}</span>
            <div class="note-card-actions">
              ${
                isTrash
                  ? `<button type="button" class="mini-btn" data-restore="${escapeHtml(note._id)}">Restore</button>
                     <button type="button" class="mini-btn danger" data-perm-delete="${escapeHtml(note._id)}">Delete Forever</button>`
                  : `<button type="button" class="icon-chip ${note.isFavourite ? 'is-fav' : ''}" data-fav="${escapeHtml(note._id)}" title="Favourite">${note.isFavourite ? '★' : '☆'}</button>
                     <button type="button" class="icon-chip" data-edit="${escapeHtml(note._id)}" title="Edit">✎</button>
                     <button type="button" class="icon-chip" data-archive="${escapeHtml(note._id)}" title="${note.isArchived ? 'Unarchive' : 'Archive'}">${note.isArchived ? '↩' : '⤓'}</button>
                     <button type="button" class="icon-chip danger" data-trash="${escapeHtml(note._id)}" title="Move to Trash">🗑</button>`
              }
            </div>
          </div>
        </article>`;
      })
      .join('');

    container.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const note = this.state.notes.find((n) => n._id === btn.dataset.edit);
        if (note) this.openEditorModal(note);
      });
    });

    container.querySelectorAll('[data-fav]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const note = this.state.notes.find((n) => n._id === btn.dataset.fav);
        if (!note) return;
        try {
          await CrushItAPI.updateNote(note._id, { isFavourite: !note.isFavourite });
          this.showToast(note.isFavourite ? 'Removed from favourites' : 'Added to favourites');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });

    container.querySelectorAll('[data-archive]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const note = this.state.notes.find((n) => n._id === btn.dataset.archive);
        if (!note) return;
        try {
          await CrushItAPI.updateNote(note._id, { isArchived: !note.isArchived });
          this.showToast(note.isArchived ? 'Note restored from archive' : 'Note archived');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });

    container.querySelectorAll('[data-trash]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await CrushItAPI.deleteNote(btn.dataset.trash);
          this.showToast('Note moved to trash');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });

    container.querySelectorAll('[data-restore]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await CrushItAPI.restoreNote(btn.dataset.restore);
          this.showToast('Note restored');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });

    container.querySelectorAll('[data-perm-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Permanently delete this note? This cannot be undone.')) return;
        try {
          await CrushItAPI.permanentDeleteNote(btn.dataset.permDelete);
          this.showToast('Note permanently deleted');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });
  }

  stopRecordingIfActive() {
    if (this.state.mediaRecorder && this.state.mediaRecorder.state !== 'inactive') {
      this.state.mediaRecorder.stop();
    }
    if (this.state.recognition) {
      try { this.state.recognition.stop(); } catch {}
    }
  }

  openEditorModal(note = null) {
    const backdrop = document.getElementById('modal-backdrop');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!backdrop || !titleEl || !bodyEl) return;

    this.state.editingNoteId = note ? note._id : null;
    this.state.recordedBlob = null;
    this.state.recordedUrl = null;
    this.state.checklistItems =
      note && note.noteType === 'Checklist' ? safeParseChecklist(note.content) : [];

    const currentType = note?.noteType || 'Text';
    const currentCat = note?.category?._id || note?.category || '';

    titleEl.textContent = note ? 'Edit Note' : 'Create Note';
    bodyEl.innerHTML = `
      <form id="note-editor-form" class="qa-form">
        <label>Title
          <input name="title" required maxlength="160" value="${escapeHtml(note?.title || '')}" placeholder="Give your note a title..." />
        </label>
        <div class="qa-row">
          <label>Note Type
            <select name="noteType" id="ne-type">
              ${NOTE_TYPES.map((t) => `<option value="${t}" ${t === currentType ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </label>
          <label>Category
            <select name="category">
              <option value="">None</option>
              ${this.state.categories
                .map((c) => `<option value="${escapeHtml(c._id)}" ${c._id === currentCat ? 'selected' : ''}>${escapeHtml(c.name)}</option>`)
                .join('')}
            </select>
          </label>
        </div>

        <div id="ne-dynamic-area"></div>

        <label class="inline-check">
          <input type="checkbox" name="isFavourite" ${note?.isFavourite ? 'checked' : ''} />
          Pin to Favourites (shown in Home)
        </label>

        <div class="editor-btn-row">
          <button type="button" class="mini-btn ghost" id="ne-cancel">Cancel</button>
          <button type="submit" class="primary-btn">Save Note</button>
        </div>
      </form>
    `;

    const typeSelect = document.getElementById('ne-type');
    const renderDynamicFields = (type) => {
      const area = document.getElementById('ne-dynamic-area');
      if (!area) return;

      if (type === 'Checklist') {
        area.innerHTML = `
          <div class="checklist-editor">
            <div class="cl-add-row">
              <input type="text" id="cl-new-item" placeholder="Add checklist item..." />
              <button type="button" class="mini-btn" id="cl-add-btn">Add</button>
            </div>
            <ul id="cl-items-list" class="cl-items-list"></ul>
          </div>`;
        this.renderChecklistEditorItems();
        document.getElementById('cl-add-btn').addEventListener('click', () => {
          const inp = document.getElementById('cl-new-item');
          const text = inp.value.trim();
          if (!text) return;
          this.state.checklistItems.push({ text, done: false });
          inp.value = '';
          this.renderChecklistEditorItems();
        });
      } else if (type === 'Link') {
        const link = note && note.noteType === 'Link' ? safeParseLink(note.content) : { url: '', description: '' };
        area.innerHTML = `
          <label>URL <input type="url" name="linkUrl" required value="${escapeHtml(link.url)}" placeholder="https://example.com" /></label>
          <label>Description <textarea name="content" rows="2" placeholder="Why save this link?">${escapeHtml(link.description)}</textarea></label>
        `;
      } else if (type === 'Voice') {
        area.innerHTML = `
          <div class="voice-recorder-box">
            <div class="vr-controls">
              <button type="button" class="mini-btn" id="vr-start">● Record</button>
              <button type="button" class="mini-btn ghost" id="vr-stop" disabled>■ Stop</button>
              <span id="vr-status" class="vr-status">Ready to record</span>
            </div>
            <audio id="vr-preview" controls style="display:none;width:100%;margin-top:8px;"></audio>
          </div>
          <label>Or upload audio file <input type="file" name="file" accept="audio/*" /></label>
          <label>Transcript / Notes <textarea name="content" id="ne-content" rows="3" placeholder="Speech-to-text transcript appears here when supported...">${escapeHtml(note?.content || '')}</textarea></label>
        `;
        this.bindVoiceRecorder();
      } else if (type === 'Audio' || type === 'Image' || type === 'Video') {
        const acceptMap = { Audio: 'audio/*', Image: 'image/*', Video: 'video/*' };
        area.innerHTML = `
          <label>Upload ${type} File <input type="file" name="file" accept="${acceptMap[type]}" /></label>
          ${note?.fileUrl ? `<p class="existing-file-hint">Current attachment: <a href="${escapeHtml(note.fileUrl)}" target="_blank" rel="noopener">View file</a></p>` : ''}
          <label>Description / Notes <textarea name="content" rows="3" placeholder="Add a description...">${escapeHtml(note?.content || '')}</textarea></label>
        `;
      } else {
        area.innerHTML = `
          <label>Content <textarea name="content" rows="5" placeholder="${type === 'AI' ? 'Save an AI-generated thought or summary...' : 'Write your note...'}">${escapeHtml(note?.content || '')}</textarea></label>
          <label>Optional Attachment <input type="file" name="file" /></label>
        `;
      }
    };

    renderDynamicFields(currentType);
    typeSelect.addEventListener('change', (e) => renderDynamicFields(e.target.value));

    document.getElementById('ne-cancel').addEventListener('click', () => {
      this.stopRecordingIfActive();
      backdrop.classList.remove('open');
    });

    const form = document.getElementById('note-editor-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      this.stopRecordingIfActive();
      const fd = new FormData(form);
      const noteType = fd.get('noteType') || 'Text';
      const title = String(fd.get('title') || '').trim();
      const category = fd.get('category') || '';
      const isFavourite = fd.get('isFavourite') === 'on';

      let content = String(fd.get('content') || '');
      if (noteType === 'Checklist') {
        content = JSON.stringify(this.state.checklistItems);
      } else if (noteType === 'Link') {
        content = JSON.stringify({
          url: String(fd.get('linkUrl') || '').trim(),
          description: content.trim(),
        });
      }

      const fileInput = form.querySelector('input[type="file"]');
      const hasFile = fileInput && fileInput.files && fileInput.files.length > 0;
      const useMultipart = hasFile || !!this.state.recordedBlob;

      try {
        let payload;
        if (useMultipart) {
          payload = new FormData();
          payload.append('title', title);
          payload.append('content', content);
          payload.append('noteType', noteType);
          if (category) payload.append('category', category);
          payload.append('isFavourite', String(isFavourite));
          if (hasFile) {
            payload.append('file', fileInput.files[0]);
          } else if (this.state.recordedBlob) {
            const mt = (this.state.recordedBlob.type || '').toLowerCase();
            const ext = mt.includes('mp4') ? 'm4a' : mt.includes('ogg') ? 'ogg' : 'webm';
            payload.append('file', this.state.recordedBlob, `voice-${Date.now()}.${ext}`);
          }
        } else {
          payload = {
            title,
            content,
            noteType,
            category: category || null,
            isFavourite,
          };
        }

        if (this.state.editingNoteId) {
          await CrushItAPI.updateNote(this.state.editingNoteId, payload);
          this.showToast('Note updated');
        } else {
          await CrushItAPI.createNote(payload);
          this.showToast('Note created');
        }
        backdrop.classList.remove('open');
        await this.loadAll();
      } catch (err) {
        this.showToast(err.message, true);
      }
    });

    backdrop.classList.add('open');
  }

  renderChecklistEditorItems() {
    const list = document.getElementById('cl-items-list');
    if (!list) return;
    list.innerHTML = this.state.checklistItems
      .map(
        (item, idx) => `
      <li class="cl-item">
        <label class="inline-check">
          <input type="checkbox" data-cl-toggle="${idx}" ${item.done ? 'checked' : ''} />
          <span class="${item.done ? 'done' : ''}">${escapeHtml(item.text)}</span>
        </label>
        <button type="button" class="icon-chip danger" data-cl-remove="${idx}">×</button>
      </li>`
      )
      .join('');

    list.querySelectorAll('[data-cl-toggle]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const i = Number(cb.dataset.clToggle);
        this.state.checklistItems[i].done = cb.checked;
        this.renderChecklistEditorItems();
      });
    });
    list.querySelectorAll('[data-cl-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.clRemove);
        this.state.checklistItems.splice(i, 1);
        this.renderChecklistEditorItems();
      });
    });
  }

  bindVoiceRecorder() {
    const startBtn = document.getElementById('vr-start');
    const stopBtn = document.getElementById('vr-stop');
    const status = document.getElementById('vr-status');
    const preview = document.getElementById('vr-preview');
    const transcriptEl = document.getElementById('ne-content');
    if (!startBtn || !stopBtn) return;

    startBtn.addEventListener('click', async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.showToast('Audio recording is not supported in this browser.', true);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.state.audioChunks = [];
        const preferredTypes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/ogg;codecs=opus',
          'audio/mp4',
        ];
        let mimeType = '';
        if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
          mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
        }
        const recorderOptions = mimeType ? { mimeType } : undefined;
        const recorder = new MediaRecorder(stream, recorderOptions);
        this.state.recordedMimeType = recorder.mimeType || mimeType || 'audio/webm';
        this.state.mediaRecorder = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) this.state.audioChunks.push(e.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const finalType = this.state.recordedMimeType || 'audio/webm';
          const blob = new Blob(this.state.audioChunks, { type: finalType });
          this.state.recordedBlob = blob;
          this.state.recordedUrl = URL.createObjectURL(blob);
          if (preview) {
            preview.src = this.state.recordedUrl;
            preview.style.display = 'block';
          }
          if (status) status.textContent = 'Recording ready';
          startBtn.disabled = false;
          stopBtn.disabled = true;
        };

        // Optional Web Speech API transcription
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRec && transcriptEl) {
          const rec = new SpeechRec();
          rec.continuous = true;
          rec.interimResults = false;
          rec.onresult = (ev) => {
            let text = '';
            for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
              text += ev.results[i][0].transcript + ' ';
            }
            transcriptEl.value = (transcriptEl.value + ' ' + text).trim();
          };
          rec.start();
          this.state.recognition = rec;
        }

        recorder.start();
        startBtn.disabled = true;
        stopBtn.disabled = false;
        if (status) status.textContent = 'Recording…';
      } catch (err) {
        this.showToast(`Microphone error: ${err.message}`, true);
      }
    });

    stopBtn.addEventListener('click', () => {
      this.stopRecordingIfActive();
    });
  }

  openCategoriesModal() {
    const backdrop = document.getElementById('modal-backdrop');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!backdrop || !titleEl || !bodyEl) return;

    titleEl.textContent = 'Manage Categories';
    bodyEl.innerHTML = `
      <form id="cat-create-form" class="cl-add-row" style="margin-bottom:14px;">
        <input type="text" name="name" required maxlength="60" placeholder="New category name..." />
        <input type="color" name="colour" value="#b8a3f8" style="width:42px;height:36px;padding:2px;border-radius:10px;" />
        <button type="submit" class="mini-btn">Add</button>
      </form>
      <ul id="cat-manage-list" class="cat-manage-list">
        ${this.state.categories
          .map(
            (c) => `
          <li class="cat-manage-row">
            <span class="cat-dot" style="background:${escapeHtml(c.colour || '#b8a3f8')}"></span>
            <input type="text" value="${escapeHtml(c.name)}" data-cat-name="${escapeHtml(c._id)}" />
            <button type="button" class="mini-btn ghost" data-cat-save="${escapeHtml(c._id)}">Rename</button>
            <button type="button" class="mini-btn danger" data-cat-del="${escapeHtml(c._id)}">Delete</button>
          </li>`
          )
          .join('')}
      </ul>
    `;

    document.getElementById('cat-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await CrushItAPI.createCategory({ name: fd.get('name'), colour: fd.get('colour') });
        this.showToast('Category added');
        await this.loadAll();
        this.openCategoriesModal();
      } catch (err) {
        this.showToast(err.message, true);
      }
    });

    bodyEl.querySelectorAll('[data-cat-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.catSave;
        const inp = bodyEl.querySelector(`[data-cat-name="${id}"]`);
        if (!inp || !inp.value.trim()) return;
        try {
          await CrushItAPI.updateCategory(id, { name: inp.value.trim() });
          this.showToast('Category renamed');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });

    bodyEl.querySelectorAll('[data-cat-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await CrushItAPI.deleteCategory(btn.dataset.catDel);
          this.showToast('Category deleted');
          await this.loadAll();
          this.openCategoriesModal();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });

    backdrop.classList.add('open');
  }
}
