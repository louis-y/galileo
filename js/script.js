const siteRoot = new URL('../', document.currentScript.src);

// Keep relative links and media tied to the page that supplied their markup.
function resolvePageUrls(root, pageUrl) {
  for (const element of root.querySelectorAll('[href], [src], [poster]')) {
    for (const attribute of ['href', 'src', 'poster']) {
      const value = element.getAttribute(attribute)?.trim();
      if (!value || value.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(value)) continue;
      element.setAttribute(attribute, new URL(value, pageUrl).href);
    }
  }
}

resolvePageUrls(document, location.href);

const panel = document.querySelector('#contact-panel');
const contactToggle = document.querySelector('#contact-toggle');
let closeTimer;
function openContact(event) {
  panel.classList.toggle('pointer-open', Boolean(event && event.detail > 0));
  clearTimeout(closeTimer);
  if (!panel.open) panel.showModal();
  // Commit the offscreen position before starting the slide.
  panel.getBoundingClientRect();
  panel.classList.add('is-open');
  contactToggle.setAttribute('aria-expanded', 'true');
}
function closeContact() {
  panel.classList.remove('is-open');
  contactToggle.setAttribute('aria-expanded', 'false');
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => panel.close(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700);
}
contactToggle.addEventListener('click', openContact);
panel.querySelector('.contact-close').addEventListener('click', closeContact);
panel.addEventListener('keydown', () => panel.classList.remove('pointer-open'));
panel.addEventListener('cancel', (event) => { event.preventDefault(); closeContact(); });
panel.addEventListener('click', (event) => {
  if (event.target === panel && event.clientX < panel.getBoundingClientRect().left) closeContact();
});
panel.addEventListener('close', () => {
  panel.classList.remove('is-open');
  contactToggle.setAttribute('aria-expanded', 'false');
  contactToggle.focus();
});
function updateTime() {
  const now = new Date();
  const clock = document.querySelector('#local-time');
  clock.dateTime = now.toISOString();
  clock.textContent = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Vancouver', hour: '2-digit', minute: '2-digit',
    hour12: false, timeZoneName: 'short'
  }).format(now);
}
updateTime();
setInterval(updateTime, 60000);
const audio = document.querySelector('#site-audio');
const soundToggle = document.querySelector('.sound-toggle');
function updateSound() {
  soundToggle.setAttribute('aria-pressed', String(!audio.paused));
  soundToggle.classList.toggle('is-playing', !audio.paused);
  soundToggle.setAttribute('aria-label', audio.paused ? 'Play ambient audio' : 'Pause ambient audio');
}
soundToggle.addEventListener('click', async () => {
  if (!audio.paused) audio.pause();
  else {
    try { await audio.play(); }
    catch { soundToggle.setAttribute('aria-label', 'Audio unavailable. Try again'); }
  }
});
audio.addEventListener('play', updateSound);
audio.addEventListener('pause', updateSound);
// Read project order from the home list so adding/removing entries stays in sync.
async function initPage() {
  const ocean = document.querySelector('.error-bg-video');
  if (document.body.classList.contains('error-page')) ocean.play().catch(() => {});
  else ocean.pause();
  const nextProject = document.querySelector('#next-project');
  if (nextProject) {
    let projectCount = 7;
    try {
      const home = await fetchPage(siteRoot);
      projectCount = home.querySelectorAll('.project-list .project-link').length || projectCount;
    } catch { /* Keep navigation usable if the home request fails. */ }
    if (nextProject !== document.querySelector('#next-project')) return;
    const requested = Number(new URLSearchParams(location.search).get('project'));
    const current = Number.isInteger(requested) && requested >= 1 && requested <= projectCount ? requested : 1;
    const previousProject = document.querySelector('#previous-project');
    previousProject.hidden = current === 1;
    nextProject.hidden = current === projectCount;
    if (current > 1) {
      previousProject.href = new URL(`projects/?project=${current - 1}`, siteRoot).href;
      document.querySelector('#previous-project-label').textContent = `Project ${String(current - 1).padStart(2, '0')}`;
    }
    if (current < projectCount) {
      nextProject.href = new URL(`projects/?project=${current + 1}`, siteRoot).href;
      document.querySelector('#next-project-label').textContent = `Project ${String(current + 1).padStart(2, '0')}`;
    }
  }
}
initPage();

