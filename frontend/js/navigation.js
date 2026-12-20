// Central Spatial Navigation Controller for CRUSH IT

export const DESTINATIONS = {
  home: {
    id: 'home',
    index: '01 / 06',
    label: 'Home',
    title: 'Home Studio',
    description: 'A dreamy pastel miniature workspace with glowing favourites orbs and sunlit archway.',
    camPos: [0, 7.2, 14.5],
    lookAt: [0, 1.3, 0],
    islandPos: [0, 0, 0],
    accentHex: '#b8a3f8',
    fogColor: 0xe7dfff,
    lightColor: 0xfff5fb,
    hint: 'Click any floating island or use the dock below to fly through the universe',
  },
  notes: {
    id: 'notes',
    index: '02 / 06',
    label: 'Notes',
    title: 'Notes Atelier',
    description: 'A giant floating notebook realm surrounded by pastel books, drifting papers, and sticky notes.',
    camPos: [-15.5, 6.8, 10.5],
    lookAt: [-15, 1.6, -2.5],
    islandPos: [-15, 0.4, -2.5],
    accentHex: '#f7b2d5',
    fogColor: 0xf6e2f0,
    lightColor: 0xfff0f7,
    hint: 'Ready for live Notes & Trash API integration in Phase 4',
  },
  profile: {
    id: 'profile',
    index: '03 / 06',
    label: 'Profile',
    title: 'Profile Room',
    description: 'A cozy miniature personal room featuring a desk, pastel chair, avatar pedestal, and warm lamp.',
    camPos: [15.5, 6.6, 10.5],
    lookAt: [15, 1.6, -2.5],
    islandPos: [15, 0.4, -2.5],
    accentHex: '#ffd7b8',
    fogColor: 0xf6ebe4,
    lightColor: 0xfff6ea,
    hint: 'Ready for live Profile & Avatar API integration in Phase 4',
  },
  search: {
    id: 'search',
    index: '04 / 06',
    label: 'Search',
    title: 'Search Portal',
    description: 'A futuristic pastel glass portal surrounded by orbiting crystal nodes for instant discovery.',
    camPos: [-10.5, 5.8, -5.2],
    lookAt: [-10.5, 1.4, -17.5],
    islandPos: [-10.5, -0.3, -17.5],
    accentHex: '#9fd0ff',
    fogColor: 0xdfeeff,
    lightColor: 0xeef7ff,
    hint: 'Ready for live cross-universe search in Phase 4',
  },
  todo: {
    id: 'todo',
    index: '05 / 06',
    label: 'To-Do List',
    title: 'Planning Desk',
    description: 'A calm mint 3D planning terrace with floating checklists, calendar blocks, and stationery.',
    camPos: [10.5, 5.8, -5.2],
    lookAt: [10.5, 1.4, -17.5],
    islandPos: [10.5, -0.3, -17.5],
    accentHex: '#9be7cc',
    fogColor: 0xdff5ee,
    lightColor: 0xeffff8,
    hint: 'Ready for live Tasks & Events API integration in Phase 4',
  },
  ai: {
    id: 'ai',
    index: '06 / 06',
    label: 'AI Assistant',
    title: 'AI Sanctuary',
    description: 'An elevated periwinkle sky dome anchored by a levitating crystalline core and halo rings.',
    camPos: [0, 10.2, -9.8],
    lookAt: [0, 5.2, -23.5],
    islandPos: [0, 3.2, -23.5],
    accentHex: '#b4baff',
    fogColor: 0xe2e4ff,
    lightColor: 0xf2f4ff,
    hint: 'Ready for AI thought synthesis in Phase 4',
  },
};

export class SpatialNavigationController {
  constructor({ onNavigate, reducedMotion = false }) {
    this.currentId = 'home';
    this.onNavigate = onNavigate;
    this.reducedMotion = reducedMotion;
    this.buttons = Array.from(document.querySelectorAll('.nav-btn'));
    this.panel = document.getElementById('spatial-panel');
    this.eyebrow = document.getElementById('panel-eyebrow');
    this.title = document.getElementById('panel-title');
    this.desc = document.getElementById('panel-desc');
    this.indexEl = document.getElementById('panel-index');
    this.hintEl = document.getElementById('panel-hint');

    this.bindEvents();
    this.updateUI(DESTINATIONS.home);
  }

  bindEvents() {
    this.buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const destId = btn.dataset.loc;
        this.navigateTo(destId);
      });
    });

    // Optional keyboard shortcuts (1–6)
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const keys = Object.keys(DESTINATIONS);
      const idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < keys.length) {
        this.navigateTo(keys[idx]);
      }
    });
  }

  navigateTo(destId) {
    const dest = DESTINATIONS[destId];
    if (!dest) return;
    this.currentId = destId;

    this.updateUI(dest);

    if (typeof this.onNavigate === 'function') {
      this.onNavigate(dest, this.reducedMotion);
    }
  }

  updateUI(dest) {
    this.buttons.forEach((btn) => {
      const isActive = btn.dataset.loc === dest.id;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    });

    if (this.panel) {
      if (this._panelTimer) {
        window.clearTimeout(this._panelTimer);
        this._panelTimer = null;
      }
      this.panel.classList.add('transitioning');
      this._panelTimer = window.setTimeout(() => {
        if (this.eyebrow) this.eyebrow.textContent = dest.label;
        if (this.title) this.title.textContent = dest.title;
        if (this.desc) this.desc.textContent = dest.description;
        if (this.indexEl) this.indexEl.textContent = dest.index;
        if (this.hintEl) this.hintEl.textContent = dest.hint;
        this.panel.classList.remove('transitioning');
        this._panelTimer = null;
      }, this.reducedMotion ? 0 : 120);
    }
  }
}
