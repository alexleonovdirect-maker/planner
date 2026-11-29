'use strict';

const STORE_KEY = 'planner.tasks';

const $ = (id) => document.getElementById(id);
const list = $('list');
const counter = $('counter');
const empty = $('empty');
const form = $('add-form');
const input = $('add-input');

function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch (e) { return []; }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(tasks)); } catch (e) {}
}

let tasks = load();

function plural(n) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'дело';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'дела';
  return 'дел';
}

function render() {
  // Невыполненные сверху, выполненные — внизу.
  const sorted = [...tasks.filter((t) => !t.done), ...tasks.filter((t) => t.done)];
  list.replaceChildren(...sorted.map((t) => {
    const li = document.createElement('li');
    li.className = 'item' + (t.done ? ' done' : '');
    li.dataset.id = t.id;

    const check = document.createElement('button');
    check.className = 'check';
    check.dataset.action = 'toggle';
    check.setAttribute('aria-label', t.done ? 'Вернуть в работу' : 'Отметить выполненным');
    check.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

    const body = document.createElement('div');
    body.className = 'body';
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = t.title;
    // Нажатие на текст ставит курсор — дело можно отредактировать.
    title.contentEditable = 'plaintext-only';
    if (title.contentEditable !== 'plaintext-only') title.contentEditable = 'true';
    title.spellcheck = false;
    title.setAttribute('enterkeyhint', 'done');
    title.setAttribute('role', 'textbox');
    title.setAttribute('aria-label', 'Текст дела');
    const del = document.createElement('button');
    del.className = 'delete';
    del.dataset.action = 'delete';
    del.setAttribute('aria-label', 'Удалить');
    del.textContent = '×';
    body.append(title, del);

    li.append(check, body);
    return li;
  }));

  const left = tasks.filter((t) => !t.done).length;
  counter.textContent = tasks.length ? `осталось ${left} ${plural(left)}` : '';
  empty.hidden = tasks.length > 0;
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  tasks.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title, done: false, createdAt: Date.now() });
  input.value = '';
  save(); render();
});

list.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = btn.closest('.item').dataset.id;
  if (btn.dataset.action === 'toggle') {
    tasks = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
  } else if (btn.dataset.action === 'delete') {
    tasks = tasks.filter((t) => t.id !== id);
  }
  save(); render();
});

// Редактирование: Enter или уход с поля сохраняет, Esc отменяет.
// Список при сохранении не перерисовываем, чтобы не потерять нажатие на другую кнопку.
list.addEventListener('keydown', (e) => {
  if (!e.target.classList.contains('title')) return;
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    e.target.blur();
  } else if (e.key === 'Escape') {
    const t = tasks.find((x) => x.id === e.target.closest('.item').dataset.id);
    if (t) e.target.textContent = t.title;
    e.target.blur();
  }
});

list.addEventListener('focusout', (e) => {
  if (!e.target.classList.contains('title')) return;
  const id = e.target.closest('.item').dataset.id;
  const t = tasks.find((x) => x.id === id);
  if (!t) return;
  const text = e.target.textContent.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (text && text !== t.title) {
    t.title = text;
    save();
  }
  // Пустой текст не сохраняем — возвращаем прежний; удалять дело можно крестиком.
  e.target.textContent = t.title;
});

render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
