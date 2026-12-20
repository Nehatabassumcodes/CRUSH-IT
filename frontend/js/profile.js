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

const PREFS_KEY = 'crushit_app_preferences';

function loadPrefs() {
  try {
    return {
      theme: 'light',
      notifications: true,
      soundEffects: false,
      compactCards: false,
      ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'),
    };
  } catch {
    return { theme: 'light', notifications: true, soundEffects: false, compactCards: false };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

export class ProfileSection {
  constructor() {
    this.root = document.getElementById('profile-overlay');
    this.toastEl = document.getElementById('toast-pill');
    this.state = {
      profile: null,
      archivedNotes: [],
      trashedNotes: [],
      tab: 'info', // 'info' | 'archive' | 'trash' | 'settings'
      prefs: loadPrefs(),
      error: null,
    };
    this.applyPreferences();
    this.bindEvents();
  }

  applyPreferences() {
    document.body.classList.toggle('theme-dark', this.state.prefs.theme === 'dark');
    document.body.classList.toggle('compact-mode', !!this.state.prefs.compactCards);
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
    if (visible) this.loadAll();
  }

  bindEvents() {
    if (!this.root) return;
    this.root.querySelectorAll('[data-profile-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.tab = btn.dataset.profileTab;
        this.root.querySelectorAll('[data-profile-tab]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        this.renderActiveTab();
      });
    });
  }

  async loadAll() {
    this.state.error = null;
    try {
      const [profileR, notesR, trashR] = await Promise.allSettled([
        CrushItAPI.getProfile(),
        CrushItAPI.getNotes('archived=true'),
        CrushItAPI.getTrashedNotes(),
      ]);

      if (profileR.status === 'fulfilled') {
        this.state.profile = profileR.value?.data || null;
      } else {
        this.state.error = profileR.reason?.message || 'Unable to load profile';
      }

      if (notesR.status === 'fulfilled' && Array.isArray(notesR.value?.data)) {
        this.state.archivedNotes = notesR.value.data;
      }
      if (trashR.status === 'fulfilled' && Array.isArray(trashR.value?.data)) {
        this.state.trashedNotes = trashR.value.data;
      }

      if (this.state.error) {
        this.showToast(`Connection error: ${this.state.error}`, true);
      }
      this.renderActiveTab();
    } catch (err) {
      this.state.error = err.message;
      this.renderActiveTab();
    }
  }

  renderActiveTab() {
    const content = document.getElementById('profile-tab-content');
    if (!content) return;

    if (this.state.tab === 'info') {
      this.renderInfo(content);
    } else if (this.state.tab === 'archive') {
      this.renderNoteCollection(content, this.state.archivedNotes, 'archive');
    } else if (this.state.tab === 'trash') {
      this.renderNoteCollection(content, this.state.trashedNotes, 'trash');
    } else {
      this.renderSettings(content);
    }
  }

  renderInfo(container) {
    const p = this.state.profile || {};
    const avatarHtml = p.avatarUrl
      ? `<img src="${escapeHtml(p.avatarUrl)}" alt="${escapeHtml(p.displayName || 'Avatar')}" class="profile-avatar-img" />`
      : `<div class="profile-avatar-fallback">${escapeHtml((p.displayName || 'U').slice(0, 1).toUpperCase())}</div>`;

    container.innerHTML = `
      <div class="profile-info-grid">
        <div class="profile-hero-card">
          ${avatarHtml}
          <h3>${escapeHtml(p.displayName || 'CRUSH IT User')}</h3>
          <p class="profile-email">${escapeHtml(p.email || 'No email set yet')}</p>
          ${p.role ? `<span class="fav-badge">${escapeHtml(p.role)}</span>` : ''}
          ${p.bio ? `<p class="profile-bio">${escapeHtml(p.bio)}</p>` : ''}
        </div>
        <form id="profile-edit-form" class="qa-form profile-form-card">
          <h4>Edit Personal Information</h4>
          <label>Display Name
            <input name="displayName" required maxlength="80" value="${escapeHtml(p.displayName || '')}" placeholder="Your name..." />
          </label>
          <label>Email
            <input type="email" name="email" maxlength="160" value="${escapeHtml(p.email || '')}" placeholder="you@example.com" />
          </label>
          <label>Role / Tagline
            <input name="role" maxlength="80" value="${escapeHtml(p.role || '')}" placeholder="Student, Designer, Creator..." />
          </label>
          <label>Bio
            <textarea name="bio" rows="2" maxlength="400" placeholder="A short note about you...">${escapeHtml(p.bio || '')}</textarea>
          </label>
          <label>Profile Picture (JPG, PNG, WEBP, GIF)
            <input type="file" name="avatar" accept="image/jpeg,image/png,image/webp,image/gif" />
          </label>
          <button type="submit" class="primary-btn">Save Profile</button>
        </form>
      </div>
    `;

    const form = document.getElementById('profile-edit-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const avatarInput = form.querySelector('input[name="avatar"]');
      const hasFile = avatarInput && avatarInput.files && avatarInput.files.length > 0;
      try {
        if (hasFile) {
          await CrushItAPI.updateProfile(fd);
        } else {
          await CrushItAPI.updateProfile({
            displayName: fd.get('displayName'),
            email: fd.get('email'),
            role: fd.get('role'),
            bio: fd.get('bio'),
          });
        }
        this.showToast('Profile saved to database');
        await this.loadAll();
      } catch (err) {
        this.showToast(err.message, true);
      }
    });
  }

  renderNoteCollection(container, notes, mode) {
    if (!notes || notes.length === 0) {
      container.innerHTML = `<div class="notes-empty"><h4>${mode === 'archive' ? 'Archive is empty' : 'Trash is empty'}</h4><p>${mode === 'archive' ? 'Archived notes will appear here.' : 'Soft-deleted notes will appear here.'}</p></div>`;
      return;
    }

    container.innerHTML = `
      <div class="collection-list">
        ${notes
          .map(
            (n) => `
          <div class="collection-row">
            <div>
              <strong>${escapeHtml(n.title)}</strong>
              <span>${escapeHtml(n.noteType || 'Text')} · ${escapeHtml(formatDate(mode === 'trash' ? n.deletedAt : n.updatedAt))}</span>
            </div>
            <div class="fav-actions">
              <button type="button" class="mini-btn" data-col-restore="${escapeHtml(n._id)}" data-col-mode="${mode}">Restore</button>
              <button type="button" class="mini-btn danger" data-col-delete="${escapeHtml(n._id)}" data-col-mode="${mode}">Delete Permanently</button>
            </div>
          </div>`
          )
          .join('')}
      </div>
    `;

    container.querySelectorAll('[data-col-restore]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.colRestore;
        const m = btn.dataset.colMode;
        try {
          if (m === 'archive') {
            await CrushItAPI.updateNote(id, { isArchived: false });
          } else {
            await CrushItAPI.restoreNote(id);
          }
          this.showToast('Note restored');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });

    container.querySelectorAll('[data-col-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Permanently delete this note? This cannot be undone.')) return;
        const id = btn.dataset.colDelete;
        const m = btn.dataset.colMode;
        try {
          if (m === 'archive') {
            await CrushItAPI.deleteNote(id);
          }
          await CrushItAPI.permanentDeleteNote(id);
          this.showToast('Note permanently deleted');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });
  }

  renderSettings(container) {
    const p = this.state.prefs;
    container.innerHTML = `
      <div class="settings-grid">
        <div class="setting-row">
          <div>
            <strong>Appearance</strong>
            <span>Switch between dreamy pastel light mode and soft night mode.</span>
          </div>
          <select id="pref-theme">
            <option value="light" ${p.theme === 'light' ? 'selected' : ''}>Pastel Light</option>
            <option value="dark" ${p.theme === 'dark' ? 'selected' : ''}>Twilight Dark</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <strong>Notifications</strong>
            <span>Show toast alerts and reminder badges.</span>
          </div>
          <input type="checkbox" id="pref-notif" ${p.notifications ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <div>
            <strong>Compact Cards</strong>
            <span>Tighter spacing for dense workspaces.</span>
          </div>
          <input type="checkbox" id="pref-compact" ${p.compactCards ? 'checked' : ''} />
        </div>
      </div>
    `;

    document.getElementById('pref-theme').addEventListener('change', (e) => {
      this.state.prefs.theme = e.target.value;
      savePrefs(this.state.prefs);
      this.applyPreferences();
      this.showToast(`Switched to ${e.target.value === 'dark' ? 'Twilight Dark' : 'Pastel Light'} mode`);
    });
    document.getElementById('pref-notif').addEventListener('change', (e) => {
      this.state.prefs.notifications = e.target.checked;
      savePrefs(this.state.prefs);
    });
    document.getElementById('pref-compact').addEventListener('change', (e) => {
      this.state.prefs.compactCards = e.target.checked;
      savePrefs(this.state.prefs);
      this.applyPreferences();
    });
  }
}
