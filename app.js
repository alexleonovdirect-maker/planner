'use strict';

const STORE_KEY = 'planner.tasks';
const LONG_PRESS_MS = 350;   // сколько держать палец, чтобы «поднять» дело
const MOVE_TOLERANCE = 8;    // сдвиг пальца до срабатывания, после которого это прокрутка, а не зажатие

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
  // Невыполненные сверху, выполненные — внизу (внутри групп порядок сохраняется).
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

// ---------- Нажатия: отметить, удалить, начать редактирование ----------

list.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (btn) {
    const id = btn.closest('.item').dataset.id;
    if (btn.dataset.action === 'toggle') {
      tasks = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    } else if (btn.dataset.action === 'delete') {
      tasks = tasks.filter((t) => t.id !== id);
    }
    save(); render();
    return;
  }
  const title = e.target.closest('.title');
  if (title && !title.isContentEditable) startEditing(title, e.clientX, e.clientY);
});

// ---------- Редактирование текста ----------
// Текст становится редактируемым только по нажатию, иначе долгое нажатие
// на телефоне выделяло бы слова вместо того, чтобы перетаскивать дело.

function startEditing(title, x, y) {
  title.contentEditable = 'plaintext-only';
  if (title.contentEditable !== 'plaintext-only') title.contentEditable = 'true';
  title.focus();
  // Курсор — туда, куда нажали.
  const range = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
  const sel = window.getSelection();
  if (range && title.contains(range.startContainer)) {
    sel.removeAllRanges();
    sel.addRange(range);
  } else {
    sel.selectAllChildren(title);
    sel.collapseToEnd();
  }
}

// Enter или уход с поля сохраняет, Esc отменяет.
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

// Список при сохранении не перерисовываем, чтобы не потерять нажатие на другую кнопку.
list.addEventListener('focusout', (e) => {
  if (!e.target.classList.contains('title')) return;
  e.target.contentEditable = 'false';
  const t = tasks.find((x) => x.id === e.target.closest('.item').dataset.id);
  if (!t) return;
  const text = e.target.textContent.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (text && text !== t.title) {
    t.title = text;
    save();
  }
  // Пустой текст не сохраняем — возвращаем прежний; удалять дело можно крестиком.
  e.target.textContent = t.title;
});

// ---------- Перетаскивание долгим нажатием ----------

let press = null;        // { item, pointerId, startX, startY, timer }
let drag = null;         // { item, grabOffset, y }
let suppressClick = false;

list.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || drag) return;
  const item = e.target.closest('.item');
  if (!item || e.target.closest('[contenteditable="true"], [contenteditable="plaintext-only"]')) return;
  press = {
    item,
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    timer: setTimeout(() => startDrag(e.clientY), LONG_PRESS_MS),
  };
});

function cancelPress() {
  if (press) clearTimeout(press.timer);
  press = null;
}

function startDrag(y) {
  const { item, pointerId } = press;
  press = null;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const rect = item.getBoundingClientRect();
  drag = { item, grabOffset: y - rect.top, y };
  item.classList.add('dragging');
  list.classList.add('sorting');
  try { item.setPointerCapture(pointerId); } catch (err) {}
  if (navigator.vibrate) navigator.vibrate(10);
  window.getSelection().removeAllRanges();
}

function moveDrag(y) {
  drag.y = y;
  const { item } = drag;

  // Меняем место в списке, когда палец пересёк середину соседа.
  let prev = item.previousElementSibling;
  while (prev && y < midY(prev)) {
    list.insertBefore(item, prev);
    prev = item.previousElementSibling;
  }
  let next = item.nextElementSibling;
  while (next && y > midY(next)) {
    list.insertBefore(item, next.nextElementSibling);
    next = item.nextElementSibling;
  }

  // Держим поднятое дело под пальцем.
  item.style.transform = '';
  const natural = item.getBoundingClientRect().top;
  item.style.transform = `translateY(${y - drag.grabOffset - natural}px)`;

  // Прокрутка, если тащим к краю экрана.
  const edge = 70;
  if (y < edge) window.scrollBy(0, -8);
  else if (y > window.innerHeight - edge - 90) window.scrollBy(0, 8);
}

function midY(el) {
  const r = el.getBoundingClientRect();
  return r.top + r.height / 2;
}

function endDrag() {
  const { item } = drag;
  drag = null;
  item.classList.remove('dragging');
  list.classList.remove('sorting');
  item.style.transform = '';
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 0);

  const order = [...list.children].map((li) => li.dataset.id);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  tasks = order.map((id) => byId.get(id)).filter(Boolean);
  save(); render();
}

window.addEventListener('pointermove', (e) => {
  if (drag) {
    e.preventDefault();
    moveDrag(e.clientY);
  } else if (press && e.pointerId === press.pointerId) {
    if (Math.hypot(e.clientX - press.startX, e.clientY - press.startY) > MOVE_TOLERANCE) cancelPress();
  }
}, { passive: false });

window.addEventListener('pointerup', () => {
  if (drag) endDrag();
  else cancelPress();
});
window.addEventListener('pointercancel', () => {
  if (drag) endDrag();
  else cancelPress();
});

// Пока дело поднято, страница не прокручивается пальцем.
document.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
// После перетаскивания не срабатывает случайное нажатие (отметка, удаление, редактирование).
list.addEventListener('click', (e) => {
  if (suppressClick) { e.stopPropagation(); e.preventDefault(); }
}, true);
// Без контекстного меню при долгом нажатии.
list.addEventListener('contextmenu', (e) => { if (press || drag) e.preventDefault(); });

render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
