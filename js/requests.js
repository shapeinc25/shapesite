document.querySelectorAll('.request-form').forEach((form) => {
  const button = form.querySelector('button[type="submit"]');
  const sent = form.querySelector('[data-result="sent"]');
  const error = form.querySelector('[data-result="error"]');

  let requestId;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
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
      if (!response.ok || !(await response.json()).ok) throw new Error('Form submission failed');
      form.reset();
      requestId = undefined;
      sent.hidden = false;
    } catch {
      error.hidden = false;
    } finally {
      button.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
});
