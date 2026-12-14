const deletionForm = document.forms.namedItem('shape-account-deletion');
if (deletionForm && location.hash.startsWith('#proof=')) {
  const proof = new URLSearchParams(location.hash.slice(1)).get('proof');
  history.replaceState(null, '', location.pathname + location.search);
  if (/^[A-Za-z0-9]{20,40}\.\d{13}\.[a-f0-9]{32}\.[A-Za-z0-9_-]{43}$/.test(proof ?? '')) {
    deletionForm.elements.namedItem('account-proof').value = proof;
    deletionForm.elements.namedItem('player-tag').closest('label').hidden = true;
    deletionForm.querySelector('[data-game-handoff]').hidden = false;
  }
}

document.querySelectorAll('.request-form').forEach((form) => {
  const button = form.querySelector('button[type="submit"]');
  const sent = form.querySelector('[data-result="sent"]');
  const error = form.querySelector('[data-result="error"]');
  const minField = form.querySelector('textarea[data-min]');
  const emailField = form.querySelector('input[name="email"]');
  const minLength = minField ? Number(minField.dataset.min) : 0;
  const counter = form.querySelector('[data-count]');
  const hint = counter?.closest('.field-hint');
  let busy = false;
  let requestId;
  const isReady = () => form.checkValidity() && (!minField || minField.value.trim().length >= minLength);
  function refresh() {
    if (minField) {
      const length = minField.value.trim().length;
      counter.textContent = length;
      hint.classList.toggle('is-short', length > 0 && length < minLength);
    }
    button.disabled = busy || !isReady();
  }
  form.addEventListener('input', refresh);
  form.addEventListener('reset', () => setTimeout(refresh));
  refresh();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !isReady()) return;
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
      if (response.status === 403 && form === deletionForm && form.elements.namedItem('account-proof').value) {
        form.elements.namedItem('account-proof').value = '';
        form.elements.namedItem('player-tag').closest('label').hidden = false;
        form.querySelector('[data-game-handoff]').hidden = true;
      }
      if (!response.ok || !(await response.json()).ok) throw new Error('Form submission failed');
      form.reset();
      requestId = undefined;
      sent.hidden = false;
    } catch {
      error.hidden = false;
    } finally {
      busy = false;
      refresh();
      form.removeAttribute('aria-busy');
    }
  });
});
