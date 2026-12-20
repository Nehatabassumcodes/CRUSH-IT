import { CrushItAPI } from './api.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateShort(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function toIsoDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class HomeSection {
  constructor({ onNavigate }) {
    this.onNavigate = onNavigate;
    this.root = document.getElementById('home-overlay');
    this.quickAddBtn = document.getElementById('quick-add-btn');
    this.quickAddMenu = document.getElementById('quick-add-menu');
    this.modalBackdrop = document.getElementById('modal-backdrop');
    this.modalTitle = document.getElementById('modal-title');
    this.modalBody = document.getElementById('modal-body');
    this.modalClose = document.getElementById('modal-close');
    this.toastEl = document.getElementById('toast-pill');

    this.state = {
      profile: null,
      notes: [],
      tasks: [],
      events: [],
      activities: [],
      categories: [],
      calYear: new Date().getFullYear(),
      calMonth: new Date().getMonth(),
      selectedDateKey: toIsoDateKey(new Date()),
    };

    this.bindStaticEvents();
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
      this.loadAllData();
    }
  }

  bindStaticEvents() {
    if (this.quickAddBtn && this.quickAddMenu) {
      this.quickAddBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = this.quickAddMenu.classList.toggle('open');
        this.quickAddBtn.classList.toggle('open', isOpen);
        this.quickAddBtn.setAttribute('aria-expanded', String(isOpen));
      });
      document.addEventListener('click', (e) => {
        if (!this.quickAddMenu.contains(e.target) && e.target !== this.quickAddBtn) {
          this.quickAddMenu.classList.remove('open');
          this.quickAddBtn.classList.remove('open');
          this.quickAddBtn.setAttribute('aria-expanded', 'false');
        }
      });
      this.quickAddMenu.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.action;
          this.quickAddMenu.classList.remove('open');
          this.quickAddBtn.classList.remove('open');
          this.openQuickAddModal(action);
        });
      });
    }

    if (this.modalClose) {
      this.modalClose.addEventListener('click', () => this.closeModal());
    }
    if (this.modalBackdrop) {
      this.modalBackdrop.addEventListener('click', (e) => {
        if (e.target === this.modalBackdrop) this.closeModal();
      });
    }

    const todayBtn = document.getElementById('cal-today');
    const prevBtn = document.getElementById('cal-prev');
    const nextBtn = document.getElementById('cal-next');
    const addEventBtn = document.getElementById('cal-add-event');
    if (todayBtn) {
      todayBtn.addEventListener('click', () => {
        const now = new Date();
        this.state.calYear = now.getFullYear();
        this.state.calMonth = now.getMonth();
        this.state.selectedDateKey = toIsoDateKey(now);
        this.renderCalendar();
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        this.state.calMonth -= 1;
        if (this.state.calMonth < 0) {
          this.state.calMonth = 11;
          this.state.calYear -= 1;
        }
        this.renderCalendar();
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        this.state.calMonth += 1;
        if (this.state.calMonth > 11) {
          this.state.calMonth = 0;
          this.state.calYear += 1;
        }
        this.renderCalendar();
      });
    }
    if (addEventBtn) {
      addEventBtn.addEventListener('click', () => {
        this.openQuickAddModal('event', { defaultDate: this.state.selectedDateKey });
      });
    }
  }

  async loadAllData() {
    this.setLoadingState(true);
    this.state.errors = {};
    try {
      const results = await Promise.allSettled([
        CrushItAPI.getProfile(),
        CrushItAPI.getNotes(),
        CrushItAPI.getTasks(),
        CrushItAPI.getEvents(),
        CrushItAPI.getActivity(12),
        CrushItAPI.getCategories(),
      ]);

      const [profileR, notesR, tasksR, eventsR, activityR, catsR] = results;

      if (profileR.status === 'fulfilled') {
        this.state.profile = profileR.value?.data || null;
      } else {
        this.state.errors.profile = profileR.reason?.message || 'Unable to load profile';
      }

      if (notesR.status === 'fulfilled' && Array.isArray(notesR.value?.data)) {
        this.state.notes = notesR.value.data;
      } else if (notesR.status === 'rejected') {
        this.state.errors.notes = notesR.reason?.message || 'Unable to load notes';
      }

      if (tasksR.status === 'fulfilled' && Array.isArray(tasksR.value?.data)) {
        this.state.tasks = tasksR.value.data;
      } else if (tasksR.status === 'rejected') {
        this.state.errors.tasks = tasksR.reason?.message || 'Unable to load tasks';
      }

      if (eventsR.status === 'fulfilled' && Array.isArray(eventsR.value?.data)) {
        this.state.events = eventsR.value.data;
      } else if (eventsR.status === 'rejected') {
        this.state.errors.events = eventsR.reason?.message || 'Unable to load events';
      }

      if (activityR.status === 'fulfilled' && Array.isArray(activityR.value?.data)) {
        this.state.activities = activityR.value.data;
      } else if (activityR.status === 'rejected') {
        this.state.errors.activities = activityR.reason?.message || 'Unable to load activities';
      }

      if (catsR.status === 'fulfilled' && Array.isArray(catsR.value?.data)) {
        this.state.categories = catsR.value.data;
      } else if (catsR.status === 'rejected') {
        this.state.errors.categories = catsR.reason?.message || 'Unable to load categories';
      }

      const failedKeys = Object.keys(this.state.errors);
      if (failedKeys.length === results.length) {
        this.showToast('Connection error: Unable to reach the backend server.', true);
      } else if (failedKeys.length > 0) {
        this.showToast(`Some sections failed to load (${failedKeys.join(', ')}).`, true);
      }

      this.renderWelcome();
      this.renderStats();
      this.renderActivities();
      this.renderUpcomingEvents();
      this.renderCalendar();
      this.renderFavourites();
      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      this.showToast(`Could not load Home data: ${err.message}`, true);
    } finally {
      this.setLoadingState(false);
    }
  }

  setLoadingState(isLoading) {
    if (this.root) {
      this.root.classList.toggle('is-loading', isLoading);
    }
  }

  renderWelcome() {
    const greetingEl = document.getElementById('home-greeting');
    const name = this.state.profile?.displayName?.trim() || 'Friend';
    if (greetingEl) {
      greetingEl.textContent = `Welcome back, ${name}!`;
    }
  }

  renderStats() {
    const totalNotes = this.state.notes.length;
    const completedTasks = this.state.tasks.filter((t) => t.status === 'Completed').length;
    const todayKey = toIsoDateKey(new Date());
    const upcomingEvents = this.state.events.filter((ev) => {
      if (!ev.date) return false;
      return toIsoDateKey(new Date(ev.date)) >= todayKey;
    }).length;
    const totalActivities = this.state.activities.length;

    const errs = this.state.errors || {};
    const map = {
      'stat-notes': errs.notes ? '—' : totalNotes,
      'stat-tasks': errs.tasks ? '—' : completedTasks,
      'stat-events': errs.events ? '—' : upcomingEvents,
      'stat-activities': errs.activities ? '—' : totalActivities,
    };
    Object.entries(map).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    });
  }

  renderActivities() {
    const list = document.getElementById('home-activities-list');
    if (!list) return;
    if (this.state.errors?.activities) {
      list.innerHTML = `<li class="error-state">Connection error: ${escapeHtml(this.state.errors.activities)}</li>`;
      return;
    }
    const items = this.state.activities.slice(0, 6);
    if (items.length === 0) {
      list.innerHTML = `<li class="empty-state">No recent activity yet. Start by creating a note, task, or event.</li>`;
      return;
    }
    list.innerHTML = items
      .map(
        (act) => `
      <li class="activity-item">
        <span class="activity-dot" aria-hidden="true"></span>
        <div>
          <p class="activity-text">${escapeHtml(act.description)}</p>
          <span class="activity-time">${escapeHtml(formatDateShort(act.timestamp))}</span>
        </div>
      </li>`
      )
      .join('');
  }

  renderUpcomingEvents() {
    const list = document.getElementById('home-upcoming-list');
    if (!list) return;
    if (this.state.errors?.events) {
      list.innerHTML = `<li class="error-state">Connection error: ${escapeHtml(this.state.errors.events)}</li>`;
      return;
    }
    const todayKey = toIsoDateKey(new Date());
    const upcoming = this.state.events
      .filter((ev) => ev.date && toIsoDateKey(new Date(ev.date)) >= todayKey)
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(0, 5);

    if (upcoming.length === 0) {
      list.innerHTML = `<li class="empty-state">No upcoming events scheduled.</li>`;
      return;
    }
    list.innerHTML = upcoming
      .map(
        (ev) => `
      <li class="event-row">
        <span class="event-indicator ${ev.reminder ? 'has-reminder' : ''}" title="${ev.reminder ? 'Reminder On' : 'Scheduled'}"></span>
        <div class="event-info">
          <strong>${escapeHtml(ev.title)}</strong>
          <span>${escapeHtml(formatDateShort(ev.date))} · ${escapeHtml(ev.time || '')}</span>
        </div>
      </li>`
      )
      .join('');
  }

  renderCalendar() {
    const monthLabel = document.getElementById('cal-month-label');
    const grid = document.getElementById('cal-grid');
    if (!grid) return;

    const { calYear, calMonth, selectedDateKey } = this.state;
    const firstDay = new Date(calYear, calMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const todayKey = toIsoDateKey(new Date());

    if (monthLabel) {
      monthLabel.textContent = firstDay.toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      });
    }

    const eventDates = new Set(
      this.state.events
        .filter((ev) => ev.date)
        .map((ev) => toIsoDateKey(new Date(ev.date)))
    );

    let cells = '';
    for (let i = 0; i < startWeekday; i += 1) {
      cells += `<span class="cal-cell empty"></span>`;
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateKey = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isToday = dateKey === todayKey;
      const isSelected = dateKey === selectedDateKey;
      const hasEvent = eventDates.has(dateKey);
      cells += `
        <button type="button" class="cal-cell ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${hasEvent ? 'has-event' : ''}" data-date="${dateKey}">
          <span>${d}</span>
          ${hasEvent ? '<i class="cal-dot"></i>' : ''}
        </button>`;
    }
    grid.innerHTML = cells;

    grid.querySelectorAll('button.cal-cell').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.selectedDateKey = btn.dataset.date;
        this.renderCalendar();
      });
    });

    this.renderSelectedDateEvents();
  }

  renderSelectedDateEvents() {
    const container = document.getElementById('cal-selected-events');
    if (!container) return;
    const key = this.state.selectedDateKey;
    const matching = this.state.events.filter(
      (ev) => ev.date && toIsoDateKey(new Date(ev.date)) === key
    );
    if (matching.length === 0) {
      container.innerHTML = `<p class="empty-state">No events on ${escapeHtml(formatDateShort(key))}.</p>`;
      return;
    }
    container.innerHTML = matching
      .map(
        (ev) => `
      <div class="cal-event-chip">
        <strong>${escapeHtml(ev.title)}</strong>
        <span>${escapeHtml(ev.time || '')}</span>
      </div>`
      )
      .join('');
  }

  renderFavourites() {
    const grid = document.getElementById('home-favourites-grid');
    if (!grid) return;
    if (this.state.errors?.notes) {
      grid.innerHTML = `<p class="error-state">Connection error: ${escapeHtml(this.state.errors.notes)}</p>`;
      return;
    }
    const favs = this.state.notes.filter((n) => n.isFavourite && !n.deletedAt);
    if (favs.length === 0) {
      grid.innerHTML = `<p class="empty-state">No favourite notes yet. Star a note to pin it here.</p>`;
      return;
    }

    grid.innerHTML = favs
      .map(
        (n) => `
      <article class="fav-card" data-note-id="${escapeHtml(n._id)}">
        <div class="fav-card-top">
          <span class="fav-badge">${escapeHtml(n.noteType || 'Text')}</span>
          <span class="fav-cat">${escapeHtml(n.category?.name || 'General')}</span>
        </div>
        <h4>${escapeHtml(n.title)}</h4>
        <span class="fav-date">${escapeHtml(formatDateShort(n.updatedAt || n.createdAt))}</span>
        <div class="fav-actions">
          <button type="button" class="mini-btn" data-open-note="${escapeHtml(n._id)}">Open</button>
          <button type="button" class="mini-btn ghost" data-unfav-note="${escapeHtml(n._id)}">Remove</button>
        </div>
      </article>`
      )
      .join('');

    grid.querySelectorAll('[data-open-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const note = this.state.notes.find((x) => x._id === btn.dataset.openNote);
        if (note) this.openNoteViewerModal(note);
      });
    });

    grid.querySelectorAll('[data-unfav-note]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await CrushItAPI.updateNote(btn.dataset.unfavNote, { isFavourite: false });
          this.showToast('Removed from Favourites');
          await this.loadAllData();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });
  }

  openNoteViewerModal(note) {
    if (!this.modalBackdrop || !this.modalTitle || !this.modalBody) return;
    this.modalTitle.textContent = note.title || 'Note';

    let mediaHtml = '';
    if (note.fileUrl) {
      const url = note.fileUrl;
      const safeUrl = escapeHtml(url);
      const lower = url.split('?')[0].toLowerCase();
      const type = note.noteType || '';
      const isImage = type === 'Image' || /\.(png|jpe?g|gif|webp)$/i.test(lower);
      const isVideo = type === 'Video' || /\.(mp4|mov|webm)$/i.test(lower);
      const isAudio = type === 'Voice' || type === 'Audio' || /\.(mp3|wav|ogg|m4a)$/i.test(lower);

      if (isImage) {
        mediaHtml = `<div class="modal-media-wrap"><img src="${safeUrl}" alt="${escapeHtml(note.title || 'Note image')}" /></div>`;
      } else if (isVideo) {
        mediaHtml = `<div class="modal-media-wrap"><video src="${safeUrl}" controls preload="metadata"></video></div>`;
      } else if (isAudio) {
        mediaHtml = `<div class="modal-media-wrap"><audio src="${safeUrl}" controls preload="metadata"></audio></div>`;
      }
      mediaHtml += `<p class="modal-file-link"><a href="${safeUrl}" target="_blank" rel="noopener noreferrer">Open Attachment in New Tab</a></p>`;
    }

    this.modalBody.innerHTML = `
      <div class="note-view-meta">
        <span class="fav-badge">${escapeHtml(note.noteType || 'Text')}</span>
        <span>${escapeHtml(note.category?.name || 'General')}</span>
        <span>${escapeHtml(formatDateShort(note.updatedAt || note.createdAt))}</span>
      </div>
      ${mediaHtml}
      <div class="note-view-content">${escapeHtml(note.content || 'No content yet.')}</div>
    `;
    this.modalBackdrop.classList.add('open');
  }

  openQuickAddModal(action, opts = {}) {
    if (!this.modalBackdrop || !this.modalTitle || !this.modalBody) return;
    const titles = {
      text: 'Create Text Note',
      voice: 'Record Voice Note',
      image: 'Upload Image Note',
      video: 'Upload Video Note',
      task: 'Create Task',
      event: 'Add Event',
      ai: 'Generate AI Note',
    };
    this.modalTitle.textContent = titles[action] || 'Quick Add';

    if (action === 'text' || action === 'ai') {
      const noteType = action === 'ai' ? 'AI' : 'Text';
      this.modalBody.innerHTML = `
        <form id="qa-form" class="qa-form">
          <label>Title <input name="title" required maxlength="160" placeholder="Enter note title..." /></label>
          <label>Content <textarea name="content" rows="4" placeholder="${action === 'ai' ? 'Describe the prompt or AI thought to save...' : 'Capture your thought...'}"></textarea></label>
          <label class="inline-check"><input type="checkbox" name="isFavourite" /> Pin to Favourites</label>
          <button type="submit" class="primary-btn">Save ${noteType} Note</button>
        </form>`;
      this.bindNoteForm({ noteType });
    } else if (action === 'image' || action === 'video' || action === 'voice') {
      const acceptMap = { image: 'image/*', video: 'video/*', voice: 'audio/*' };
      const typeMap = { image: 'Image', video: 'Video', voice: 'Voice' };
      this.modalBody.innerHTML = `
        <form id="qa-form" class="qa-form">
          <label>Title <input name="title" required maxlength="160" placeholder="Enter title..." /></label>
          <label>Notes <textarea name="content" rows="2" placeholder="Optional caption..."></textarea></label>
          <label>Upload ${typeMap[action]} <input type="file" name="file" accept="${acceptMap[action]}" required /></label>
          <label class="inline-check"><input type="checkbox" name="isFavourite" /> Pin to Favourites</label>
          <button type="submit" class="primary-btn">Upload &amp; Save</button>
        </form>`;
      this.bindNoteForm({ noteType: typeMap[action], isMultipart: true });
    } else if (action === 'task') {
      this.modalBody.innerHTML = `
        <form id="qa-form" class="qa-form">
          <label>Task Title <input name="title" required maxlength="160" placeholder="What needs to get done?" /></label>
          <label>Description <textarea name="description" rows="2" placeholder="Optional details..."></textarea></label>
          <div class="qa-row">
            <label>Priority
              <select name="priority">
                <option value="Low">Low</option>
                <option value="Medium" selected>Medium</option>
                <option value="High">High</option>
              </select>
            </label>
            <label>Due Date <input type="date" name="dueDate" /></label>
          </div>
          <button type="submit" class="primary-btn">Create Task</button>
        </form>`;
      const form = document.getElementById('qa-form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        try {
          await CrushItAPI.createTask({
            title: fd.get('title'),
            description: fd.get('description'),
            priority: fd.get('priority'),
            dueDate: fd.get('dueDate') || null,
          });
          this.closeModal();
          this.showToast('Task created');
          await this.loadAllData();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    } else if (action === 'event') {
      const defDate = opts.defaultDate || toIsoDateKey(new Date());
      this.modalBody.innerHTML = `
        <form id="qa-form" class="qa-form">
          <label>Event Title <input name="title" required maxlength="160" placeholder="Event name..." /></label>
          <label>Description <textarea name="description" rows="2" placeholder="Optional details..."></textarea></label>
          <div class="qa-row">
            <label>Date <input type="date" name="date" required value="${escapeHtml(defDate)}" /></label>
            <label>Time <input type="time" name="time" required value="10:00" /></label>
          </div>
          <label class="inline-check"><input type="checkbox" name="reminder" /> Enable reminder</label>
          <button type="submit" class="primary-btn">Add Event</button>
        </form>`;
      const form = document.getElementById('qa-form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        try {
          await CrushItAPI.createEvent({
            title: fd.get('title'),
            description: fd.get('description'),
            date: fd.get('date'),
            time: fd.get('time'),
            reminder: fd.get('reminder') === 'on',
          });
          this.closeModal();
          this.showToast('Event scheduled');
          await this.loadAllData();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    }

    this.modalBackdrop.classList.add('open');
  }

  bindNoteForm({ noteType, isMultipart = false }) {
    const form = document.getElementById('qa-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      try {
        if (isMultipart) {
          fd.set('noteType', noteType);
          fd.set('isFavourite', fd.get('isFavourite') === 'on' ? 'true' : 'false');
          await CrushItAPI.createNote(fd);
        } else {
          await CrushItAPI.createNote({
            title: fd.get('title'),
            content: fd.get('content'),
            noteType,
            isFavourite: fd.get('isFavourite') === 'on',
          });
        }
        this.closeModal();
        this.showToast(`${noteType} note saved`);
        await this.loadAllData();
      } catch (err) {
        this.showToast(err.message, true);
      }
    });
  }

  closeModal() {
    if (this.modalBackdrop) this.modalBackdrop.classList.remove('open');
  }
}
