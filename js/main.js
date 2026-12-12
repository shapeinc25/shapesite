const header = document.getElementById('hdr');
const menuButton = document.getElementById('menuBtn');
const menu = document.getElementById('drop');
const languageButton = document.getElementById('langBtn');
const languageMenu = document.getElementById('langMenu');

function setMenu(open) {
  menu.classList.toggle('open', open);
  menuButton.setAttribute('aria-expanded', open);
  menuButton.setAttribute('aria-label', open ? menuButton.dataset.close : menuButton.dataset.open);
}

function setLanguageMenu(open) {
  languageMenu.hidden = !open;
  languageButton.setAttribute('aria-expanded', open);
}

menuButton.addEventListener('click', () => {
  setLanguageMenu(false);
  setMenu(!menu.classList.contains('open'));
});
languageButton.addEventListener('click', () => {
  setMenu(false);
  setLanguageMenu(languageMenu.hidden);
});
menu.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('click', (event) => {
  if (header.contains(event.target)) return;
  setMenu(false);
  setLanguageMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!languageMenu.hidden) {
    setLanguageMenu(false);
    languageButton.focus();
  } else if (menu.classList.contains('open')) {
    setMenu(false);
    menuButton.focus();
  }
});
matchMedia('(min-width: 961px)').addEventListener('change', (event) => {
  if (event.matches) setMenu(false);
});

const floatingBadges = document.getElementById('floatDl');
if (floatingBadges) {
  const about = document.getElementById('about');
  const finalDownload = document.getElementById('final');
  let frame = 0;
  let visible = false;

  function updateFloatingBadges() {
    frame = 0;
    const height = window.innerHeight;
    const show = about.getBoundingClientRect().top < height * .85 && finalDownload.getBoundingClientRect().top >= height;
    if (show === visible) return;
    visible = show;
    floatingBadges.classList.toggle('show', show);
    floatingBadges.inert = !show;
  }

  function scheduleBadgeUpdate() {
    if (!frame) frame = requestAnimationFrame(updateFloatingBadges);
  }
  window.addEventListener('scroll', scheduleBadgeUpdate, { passive: true });
  window.addEventListener('resize', scheduleBadgeUpdate);
  window.addEventListener('pageshow', scheduleBadgeUpdate);
  scheduleBadgeUpdate();

  function resolveLegacyLink() {
    const route = location.hash.match(/^#\/(faqs|support|privacy|terms|delete-account)$/)?.[1];
    if (!route) return;
    const locale = document.documentElement.lang;
    const localized = locale !== 'en' && !['privacy', 'terms'].includes(route);
    location.replace((localized ? '/' + locale : '') + '/' + route);
  }
  window.addEventListener('hashchange', resolveLegacyLink);
  resolveLegacyLink();

  const limitedMotion = navigator.connection?.saveData ||
    matchMedia('(prefers-reduced-data: reduce)').matches ||
    (navigator.deviceMemory ?? Infinity) <= 2 ||
    (navigator.hardwareConcurrency ?? Infinity) <= 2;
  if (limitedMotion) {
    document.documentElement.classList.add('lightweight');
  } else if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const minimumVisible = .15;
    const motion = new IntersectionObserver((entries) => {
      for (const { target, intersectionRatio } of entries) {
        target.classList.toggle('motion-active', intersectionRatio >= minimumVisible);
      }
    }, { threshold: minimumVisible });
    document.querySelectorAll('[data-motion]').forEach((group) => motion.observe(group));
  }
}
