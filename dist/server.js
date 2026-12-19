// Wakes the multiplayer server on Render (a free server sleeps when nobody uses it) and
// shows what the server says. The "Server page" link next to the button opens the server's
// own address: https://nfsu2-relay.onrender.com
(function () {
  var SITE = 'https://nfsu2-relay.onrender.com';
  var WAIT_MS = 120000;
  var btn = document.getElementById('wake-btn');
  var out = document.getElementById('wake-status');
  if (!btn) return;

  var busy = false;

  function say(text, state) {
    if (!out) return;
    out.textContent = text;
    out.hidden = !text;
    out.dataset.state = state || '';
  }

  function sleep(ms) {
    return new Promise(function (ok) { setTimeout(ok, ms); });
  }

  function timeout(ms) {
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms);
    var c = new AbortController();
    setTimeout(function () { c.abort(); }, ms);
    return c.signal;
  }

  async function wake() {
    if (busy) return;
    busy = true;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    say('Waking the server. A sleeping server can take about a minute.', 'wait');

    var deadline = Date.now() + WAIT_MS;
    var last = 'no answer';
    while (Date.now() < deadline) {
      try {
        var r = await fetch(SITE + '/?t=' + Date.now(), { cache: 'no-store', signal: timeout(30000) });
        if (r.ok) {
          var text = '';
          try { text = (await r.text()).trim(); } catch (e) { text = ''; }
          say('Server is awake.' + (text ? ' ' + text + '.' : '') + ' You can join a LAN game now.', 'ok');
          busy = false;
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
          return;
        }
        last = 'HTTP ' + r.status;
      } catch (e) {
        last = e && e.name === 'TimeoutError' ? 'no answer in 30 s' : 'network error';
      }
      if (Date.now() < deadline) {
        say('Waking the server (' + last + '). Still trying.', 'wait');
        await sleep(3000);
      }
    }

    say('The server did not answer in two minutes (' + last + '). Press the button again.', 'bad');
    busy = false;
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
  }

  btn.addEventListener('click', wake);
})();
