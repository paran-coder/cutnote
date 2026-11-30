// Static-HTML equivalent of @vercel/analytics inject(); no app data/custom events.
(function () {
  const origin = 'https://cutnote-ten.vercel.app';
  if (window.location.origin !== origin) return;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va('beforeSend', function (event) {
    if (event.type !== 'pageview') return null;
    let url;
    try { url = new URL(event.url); } catch { return null; }
    if (url.origin !== origin) return null;
    const route = url.pathname === '/2026-11-19-user-guide.html' ? url.pathname : '/';
    return Object.assign({}, event, {url: origin + route});
  });
  const script = document.createElement('script');
  script.src = '/_vercel/insights/script.js';
  script.defer = true;
  document.head.append(script);
}());
