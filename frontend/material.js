import { materials } from './demo-data.js';

const params = new URLSearchParams(location.search);
const topic = params.get('topic');
const chat = params.get('chat');
if (chat) {
  const link = document.getElementById('return-to-chat');
  const returnParams = new URLSearchParams({ chat });
  const answer = params.get('answer');
  if (answer !== null) returnParams.set('answer', answer);
  link.href = `./?${returnParams}`;
  link.textContent = 'Вернуться к диалогу';
}
if (Object.hasOwn(materials, topic)) {
  const { title, page, section, excerpt, context } = materials[topic];
  document.title = `${title} · Нейромед`;
  document.getElementById('material-title').textContent = title;
  document.getElementById('page-number').textContent = `Страница ${page}`;
  document.getElementById('section-title').textContent = section;
  document.getElementById('excerpt').textContent = excerpt;
  document.getElementById('context').textContent = context;
  const pageContent = document.getElementById('material-page');
  pageContent.id = `page-${page}`;
  pageContent.hidden = false;
}
