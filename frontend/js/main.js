import { CrushItUniverse } from './scene.js';
import { SpatialNavigationController } from './navigation.js';
import { HomeSection } from './home.js';
import { NotesSection } from './notes.js';
import { ProfileSection } from './profile.js';
import { SearchSection } from './search.js';
import { TodoSection } from './todo.js';
import { AiSection } from './ai.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('scene-canvas');

let navController = null;

const universe = new CrushItUniverse({
  canvas,
  reducedMotion,
  onIslandSelect: (destId) => {
    if (navController) navController.navigateTo(destId);
  },
});

const navigate = (destId) => {
  if (navController) navController.navigateTo(destId);
};

const homeSection = new HomeSection({ onNavigate: navigate });
const notesSection = new NotesSection();
const profileSection = new ProfileSection();
const searchSection = new SearchSection({ onNavigate: navigate });
const todoSection = new TodoSection();
const aiSection = new AiSection();

navController = new SpatialNavigationController({
  reducedMotion,
  onNavigate: (dest, isReduced) => {
    universe.flyTo(dest, isReduced);
    homeSection.setVisible(dest.id === 'home');
    notesSection.setVisible(dest.id === 'notes');
    profileSection.setVisible(dest.id === 'profile');
    searchSection.setVisible(dest.id === 'search');
    todoSection.setVisible(dest.id === 'todo');
    aiSection.setVisible(dest.id === 'ai');
  },
});

homeSection.setVisible(true);

if (window.lucide) {
  window.lucide.createIcons();
}

// Make Spatial Information Panel Draggable
const spatialPanel = document.getElementById('spatial-panel');

if (spatialPanel) {
  let isDragging = false;
  let offsetX = 0;
  let offsetY = 0;

  spatialPanel.addEventListener('pointerdown', (e) => {
    isDragging = true;

    const rect = spatialPanel.getBoundingClientRect();

    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;

    spatialPanel.style.left = `${rect.left}px`;
    spatialPanel.style.top = `${rect.top}px`;
    spatialPanel.style.right = 'auto';
    spatialPanel.style.bottom = 'auto';

    spatialPanel.setPointerCapture(e.pointerId);
  });

  spatialPanel.addEventListener('pointermove', (e) => {
    if (!isDragging) return;

    const maxX = window.innerWidth - spatialPanel.offsetWidth;
    const maxY = window.innerHeight - spatialPanel.offsetHeight;

    const newX = Math.max(0, Math.min(e.clientX - offsetX, maxX));
    const newY = Math.max(0, Math.min(e.clientY - offsetY, maxY));

    spatialPanel.style.left = `${newX}px`;
    spatialPanel.style.top = `${newY}px`;
  });

  spatialPanel.addEventListener('pointerup', () => {
    isDragging = false;
  });

  spatialPanel.addEventListener('pointercancel', () => {
    isDragging = false;
  });
}