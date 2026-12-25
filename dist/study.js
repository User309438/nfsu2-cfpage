// Study Hub cover page (the first thing on "/").
// It hides the game page until a secret key combo is pressed, then loads /main.js (the game page).
// Combos: Ctrl+7, Ctrl+Shift+R, Ctrl+Alt+G (Cmd on a Mac), typing "nfsu2", or 5 quick taps on the logo.
(function () {
  'use strict';
  var root = document.documentElement;
  var cover = document.getElementById('study-hub');
  if (!cover || !root.hasAttribute('data-cover')) return;

  // Date and greeting on the cover
  try {
    var now = new Date();
    var dateEl = document.getElementById('sh-date');
    if (dateEl) {
      dateEl.textContent = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
    }
    var greetEl = document.getElementById('sh-greet');
    if (greetEl) {
      var h = now.getHours();
      greetEl.textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ', Jamie';
    }
  } catch (e) {}

  var armed = true;

  function reveal() {
    if (!armed) return;
    armed = false;
    document.removeEventListener('keydown', onKey, true);
    if (!root.hasAttribute('data-cover')) return;
    root.removeAttribute('data-cover');
    var theme = document.querySelector('meta[name="theme-color"]');
    if (theme) theme.setAttribute('content', '#0d0d0d');
    try { window.scrollTo(0, 0); } catch (e) {}
    // Start the game page: main.js boots the game when it loads
    var s = document.createElement('script');
    s.type = 'module';
    s.src = '/main.js';
    document.head.appendChild(s);
  }

  function hit(e) {
    e.preventDefault();
    e.stopPropagation();
    reveal();
  }

  // Typed secret word
  var typed = '';
  var typedAt = 0;
  var WORD = 'nfsu2';

  function onKey(e) {
    var k = (e.key || '').toLowerCase();
    var mod = e.ctrlKey || e.metaKey;
    // Ctrl+7 (also Ctrl+Alt+7 and Numpad 7)
    if (mod && !e.shiftKey && (k === '7' || e.code === 'Numpad7')) return hit(e);
    // Ctrl+Shift+7
    if (mod && e.shiftKey && e.code === 'Digit7') return hit(e);
    // Ctrl+Shift+R
    if (mod && e.shiftKey && (k === 'r' || e.code === 'KeyR')) return hit(e);
    // Ctrl+Alt+G
    if (mod && e.altKey && (k === 'g' || e.code === 'KeyG')) return hit(e);
    if (mod || e.altKey) return;
    if (k.length !== 1) return;
    var t = Date.now();
    if (t - typedAt > 2500) typed = '';
    typedAt = t;
    typed = (typed + k).slice(-WORD.length);
    if (typed === WORD) {
      e.preventDefault();
      reveal();
    }
  }
  document.addEventListener('keydown', onKey, true);

  // Touch screens: 5 quick taps on the Study Hub logo
  var taps = [];
  var brand = document.getElementById('sh-brand');
  if (brand) {
    brand.addEventListener('click', function () {
      var t = Date.now();
      taps = taps.filter(function (x) { return t - x < 2500; });
      taps.push(t);
      if (taps.length >= 5) {
        taps = [];
        reveal();
      }
    });
  }
})();
