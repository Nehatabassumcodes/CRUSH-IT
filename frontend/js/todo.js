import { CrushItAPI } from './api.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toDateKey(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function formatDate(val) {
  if (!val) return 'No due date';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return 'No due date';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export class TodoSection {
  constructor() {
    this.root = document.getElementById('todo-overlay');
    this.toastEl = document.getElementById('toast-pill');
    this.state = {
      tasks: [],
      categories: [],
      view: 'all', // 'all' | 'today' | 'upcoming' | 'completed'
      priorityFilter: '',
      error: null,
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
    if (visible) this.loadAll();
  }

  bindEvents() {
    if (!this.root) return;
    this.root.querySelectorAll('[data-todo-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.view = btn.dataset.todoView;
        this.root.querySelectorAll('[data-todo-view]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        this.renderTasks();
      });
    });

    const prioSel = document.getElementById('todo-priority-filter');
    if (prioSel) {
      prioSel.addEventListener('change', (e) => {
        this.state.priorityFilter = e.target.value;
        this.renderTasks();
      });
    }

    const newBtn = document.getElementById('todo-new-btn');
    if (newBtn) {
      newBtn.addEventListener('click', () => this.openTaskModal(null));
    }
  }

  async loadAll() {
    this.state.error = null;
    try {
      const [tasksR, catsR] = await Promise.allSettled([
        CrushItAPI.getTasks(),
        CrushItAPI.getCategories(),
      ]);
      if (tasksR.status === 'fulfilled' && Array.isArray(tasksR.value?.data)) {
        this.state.tasks = tasksR.value.data;
      } else if (tasksR.status === 'rejected') {
        this.state.error = tasksR.reason?.message || 'Unable to load tasks';
      }
      if (catsR.status === 'fulfilled' && Array.isArray(catsR.value?.data)) {
        this.state.categories = catsR.value.data;
      }
      if (this.state.error) {
        this.showToast(`Connection error: ${this.state.error}`, true);
      }
      this.renderStats();
      this.renderTasks();
    } catch (err) {
      this.state.error = err.message;
      this.renderTasks();
    }
  }

  renderStats() {
    const total = this.state.tasks.length;
    const completed = this.state.tasks.filter((t) => t.status === 'Completed').length;
    const pending = total - completed;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    const elTotal = document.getElementById('todo-stat-total');
    const elDone = document.getElementById('todo-stat-done');
    const elPend = document.getElementById('todo-stat-pending');
    const elBar = document.getElementById('todo-progress-fill');
    if (elTotal) elTotal.textContent = String(total);
    if (elDone) elDone.textContent = String(completed);
    if (elPend) elPend.textContent = String(pending);
    if (elBar) elBar.style.width = `${pct}%`;
  }

  renderTasks() {
    const container = document.getElementById('todo-list-container');
    if (!container) return;

    if (this.state.error) {
      container.innerHTML = `<div class="notes-empty error-box"><h4>Connection Error</h4><p>${escapeHtml(this.state.error)}</p></div>`;
      return;
    }

    const todayKey = toDateKey(new Date());
    let list = [...this.state.tasks];

    if (this.state.view === 'today') {
      list = list.filter((t) => t.status !== 'Completed' && toDateKey(t.dueDate) === todayKey);
    } else if (this.state.view === 'upcoming') {
      list = list.filter((t) => t.status !== 'Completed' && toDateKey(t.dueDate) > todayKey);
    } else if (this.state.view === 'completed') {
      list = list.filter((t) => t.status === 'Completed');
    }

    if (this.state.priorityFilter) {
      list = list.filter((t) => t.priority === this.state.priorityFilter);
    }

    // Sort by deadline ascending (tasks without dueDate last)
    list.sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate) - new Date(b.dueDate);
    });

    if (list.length === 0) {
      container.innerHTML = `<div class="notes-empty"><h4>No tasks in this view</h4><p>Click "+ New Task" to plan your next milestone.</p></div>`;
      return;
    }

    container.innerHTML = list
      .map((t) => {
        const done = t.status === 'Completed';
        return `
        <article class="task-card ${done ? 'is-done' : ''}">
          <div class="task-left">
            <input type="checkbox" class="task-check" data-task-toggle="${escapeHtml(t._id)}" ${done ? 'checked' : ''} aria-label="Toggle complete" />
            <div>
              <h4>${escapeHtml(t.title)}</h4>
              ${t.description ? `<p>${escapeHtml(t.description)}</p>` : ''}
              <div class="task-meta">
                <span class="prio-badge prio-${escapeHtml((t.priority || 'Medium').toLowerCase())}">${escapeHtml(t.priority || 'Medium')}</span>
                <span>${escapeHtml(formatDate(t.dueDate))}</span>
                <span>${escapeHtml(t.category?.name || 'General')}</span>
              </div>
            </div>
          </div>
          <div class="note-card-actions">
            <button type="button" class="icon-chip" data-task-edit="${escapeHtml(t._id)}" title="Edit">✎</button>
            <button type="button" class="icon-chip danger" data-task-del="${escapeHtml(t._id)}" title="Delete">🗑</button>
          </div>
        </article>`;
      })
      .join('');

    container.querySelectorAll('[data-task-toggle]').forEach((cb) => {
      cb.addEventListener('change', async () => {
        try {
          await CrushItAPI.updateTask(cb.dataset.taskToggle, {
            status: cb.checked ? 'Completed' : 'Pending',
          });
          this.showToast(cb.checked ? 'Task completed!' : 'Task reopened');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });

    container.querySelectorAll('[data-task-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const task = this.state.tasks.find((x) => x._id === btn.dataset.taskEdit);
        if (task) this.openTaskModal(task);
      });
    });

    container.querySelectorAll('[data-task-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await CrushItAPI.deleteTask(btn.dataset.taskDel);
          this.showToast('Task deleted');
          await this.loadAll();
        } catch (err) {
          this.showToast(err.message, true);
        }
      });
    });
  }

  openTaskModal(task = null) {
    const backdrop = document.getElementById('modal-backdrop');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!backdrop || !titleEl || !bodyEl) return;

    titleEl.textContent = task ? 'Edit Task' : 'Create Task';
    const currentCat = task?.category?._id || task?.category || '';
    const dueVal = task?.dueDate ? toDateKey(task.dueDate) : '';

    bodyEl.innerHTML = `
      <form id="task-editor-form" class="qa-form">
        <label>Task Title
          <input name="title" required maxlength="160" value="${escapeHtml(task?.title || '')}" placeholder="What needs to get done?" />
        </label>
        <label>Description
          <textarea name="description" rows="2" placeholder="Optional details...">${escapeHtml(task?.description || '')}</textarea>
        </label>
        <div class="qa-row">
          <label>Priority
            <select name="priority">
              <option value="High" ${task?.priority === 'High' ? 'selected' : ''}>High</option>
              <option value="Medium" ${!task || task?.priority === 'Medium' ? 'selected' : ''}>Medium</option>
              <option value="Low" ${task?.priority === 'Low' ? 'selected' : ''}>Low</option>
            </select>
          </label>
          <label>Status
            <select name="status">
              <option value="Pending" ${!task || task?.status === 'Pending' ? 'selected' : ''}>Pending</option>
              <option value="In Progress" ${task?.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
              <option value="Completed" ${task?.status === 'Completed' ? 'selected' : ''}>Completed</option>
            </select>
          </label>
        </div>
        <div class="qa-row">
          <label>Due Date
            <input type="date" name="dueDate" value="${escapeHtml(dueVal)}" />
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
        <button type="submit" class="primary-btn">${task ? 'Update Task' : 'Create Task'}</button>
      </form>
    `;

    document.getElementById('task-editor-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        title: fd.get('title'),
        description: fd.get('description'),
        priority: fd.get('priority'),
        status: fd.get('status'),
        dueDate: fd.get('dueDate') || null,
        category: fd.get('category') || null,
      };
      try {
        if (task) {
          await CrushItAPI.updateTask(task._id, payload);
          this.showToast('Task updated');
        } else {
          await CrushItAPI.createTask(payload);
          this.showToast('Task created');
        }
        backdrop.classList.remove('open');
        await this.loadAll();
      } catch (err) {
        this.showToast(err.message, true);
      }
    });

    backdrop.classList.add('open');
  }
}
