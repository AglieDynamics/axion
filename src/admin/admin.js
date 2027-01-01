import { normalizePaper } from '../../lib/papers.js';

const PUBLISHED = 'The website updates in a minute or two.';
const TEXT_FIELDS = [
  'doi', 'title', 'titleSentence', 'type', 'venue', 'date',
  'pages', 'summary', 'paperUrl', 'researchGateUrl',
];

const $ = (id) => document.getElementById(id);
const login = $('login');
const library = $('library');
const editor = $('editor');
const authors = $('authors');

/** The paper being edited, or null when adding a new one. */
let editing = null;

/** An error the API answered with; `field` names the input it is about, if any. */
class ApiError extends Error {
  constructor(status, { error, field } = {}) {
    super(error ?? 'Something went wrong. Please try again.');
    this.status = status;
    this.field = field;
  }
}

async function api(path, method = 'GET', body) {
  let response;
  try {
    response = await fetch(`/api/admin/${path}`, {
      method,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { error: 'We could not reach the server. Check your connection.' });
  }
  const data = await response.json().catch(() => undefined);
  if (!response.ok || !data) throw new ApiError(response.status, data);
  return data;
}

function show(view) {
  for (const each of [login, library, editor]) each.hidden = each !== view;
  $('signOut').hidden = view === login;
  window.scrollTo(0, 0);
}

function say(element, text, isError = false) {
  element.textContent = text;
  element.classList.toggle('err', isError);
}

/** Runs `task` with the button disabled, so a double click cannot submit twice. */
async function whileBusy(button, label, task) {
  const text = button.querySelector('span') ?? button;
  const idle = text.textContent;
  button.disabled = true;
  text.textContent = label;
  try {
    await task();
  } finally {
    button.disabled = false;
    text.textContent = idle;
  }
}

function showLibrary(papers, message = '') {
  $('list').replaceChildren(...papers.map(listItem));
  say($('libraryMsg'), message || (papers.length ? '' : 'No research yet.'));
  show(library);
}

function listItem(paper) {
  const item = document.createElement('li');
  const info = document.createElement('div');
  const title = document.createElement('h2');
  title.textContent = paper.title;
  const meta = document.createElement('p');
  const names = paper.authors.map(({ given, family }) => `${given} ${family}`).join(', ');
  meta.textContent = `${names} · ${paper.venue} · ${paper.date}`;
  info.append(title, meta);

  const edit = linkButton('Edit', () => openEditor(paper));
  const remove = linkButton('Remove', () => {
    // The first click only arms the button.
    if (remove.dataset.armed === undefined) {
      remove.dataset.armed = '';
      remove.textContent = 'Confirm remove';
      return;
    }
    whileBusy(remove, 'Removing…', async () => {
      try {
        const { papers } = await api('papers', 'DELETE', { doi: paper.doi });
        showLibrary(papers, `Removed. ${PUBLISHED}`);
      } catch (error) {
        handleError(error, $('libraryMsg'));
      }
    });
  });
  remove.addEventListener('blur', () => {
    if (remove.disabled) return;
    delete remove.dataset.armed;
    remove.textContent = 'Remove';
  });

  item.append(info, edit, remove);
  return item;
}

function linkButton(text, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'link';
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}

function addAuthor({ given = '', family = '' } = {}) {
  const row = $('authorRow').content.firstElementChild.cloneNode(true);
  row.querySelector('[data-part="given"]').value = given;
  row.querySelector('[data-part="family"]').value = family;
  row.querySelector('button').addEventListener('click', () => {
    row.remove();
    if (!authors.children.length) addAuthor();
  });
  authors.append(row);
  return row;
}

function openEditor(paper = null) {
  editing = paper;
  editor.reset();
  clearInvalid();
  say($('editorMsg'), '');
  $('editorTitle').textContent = paper ? 'Edit research' : 'Add research';
  for (const name of TEXT_FIELDS) editor.elements[name].value = paper?.[name] ?? '';
  if (paper?.titleSentence === paper?.title) editor.elements.titleSentence.value = '';
  editor.elements.tags.value = paper?.tags.join(', ') ?? '';
  authors.replaceChildren();
  for (const author of paper?.authors ?? [{}]) addAuthor(author);
  show(editor);
  $('editorTitle').focus();
}

function readEditor() {
  const paper = Object.fromEntries(
    TEXT_FIELDS.map((name) => [name, editor.elements[name].value]),
  );
  paper.tags = editor.elements.tags.value.split(',');
  paper.authors = [...authors.children].map((row) => ({
    given: row.querySelector('[data-part="given"]').value,
    family: row.querySelector('[data-part="family"]').value,
  }));
  // Keep the citation key stable once people may have cited with it.
  paper.bibkey = editing?.bibkey;
  return normalizePaper(paper);
}

function clearInvalid() {
  for (const input of editor.querySelectorAll('[aria-invalid]')) {
    input.removeAttribute('aria-invalid');
  }
}

function handleError(error, message) {
  if (error.status === 401) {
    // Keep what was typed: signing in again returns to the open form.
    say(login.querySelector('.msg'), 'Your session has ended. Sign in again.', true);
    login.dataset.resume = editor.hidden ? '' : 'editor';
    show(login);
    return;
  }
  say(message, error.message, true);
  const input =
    error.field === 'authors'
      ? [...authors.querySelectorAll('input')].find(({ value }) => !value.trim())
      : error.field && editor.elements[error.field];
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }
}

login.addEventListener('submit', (event) => {
  event.preventDefault();
  const message = login.querySelector('.msg');
  const password = login.elements.password;
  whileBusy(login.querySelector('.btn'), 'Signing in…', async () => {
    say(message, '');
    try {
      await api('session', 'POST', { password: password.value });
      password.value = '';
      if (login.dataset.resume === 'editor') {
        delete login.dataset.resume;
        show(editor);
        say($('editorMsg'), 'Signed in. Publish again to save.');
      } else {
        showLibrary((await api('papers')).papers);
      }
    } catch (error) {
      say(message, error.message, true);
    }
  });
});

editor.addEventListener('submit', (event) => {
  event.preventDefault();
  const message = $('editorMsg');
  clearInvalid();
  say(message, '');
  whileBusy(editor.querySelector('.btn'), 'Publishing…', async () => {
    try {
      const paper = readEditor();
      const { papers } = editing
        ? await api('papers', 'PUT', { doi: editing.doi, paper })
        : await api('papers', 'POST', { paper });
      showLibrary(papers, `Published. ${PUBLISHED}`);
    } catch (error) {
      handleError(error, message);
    }
  });
});

$('add').addEventListener('click', () => openEditor());
$('addAuthor').addEventListener('click', () => addAuthor().querySelector('input').focus());
$('cancel').addEventListener('click', () => show(library));
$('signOut').addEventListener('click', async () => {
  try {
    await api('session', 'DELETE');
    window.location.reload();
  } catch (error) {
    say(editor.hidden ? $('libraryMsg') : $('editorMsg'), error.message, true);
  }
});

try {
  showLibrary((await api('papers')).papers);
} catch (error) {
  if (error.status !== 401) say(login.querySelector('.msg'), error.message, true);
  show(login);
}
