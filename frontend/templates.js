import { initialTemplates } from './demo-data.js';
import { bindPopup, byId, confirmAction, dismissOnBackdrop } from './ui.js';

const storageKey = 'neuromed.demo.templates.v2';
const legacyStorageKey = 'neuromed.demo.templates.v1';
const noDiscipline = 'without-discipline';
const topicPlaceholder = '[тема]';
const templateIcons = new Set(['spark', 'layers', 'list', 'book']);

function parseTemplates(saved) {
  try {
    const items = JSON.parse(saved);
    if (Array.isArray(items)) {
      return items.filter((item) => typeof item?.id === 'string'
        && typeof item.title === 'string' && typeof item.prompt === 'string');
    }
  } catch {
    // An unreadable collection stays empty until the next edit.
  }
  return [];
}

function readTemplates() {
  const current = localStorage.getItem(storageKey);
  if (current !== null) return parseTemplates(current);
  const legacy = localStorage.getItem(legacyStorageKey);
  const defaults = initialTemplates();
  if (legacy === null) return defaults;
  const saved = parseTemplates(legacy);
  return [...saved, ...defaults.filter(({ id, discipline }) => discipline && !saved.some((template) => template.id === id))];
}

function disciplineLabel(template) {
  return typeof template.discipline === 'string' ? template.discipline.trim() : '';
}

function disciplineKey(template) {
  const label = disciplineLabel(template);
  return label ? `subject:${label.toLocaleLowerCase('ru')}` : noDiscipline;
}

function disciplineOptions(items) {
  const labels = new Map();
  for (const template of items) {
    const label = disciplineLabel(template);
    const key = disciplineKey(template);
    if (label && !labels.has(key)) labels.set(key, label);
  }
  return [...labels].sort((a, b) => a[1].localeCompare(b[1], 'ru'));
}

function templatePreview(template) {
  return template.prompt.replace(/^Дисциплина:[^\r\n]*\r?\n/i, '')
    .replace(/\s+Тема:\s*\[тема\]\s*$/i, '').replace(/\s+/g, ' ').trim();
}

function saveTemplates(items) {
  localStorage.setItem(storageKey, JSON.stringify(items));
}