// Restore playback position and preference across the template's pages.
try {
  const savedTime = Number(sessionStorage.getItem('portfolio-audio-time'));
  if (savedTime > 0) audio.addEventListener('loadedmetadata', () => { audio.currentTime = savedTime; }, { once: true });
  if (sessionStorage.getItem('portfolio-audio-enabled') === 'true') audio.play().catch(() => {});
} catch { /* Storage can be disabled by the browser. */ }
function saveAudio() {
  try {
    sessionStorage.setItem('portfolio-audio-time', String(audio.currentTime));
    sessionStorage.setItem('portfolio-audio-enabled', String(!audio.paused));
  } catch { /* Playback still works without storage. */ }
}
audio.addEventListener('play', saveAudio);
audio.addEventListener('pause', saveAudio);
window.addEventListener('pagehide', saveAudio);
const sky = document.querySelector('.site-bg-video');
if (sky) {
  sky.muted = true;
  const showSky = () => document.body.classList.add('sky-ready');
  if (sky.readyState >= 2) showSky();
  else sky.addEventListener('loadeddata', showSky, { once: true });
  sky.play().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sky.pause();
    else sky.play().catch(() => {});
  });
}

// Keep the video, audio, header, drawer and footer mounted across internal visits.
async function fetchPage(url) {
  // Read the current file on each visit so manual edits appear immediately.
  const response = await fetch(url.href, { cache: 'no-store' });
  if (!response.ok) throw new Error('Page unavailable');
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  const main = doc.querySelector('main');
  if (!main) throw new Error('Missing page content');
  resolvePageUrls(main, response.url || url.href);
  return doc;
}
history.scrollRestoration = 'manual';
let visit = 0;
async function navigate(url, push = true) {
  const ticket = ++visit;
  try {
    const doc = await fetchPage(url);
    if (ticket !== visit) return;
    if (panel.open) { clearTimeout(closeTimer); panel.classList.remove('is-open'); panel.close(); }
    const main = document.querySelector('main');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) await main.animate([{ opacity: 1 }, { opacity: .7 }], { duration: 140, easing: 'ease-out' }).finished;
    if (ticket !== visit) return;
    const next = document.importNode(doc.querySelector('main'), true);
    document.body.className = doc.body.className + (sky.readyState >= 2 ? ' sky-ready' : '');
    if (push) history.pushState({}, '', url.href);
    main.replaceWith(next);
    document.title = doc.title;
    window.scrollTo(0, 0);
    initPage();
    next.classList.add('page-enter');
    next.addEventListener('animationend', () => next.classList.remove('page-enter'), { once: true });
  } catch {
    if (ticket === visit) location.assign(url.href);
  }
}
function internalLink(event) {
  const link = event.target.closest('a[href]');
  if (!link || link.target || link.hasAttribute('download')) return null;
  const url = new URL(link.href, location.href);
  return url.origin === location.origin && !url.hash ? url : null;
}
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const url = internalLink(event);
  if (!url) return;
  event.preventDefault();
  navigate(url);
});
window.addEventListener('popstate', () => navigate(new URL(location.href), false));

const emailButton = panel.querySelector('.email');
let copiedTimer;
emailButton.addEventListener('click', async () => {
  clearTimeout(copiedTimer);
  const status = emailButton.querySelector('.email-status');
  try {
    await navigator.clipboard.writeText('info@loupandthesky.com');
    status.textContent = 'Copied';
    emailButton.classList.add('is-copied');
    copiedTimer = setTimeout(() => {
      emailButton.classList.remove('is-copied');
      status.textContent = '';
    }, 2000);
  } catch {
    status.textContent = 'Unable to copy';
    emailButton.classList.add('is-copied');
    copiedTimer = setTimeout(() => {
      emailButton.classList.remove('is-copied');
      status.textContent = '';
    }, 2000);
  }
});
