const deletionForm = document.forms.namedItem('shape-account-deletion');
if (deletionForm && location.hash.startsWith('#proof=')) {
  const proof = new URLSearchParams(location.hash.slice(1)).get('proof');
  history.replaceState(null, '', location.pathname + location.search);
  deletionForm.querySelector('[data-game-handoff]').hidden = false;
  deletionForm.previousElementSibling.hidden = true;
  for (const field of ['email', 'platform', 'player-tag', 'message']) {
    const input = deletionForm.elements.namedItem(field);
    input.closest('label').hidden = true;
    input.disabled = true;
  }
  if (/^[A-Za-z0-9]{20,40}\.\d{13}\.[a-f0-9]{32}\.[A-Za-z0-9_-]{43}$/.test(proof ?? '')) {
    deletionForm.elements.namedItem('account-proof').value = proof;
  } else {
    deletionForm.querySelector('[data-result="expired"]').hidden = false;
    deletionForm.querySelector('button[type="submit"]').disabled = true;
  }
}

document.querySelectorAll('.request-form').forEach((form) => {
  const button = form.querySelector('button[type="submit"]');
  const sent = form.querySelector('[data-result="sent"]');
  const error = form.querySelector('[data-result="error"]');
  const minField = form.querySelector('textarea[data-min]');
  const minLength = minField ? Number(minField.dataset.min) : 0;
  const counter = form.querySelector('[data-count]');
  const hint = counter?.closest('.field-hint');
  let requestId, completed = false, busy = false;
  const emailField = form.querySelector('input[name="email"]');
  const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
  const isReady = () => form.checkValidity() && emailPattern.test(emailField.value.trim()) && (!minField || minField.value.trim().length >= minLength);
  function refresh() {
    if (!minField) return;
    const length = minField.value.trim().length;
    counter.textContent = length;
    hint.classList.toggle('is-short', length > 0 && length < minLength);
    const emailValue = emailField.value.trim();
    const emailHint = form.querySelector('[data-email-hint]');
    if (emailHint) emailHint.hidden = !emailValue || emailPattern.test(emailValue);
    button.disabled = busy || completed || !isReady();
  }
  if (minField) {
    form.addEventListener('input', refresh);
    form.addEventListener('change', refresh);
    form.addEventListener('reset', () => setTimeout(refresh));
    refresh();
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled || busy || (minField && !isReady())) return;
    busy = true;
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    sent.hidden = true;
    error.hidden = true;
    try {
      requestId ??= crypto.randomUUID();
      const response = await fetch(form.action, {
        method: 'POST',
        body: new URLSearchParams(new FormData(form)),
        headers: { Accept: 'application/json', 'X-Request-ID': requestId },
        signal: AbortSignal.timeout(20000)
      });
      if (form === deletionForm && form.elements.namedItem('account-proof').value) {
        if (response.status === 403) {
          completed = true;
          form.querySelector('[data-result="expired"]').hidden = false;
          return;
        }
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error();
        if (data.state === 'scheduled' && Number.isSafeInteger(data.dueMs)) {
          const note = form.querySelector('[data-result="scheduled"]');
          note.textContent = note.textContent.replace('{date}', new Date(data.dueMs).toLocaleString(document.documentElement.lang));
          note.hidden = false;
        } else if (data.state === 'processing') {
          form.querySelector('[data-result="processing"]').hidden = false;
        } else throw new Error();
        completed = true;
        form.elements.namedItem('account-proof').value = '';
        form.elements.namedItem('confirm').closest('label').hidden = true;
        form.querySelector('[data-game-handoff]').hidden = true;
        button.hidden = true;
        return;
      }
      if (!response.ok || !(await response.json()).ok) throw new Error('Form submission failed');
      form.reset();
      requestId = undefined;
      sent.hidden = false;
    } catch {
      error.hidden = false;
    } finally {
      busy = false;
      if (minField) refresh();
      else button.disabled = completed;
      form.removeAttribute('aria-busy');
    }
  });
});