export function initTemplates(composer, question) {
  let templates = initialTemplates();
  let editing = null;
  let editorTrigger = null;
  const trigger = byId('help-trigger');
  const popup = byId('help-popup');
  const options = byId('help-options');
  const filter = byId('discipline-filter');
  composer.append(popup);
  const phoneLayout = matchMedia('(max-width: 540px)');
  const mobileLayout = matchMedia('(max-width: 900px)');
  const help = bindPopup(popup, () => ({
    anchor: composer,
    preferAbove: phoneLayout.matches,
    centered: mobileLayout.matches && (window.visualViewport?.height ?? window.innerHeight) <= 500,
    scrollBody: options,
  }));
  const dialog = byId('templates-dialog');
  const heading = byId('templates-heading');
  const listView = byId('template-list-view');
  const list = byId('template-list');
  const add = byId('add-template');
  const editor = byId('template-editor');
  const title = byId('template-title');
  const discipline = byId('template-discipline');
  const disciplineSuggestions = byId('template-disciplines');
  const prompt = byId('template-prompt');
  const error = byId('template-error');
  const requiredFields = [
    { field: title, feedback: byId('template-title-error'), message: 'Введите название.' },
    { field: prompt, feedback: byId('template-prompt-error'), message: 'Введите текст запроса.' },
  ];

  function setFieldError({ field, feedback }, message) {
    if (message) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
    feedback.textContent = message;
  }

  try {
    templates = readTemplates();
    if (localStorage.getItem(storageKey) === null) saveTemplates(templates);
  } catch {
    // Built-in templates are usable even when browser storage is unavailable.
  }

  async function applyTemplate(template) {
    help.close();
    if (question.value.trim()) {
      const accepted = await confirmAction('Заменить черновик?', `В поле уже есть текст. Подставить шаблон «${template.title}» вместо него?`, 'Заменить');
      if (!accepted) {
        question.focus({ preventScroll: true });
        return;
      }
    }
    question.value = template.prompt;
    question.dispatchEvent(new Event('input', { bubbles: true }));
    question.focus({ preventScroll: true });
    const topic = question.value.indexOf(topicPlaceholder);
    if (topic >= 0) question.setSelectionRange(topic, topic + topicPlaceholder.length);
    else question.setSelectionRange(question.value.length, question.value.length);
  }

  function renderOptions() {
    const filtered = templates.filter((template) => !filter.value || disciplineKey(template) === filter.value);
    byId('help-empty').hidden = filtered.length !== 0;
    options.replaceChildren(...filtered.map((template) => {
      const button = byId('help-option-template').content.firstElementChild.cloneNode(true);
      button.querySelector('use').setAttribute('href', `#${templateIcons.has(template.icon) ? template.icon : 'list'}`);
      button.querySelector('strong').textContent = template.title;
      const preview = templatePreview(template);
      button.querySelector('small').textContent = preview.length > 78 ? `${preview.slice(0, 77).trimEnd()}…` : preview;
      button.addEventListener('click', () => applyTemplate(template));
      return button;
    }));
    options.scrollTop = 0;
  }

  function renderLists() {
    const previousFilter = filter.value;
    const groups = disciplineOptions(templates);
    filter.replaceChildren(new Option('Все дисциплины', ''), ...groups.map(([key, label]) => new Option(label, key)));
    if (templates.some((template) => !disciplineLabel(template))) filter.add(new Option('Без дисциплины', noDiscipline));
    filter.value = [...filter.options].some(({ value }) => value === previousFilter) ? previousFilter : '';
    filter.disabled = filter.options.length === 1;
    const suggestedGroups = disciplineOptions([...initialTemplates(), ...templates]);
    disciplineSuggestions.replaceChildren(...suggestedGroups.map(([, label]) => new Option(label, label)));
    byId('quick-create-template').hidden = templates.length !== 0;
    byId('template-empty').hidden = templates.length !== 0;
    renderOptions();

    list.replaceChildren(...templates.map((template, index) => {
      const row = byId('template-row-template').content.firstElementChild.cloneNode(true);
      row.querySelector('strong').textContent = template.title;
      const label = disciplineLabel(template);
      const preview = templatePreview(template);
      row.querySelector('.template-summary span').textContent = label ? `${label} · ${preview}` : preview;
      const edit = row.querySelector('.edit-template');
      edit.setAttribute('aria-label', `Редактировать шаблон «${template.title}»`);
      edit.addEventListener('click', () => showEditor(template, edit));
      const remove = row.querySelector('.delete-template');
      remove.setAttribute('aria-label', `Удалить шаблон «${template.title}»`);
      remove.addEventListener('click', () => {
        try {
          const remaining = readTemplates().filter(({ id }) => id !== template.id);
          saveTemplates(remaining);
          templates = remaining;
        } catch {
          error.textContent = 'Не удалось удалить шаблон. Повторите попытку.';
          return;
        }
        error.textContent = '';
        renderLists();
        const next = list.children[Math.min(index, templates.length - 1)]?.querySelector('.delete-template');
        (next ?? add).focus();
      });
      return row;
    }));
  }

  function showList(focusTarget = add) {
    editing = null;
    error.textContent = '';
    heading.textContent = 'Управление шаблонами';
    editor.hidden = true;
    listView.hidden = false;
    if (dialog.open) focusTarget.focus();
  }

  function showEditor(template, invoker = add) {
    editing = template;
    error.textContent = '';
    editorTrigger = invoker;
    heading.textContent = template ? 'Редактирование шаблона' : 'Новый шаблон';
    listView.hidden = true;
    editor.hidden = false;
    title.value = template?.title ?? '';
    discipline.value = template ? disciplineLabel(template) : '';
    prompt.value = template?.prompt ?? '';
    for (const requiredField of requiredFields) setFieldError(requiredField, '');
    title.focus();
  }

  function openManager(create = false) {
    help.close();
    showList();
    dialog.showModal();
    if (create) showEditor(null);
    else add.focus();
  }

  trigger.addEventListener('click', (event) => {
    event.preventDefault();
    if (!popup.matches(':popover-open')) {
      try {
        templates = readTemplates();
        renderLists();
      } catch {
        // Leave the last readable list available for insertion.
      }
    }
    help.toggle(trigger);
  });
  byId('close-help').addEventListener('click', () => {
    help.close();
    trigger.focus({ preventScroll: true });
  });
  filter.addEventListener('change', () => {
    renderOptions();
    help.reposition();
  });
  byId('manage-templates').addEventListener('click', () => openManager());
  byId('quick-create-template').addEventListener('click', () => openManager(true));
  add.addEventListener('click', () => showEditor(null));
  byId('cancel-template').addEventListener('click', () => showList(editorTrigger));
  byId('close-templates').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => trigger.focus({ preventScroll: true }));
  dialog.addEventListener('cancel', (event) => {
    if (!editor.hidden) {
      event.preventDefault();
      showList(editorTrigger);
    }
  });
  for (const requiredField of requiredFields) {
    requiredField.field.addEventListener('input', () => setFieldError(requiredField, ''));
  }
  editor.addEventListener('submit', (event) => {
    event.preventDefault();
    error.textContent = '';
    let firstInvalid;
    for (const requiredField of requiredFields) {
      const fieldInvalid = !requiredField.field.value.trim();
      setFieldError(requiredField, fieldInvalid ? requiredField.message : '');
      if (fieldInvalid) firstInvalid ??= requiredField.field;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const titleText = title.value.trim();
    const promptText = prompt.value.trim();

    const saved = {
      ...editing, id: editing?.id ?? crypto.randomUUID(), title: titleText,
      discipline: discipline.value.trim(), prompt: promptText,
    };
    try {
      const current = readTemplates();
      if (editing && JSON.stringify(current.find(({ id }) => id === editing.id)) !== JSON.stringify(editing)) {
        error.textContent = 'Шаблон изменился в другой вкладке. Скопируйте текст и откройте список заново.';
        return;
      }
      const next = editing ? current.map((template) => template.id === saved.id ? saved : template) : [...current, saved];
      saveTemplates(next);
      templates = next;
    } catch {
      error.textContent = 'Не удалось сохранить шаблон. Повторите попытку.';
      return;
    }
    renderLists();
    const index = templates.indexOf(saved);
    showList(list.children[index]?.querySelector('.edit-template') ?? add);
  });
  dismissOnBackdrop(dialog);
  renderLists();
  return help.close;
}
