/* Launchable UI v3 — dashboard shell motion: reveal-on-scroll, sidebar
   active state, animated momentum chart, magnetic smash buttons. */
(function () {
  'use strict';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Reveal sections as they enter.
  var reveal = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduced) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.08 });
    reveal.forEach(function (el) { io.observe(el); });
  } else {
    reveal.forEach(function (el) { el.classList.add('in'); });
  }

  // Sidebar active link follows scroll.
  var links = document.querySelectorAll('[data-nav]');
  var sections = Array.prototype.map.call(links, function (a) {
    return document.querySelector(a.getAttribute('href'));
  }).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) {
          a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id);
        });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    sections.forEach(function (s) { so.observe(s); });
  }

  // Sidebar command button opens the same palette.
  var side = document.getElementById('side-palette');
  var main = document.getElementById('palette-btn');
  if (side && main) side.addEventListener('click', function () { main.click(); });

  // Magnetic hover on smash buttons (fine pointers only).
  if (!reduced && window.matchMedia('(pointer:fine)').matches) {
    document.addEventListener('pointermove', function (e) {
      var btn = e.target.closest && e.target.closest('.smash');
      document.querySelectorAll('.smash.magnet').forEach(function (b) {
        if (b !== btn) { b.classList.remove('magnet'); b.style.translate = ''; }
      });
      if (!btn) return;
      var r = btn.getBoundingClientRect();
      var dx = (e.clientX - (r.left + r.width / 2)) / r.width;
      var dy = (e.clientY - (r.top + r.height / 2)) / r.height;
      btn.classList.add('magnet');
      btn.style.translate = (dx * 5).toFixed(1) + 'px ' + (dy * 4).toFixed(1) + 'px';
    });
  }

  // Momentum bars grow when the overview is seen; each launch adds a step.
  var bars = document.querySelectorAll('#momentum-bars i');
  var overview = document.getElementById('overview');
  if (overview && bars.length) {
    var grow = function () { overview.classList.add('grown'); };
    if ('IntersectionObserver' in window && !reduced) {
      var bo = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { grow(); bo.disconnect(); }
      }, { threshold: 0.3 });
      bo.observe(overview);
    } else grow();
    var launch = document.getElementById('launch-btn');
    if (launch) launch.addEventListener('click', function () {
      bars.forEach(function (b, i) {
        var h = Math.min(100, parseInt(b.style.getPropertyValue('--h'), 10) + 4 + i);
        b.style.setProperty('--h', h + '%');
      });
      var kpi = document.getElementById('kpi-site');
      if (kpi) kpi.textContent = 'Live';
    });
  }
})();
