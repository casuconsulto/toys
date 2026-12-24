// page chrome only. the shell itself is the font; nothing here
// interprets commands. these helpers just type the awkward bits.
const shell = document.getElementById('shell');
const enterHelper = document.getElementById('enter-helper');
const initial = shell.value;

function focusEnd() {
  shell.focus();
  shell.setSelectionRange(shell.value.length, shell.value.length);
}

function insertAtCursor(text) {
  const start = shell.selectionStart ?? shell.value.length;
  const end = shell.selectionEnd ?? shell.value.length;
  shell.setRangeText(text, start, end, 'end');
  shell.dispatchEvent(new Event('input', { bubbles: true }));
}

shell.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && enterHelper.checked) {
    e.preventDefault();
    insertAtCursor(' \\ $ ');
  }
});

shell.addEventListener('paste', (e) => {
  if (!enterHelper.checked) return;
  const text = e.clipboardData?.getData('text') ?? '';
  if (!text.includes('\n')) return;
  e.preventDefault();
  insertAtCursor(text.replace(/\r?\n/g, ' \\ $ '));
});

document.querySelectorAll('[data-cmd]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cmd = btn.dataset.cmd;
    const v = shell.value;
    if (v.endsWith('$ ')) shell.value = v + cmd + ' \\ $ ';
    else if (v.trimEnd().endsWith('\\')) shell.value = v.trimEnd() + ' $ ' + cmd + ' \\ $ ';
    else if (v.trim() === '') shell.value = '$ ' + cmd + ' \\ $ ';
    else shell.value = v + ' \\ $ ' + cmd + ' \\ $ ';
    focusEnd();
  });
});

document.getElementById('reset').addEventListener('click', () => {
  shell.value = initial;
  focusEnd();
});

document.getElementById('copy').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  try {
    await navigator.clipboard.writeText(shell.value);
    btn.textContent = 'copied ✓';
  } catch {
    shell.select();
    btn.textContent = 'selected — copy it';
  }
  setTimeout(() => { btn.textContent = 'copy session'; }, 1600);
});
