/* Guide landing page: request the guide, then three optional questions.
   Link tags: /guide/?r=calm records the lead as instagram / reel / calm.
   Standard utm_source, utm_medium and utm_campaign also work. */
(function () {
  'use strict';

  // On this Mac everything stays in the local preview: no Formspree email, no live API.
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var API = (LOCAL ? '' : 'https://altitude-api.netlify.app') + '/api/leads';
  var FORMSPREE = LOCAL ? '' : 'https://formspree.io/f/meeyjedo';

  var $ = function (id) { return document.getElementById(id); };
  var form = $('guide-form'), ready = $('guide-ready'), questions = $('answers-form');
  var track = function (name, params) { if (window.AltitudeTrack) window.AltitudeTrack(name, params); };
  var token = '', person = {};

  var query = new URLSearchParams(location.search);
  var reel = query.get('r');
  var tags = {
    utm_source: query.get('utm_source') || (reel ? 'instagram' : ''),
    utm_medium: query.get('utm_medium') || (reel ? 'reel' : ''),
    utm_campaign: query.get('utm_campaign') || reel || ''
  };

  // text/plain keeps this a simple cross-origin request, with no preflight.
  function postApi(url, data) {
    return timed(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(data) })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          if (res.ok) return body;
          var err = new Error(body.error || ''); err.status = res.status; throw err;
        });
      });
  }
  // Formspree emails the enquiry, so a new lead reaches the inbox straight away.
  function notify(fields) {
    if (!FORMSPREE) return Promise.reject(new Error('off'));
    var fd = new FormData();
    Object.keys(fields).forEach(function (k) { if (fields[k]) fd.append(k, fields[k]); });
    return timed(FORMSPREE, { method: 'POST', body: fd, headers: { Accept: 'application/json' } })
      .then(function (res) { if (!res.ok) throw new Error('formspree'); return {}; });
  }
  function timed(url, options) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 12000);
    options.signal = ctrl.signal;
    return fetch(url, options).finally(function () { clearTimeout(timer); });
  }

  function setError(target, holder, msg) {
    var id = target.id + '-error', box = $(id);
    if (!box) {
      box = document.createElement('p');
      box.id = id; box.className = 'field__error';
      holder.appendChild(box);
    }
    box.textContent = msg; box.hidden = !msg;
    var ids = (target.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== id; });
    if (msg) ids.push(id);
    if (ids.length) target.setAttribute('aria-describedby', ids.join(' ')); else target.removeAttribute('aria-describedby');
    if (target.tagName === 'INPUT') { if (msg) target.setAttribute('aria-invalid', 'true'); else target.removeAttribute('aria-invalid'); }
  }
  function say(f, msg) {
    var p = f.querySelector('.form__status');
    p.textContent = msg; p.className = 'form__status' + (msg ? ' is-error' : '');
  }
  function busy(f, on, label) {
    var b = f.querySelector('[type="submit"]');
    if (on) b.dataset.label = b.textContent;
    b.disabled = on; b.textContent = on ? label : b.dataset.label;
  }
  function problem(err) {
    if (navigator.onLine === false) return 'You’re offline. Reconnect and try again; your details are still here.';
    if (err && (err.status === 400 || err.status === 429) && err.message) return err.message;
    return 'That didn’t go through. Please try again, or email hazikdijoo@gmail.com.';
  }

  /* Step 1: the guide */
  function checkField(input) {
    input.value = input.value.trim();
    var ok = input.checkValidity() && (input.type !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value));
    setError(input, input.parentNode, ok ? '' : input.dataset.msg);
    return ok;
  }
  form.addEventListener('input', function (e) {
    if (e.target.getAttribute('aria-invalid') === 'true') setError(e.target, e.target.parentNode, '');
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var bad = [$('g-name'), $('g-email')].filter(function (i) { return !checkField(i); });
    if (bad.length) { bad[0].focus(); return; }

    person = { name: form.elements.name.value, email: form.elements.email.value };
    var trap = form.elements.website.value;
    var followUp = form.elements.followUp.checked;
    say(form, ''); busy(form, true, 'Getting your guide…');

    var saved = postApi(API, Object.assign({ kind: 'guide', source: location.pathname, website: trap, followUp: followUp }, person, tags));
    var emailed = trap ? Promise.resolve({}) : notify(Object.assign({
      _subject: 'Lead magnet request — 7 Patterns guide', request_type: 'lead_magnet_7_patterns',
      follow_up_emails: followUp ? 'yes' : 'no', campaign: tags.utm_campaign
    }, person));

    // Either copy is enough to have the lead, so one service being down never blocks the guide.
    Promise.allSettled([saved, emailed]).then(function (r) {
      busy(form, false);
      if (r[0].status === 'rejected' && r[1].status === 'rejected') { say(form, problem(r[0].reason)); return; }
      token = (r[0].value && r[0].value.answerToken) || '';
      form.hidden = true; ready.hidden = false; questions.hidden = !token;
      ready.querySelector('h2').focus({ preventScroll: true });
      $('get-guide').scrollIntoView({ block: 'start' });
      track('lead_magnet_submit', { form_id: 'guide-form', campaign: tags.utm_campaign });
    });
  });

  /* Step 2: the questions */
  questions.addEventListener('change', function (e) {
    var set = e.target.closest('fieldset');
    if (set) setError(set, set, '');
    if (e.target.name === 'wantsCall') $('phone-field').hidden = e.target.value !== 'yes';
  });
  $('g-phone').addEventListener('input', function () { setError(this, this.parentNode, ''); });
  questions.addEventListener('submit', function (e) {
    e.preventDefault();
    var first = null;
    questions.querySelectorAll('fieldset').forEach(function (set) {
      var ok = !!set.querySelector('input:checked');
      setError(set, set, ok ? '' : 'Choose one answer.');
      if (!ok && !first) first = set.querySelector('input');
    });
    var wants = questions.elements.wantsCall.value === 'yes';
    var phone = wants ? $('g-phone').value.trim() : '';
    var digits = phone.replace(/\D/g, '');
    var phoneOk = !phone || (/^[+\d\s().-]+$/.test(phone) && digits.length >= 8 && digits.length <= 15);
    setError($('g-phone'), $('phone-field'), phoneOk ? '' : 'Check the number and include the country code, like +91 98765 43210.');
    if (!phoneOk && !first) first = $('g-phone');
    if (first) { first.focus(); return; }

    var a = { challenge: questions.elements.challenge.value, timeline: questions.elements.timeline.value };
    say(questions, ''); busy(questions, true, 'Sending…');
    postApi(API + '/answers', { token: token, challenge: a.challenge, timeline: a.timeline, wantsCall: wants, phone: phone })
      .then(function () {
        // Only people who asked to talk trigger a second email alert.
        if (wants) notify(Object.assign({ _subject: 'Wants a call — 7 Patterns guide', whatsapp: phone, campaign: tags.utm_campaign }, a, person)).catch(function () {});
        questions.hidden = true;
        $('answers-done').hidden = false; $('done-call').hidden = !wants; $('done-later').hidden = wants;
        $('answers-done').querySelector('h3').focus();
        track('lead_answers_submit', { challenge: a.challenge, timeline: a.timeline, wants_call: wants });
      })
      .catch(function (err) {
        busy(questions, false);
        say(questions, err.status === 410 ? 'This form has expired. You can still book a free call from the coaching page.' : problem(err));
      });
  });
})();
