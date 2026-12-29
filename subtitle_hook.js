(() => {
  'use strict';

  if (window.__watchBuddyHookLoaded) return;
  window.__watchBuddyHookLoaded = true;

  const TIMEDTEXT_RE = /\/api\/timedtext\b/i;
  const SUB_EXT_RE = /\.(vtt|srt)(?:$|[?#])/i;
  const SUB_CT_RE = /(text\/vtt|x-subrip)/i;

  function isSubtitleCandidate(url, contentType) {
    const u = String(url || '');
    const ct = String(contentType || '');
    return TIMEDTEXT_RE.test(u) || SUB_EXT_RE.test(u) || SUB_CT_RE.test(ct);
  }

  function postSubtitleTrack(url, body) {
    if (!body || typeof body !== 'string' || !body.trim()) return;
    try {
      window.postMessage(
        {
          source: 'watch-buddy-hook',
          type: 'SUBTITLE_TRACK_RAW',
          url: String(url || ''),
          body
        },
        '*'
      );
    } catch {
      // Ignore postMessage failures in restricted contexts.
    }
  }

  // Wrap fetch non-invasively
  if (typeof window.fetch === 'function') {
    const origFetch = window.fetch;
    window.fetch = function (...args) {
      let reqUrl = '';
      try {
        const input = args[0];
        reqUrl = typeof input === 'string' ? input : input?.url || '';
      } catch {
        reqUrl = '';
      }

      const promise = origFetch.apply(this, args);

      promise
        .then((response) => {
          try {
            if (!response || !response.ok) return;
            const resUrl = response.url || reqUrl;
            const contentType = response.headers?.get?.('content-type') || '';
            if (!isSubtitleCandidate(resUrl, contentType)) return;
            response
              .clone()
              .text()
              .then((text) => postSubtitleTrack(resUrl, text))
              .catch(() => {});
          } catch {
            // Never disrupt host page fetches.
          }
        })
        .catch(() => {});

      return promise;
    };
  }

  // Wrap XMLHttpRequest non-invasively
  if (typeof window.XMLHttpRequest === 'function') {
    const xhrUrls = new WeakMap();
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      try {
        xhrUrls.set(this, String(url || ''));
      } catch {
        // Ignore.
      }
      return origOpen.call(this, method, url, ...rest);
    };

    XMLHttpRequest.prototype.send = function (...args) {
      try {
        this.addEventListener('load', () => {
          try {
            if (this.status < 200 || this.status >= 300) return;
            if (this.responseType !== '' && this.responseType !== 'text') return;
            const resUrl = this.responseURL || xhrUrls.get(this) || '';
            const contentType = this.getResponseHeader?.('content-type') || '';
            if (!isSubtitleCandidate(resUrl, contentType)) return;
            postSubtitleTrack(resUrl, this.responseText);
          } catch {
            // Never disrupt host page XHRs.
          }
        });
      } catch {
        // Ignore.
      }
      return origSend.apply(this, args);
    };
  }
})();
