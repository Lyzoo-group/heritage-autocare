(function () {
  var cfg = window.HERITAGE_SITE || {};
  // Quote forms on every website page send the enquiry straight to Urable as a lead, tagged with cfg.leadSource
  // ("Website Enquiry"). The Urable endpoint and customer-write key are read from ceramic-urable-config.js next to
  // this file (the same settings the Google and Meta ad pages use), loaded only when someone sends a form.
  var me = document.currentScript || document.querySelector('script[src$="assets/site.js"]');
  var here = me && me.src ? me.src : location.href;
  var urableReady = null;
  function urable() {
    if (window.URABLE_CONFIG && window.URABLE_CONFIG.endpoint) return Promise.resolve(window.URABLE_CONFIG);
    if (!urableReady) urableReady = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = new URL(cfg.urableConfig || 'ceramic-urable-config.js', here).href;
      s.onload = function () { var u = window.URABLE_CONFIG; if (u && /^https:\/\//.test(u.endpoint || '')) res(u); else { urableReady = null; rej(new Error('Urable is not set up')); } };
      s.onerror = function () { urableReady = null; rej(new Error('Urable settings did not load')); };
      document.head.appendChild(s);
    });
    return urableReady;
  }
  // keep an ad's campaign details (UTM, gclid) for the lead note, as the ad pages do
  var KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'gclid'];
  try {
    var q = new URLSearchParams(location.search);
    if (KEYS.some(function (k) { return q.has(k); })) {
      var a = {}; KEYS.forEach(function (k) { a[k] = (q.get(k) || '').slice(0, 500); });
      sessionStorage.setItem('heritage_attribution', JSON.stringify(a));
    }
  } catch (e) {}
  window.HeritageSite = {
    sendQuote: function (form) {
      return urable().then(function (U) {
        var f = form || {}, source = cfg.leadSource || 'Website Enquiry';
        var name = String(f.name || '').trim(), parts = name.split(/\s+/), firstName = parts.shift() || name, lastName = parts.join(' ');
        var phone = String(f.phone || '').trim(), email = String(f.email || '').trim();
        var note = ['INTERNAL NOTE - WEBSITE ENQUIRY', '', 'Lead Source: ' + source, 'Service: ' + (f.service || 'Not provided'),
          'Name: ' + name, 'Phone: ' + phone, 'Email: ' + (email || 'Not provided')];
        if (f.company) note.push('Company: ' + f.company);
        note.push('Vehicle: ' + (f.vehicle || 'Not provided'));
        if (f.size) note.push('Vehicle Size: ' + f.size);
        Object.keys(f).forEach(function (k) {
          if (['name', 'phone', 'email', 'company', 'vehicle', 'size', 'service', 'message'].indexOf(k) < 0 && f[k] !== '' && f[k] != null) note.push(k + ': ' + f[k]);
        });
        note.push('Message: ' + (f.message || 'Not provided'), 'Page: ' + document.title, 'Page URL: ' + location.href.split('#')[0]);
        var a = {}; try { a = JSON.parse(sessionStorage.getItem('heritage_attribution') || '{}') || {}; } catch (e) {}
        if (a.utm_source) note.push('UTM Source: ' + a.utm_source);
        if (a.utm_medium) note.push('UTM Medium: ' + a.utm_medium);
        if (a.utm_campaign) note.push('UTM Campaign: ' + a.utm_campaign);
        if (a.gclid) note.push('GCLID: ' + a.gclid);
        var payload = { firstName: firstName, lastName: lastName, status: 'lead', origin: source,
          phoneNumbers: [{ number: phone, value: phone, phoneNumber: phone, phone: phone, type: 'Mobile', label: 'Mobile', isPrimary: true, primary: true }],
          notes: note.join('\n').slice(0, 3000) };
        if (email) payload.emails = [{ email: email, value: email, address: email, type: 'Personal', label: 'Personal', isPrimary: true, primary: true }];
        var headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
        if (U.authHeaderName && U.authHeaderValue) headers[U.authHeaderName] = U.authHeaderValue;
        return fetch(U.endpoint, { method: 'POST', headers: headers, body: JSON.stringify(payload) });
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (d) {
        var id = d && (d.id || d.customerId || d.customerID || (d.customer && d.customer.id) || (d.data && d.data.id));
        if (!id) throw new Error('Lead not confirmed');
        return d;
      });
    },
  };
  var live = null;
  function apply() {
    if (cfg.bookingUrl) document.querySelectorAll('[data-book-online]').forEach(function (a) { a.href = cfg.bookingUrl; a.style.display = 'inline-flex'; });
    if (!live) return;
    document.querySelectorAll('[data-g-total]').forEach(function (el) { if (el.textContent !== String(live.total)) el.textContent = live.total; });
    document.querySelectorAll('[data-g-rating]').forEach(function (el) { var v = Number(live.rating).toFixed(1); if (el.textContent !== v) el.textContent = v; });
  }
  var queued = false;
  function schedule() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; apply(); }); }
  function start() {
    apply();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    if (cfg.reviewsEndpoint) {
      fetch(cfg.reviewsEndpoint).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (d && d.total && d.rating) { live = d; apply(); }
      }).catch(function () {});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
