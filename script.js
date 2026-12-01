(function () {
  var thumbs = Array.prototype.slice.call(document.querySelectorAll('.gallery img'));
  var lb = document.getElementById('lb');
  if (!thumbs.length || !lb) return;
  var backdrop = lb.querySelector('.lb-backdrop');
  var stage = lb.querySelector('.lb-stage');
  var big = lb.querySelector('.lb-img');
  var caption = lb.querySelector('.lb-caption');
  var btnClose = lb.querySelector('.lb-close');
  var btnPrev = lb.querySelector('.lb-prev');
  var btnNext = lb.querySelector('.lb-next');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EASE = 'cubic-bezier(.2,.8,.2,1)';
  var current = -1, busy = false, lastFocus = null;

  function captionFor(i) {
    var fc = thumbs[i].closest('figure').querySelector('figcaption');
    return fc ? fc.textContent : '';
  }

  function show(i) {
    current = (i + thumbs.length) % thumbs.length;
    big.src = thumbs[current].getAttribute('data-full') || thumbs[current].currentSrc || thumbs[current].src;
    big.alt = thumbs[current].alt;
    caption.innerHTML = '';
    caption.appendChild(document.createTextNode(captionFor(current)));
    var n = document.createElement('span');
    n.textContent = (current + 1) + ' / ' + thumbs.length;
    caption.appendChild(n);
  }

  function ready(img) {
    return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
  }

  // Animerar storbilden från/till miniatyrens position (FLIP).
  function sameShape(a, b) {
    return Math.abs(a.width / a.height - b.width / b.height) < 0.03;
  }

  function flip(from, to, reverse) {
    var frames;
    if (sameShape(from, to)) {
      var dx = from.left - to.left, dy = from.top - to.top;
      var sx = from.width / to.width, sy = from.height / to.height;
      frames = [{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')', borderRadius: '14px' },
                { transform: 'none', borderRadius: '12px' }];
    } else {
      // Annan form än miniatyren (obeskuren storbild): skala jämnt från miniatyrens mitt och tona in
      var s = Math.max(from.width / to.width, from.height / to.height);
      // transform-origin är övre vänstra hörnet: kompensera så att mitten hamnar rätt
      var tx = (from.left + from.width / 2) - to.left - (to.width * s) / 2;
      var ty = (from.top + from.height / 2) - to.top - (to.height * s) / 2;
      frames = [{ transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')', opacity: 0 },
                { transform: 'none', opacity: 1 }];
    }
    if (reverse) frames.reverse();
    return big.animate(frames, { duration: reduce ? 1 : 420, easing: EASE, fill: 'both' }).finished;
  }

  function fade(el, a, b, ms) {
    return el.animate([{ opacity: a }, { opacity: b }], { duration: reduce ? 1 : ms, easing: 'ease', fill: 'both' }).finished;
  }

  function open(i) {
    if (busy) return;
    busy = true;
    lastFocus = document.activeElement;
    show(i);
    lb.hidden = false;
    lb.classList.add('open');
    document.body.classList.add('lb-lock');
    big.style.visibility = 'hidden';
    ready(big).then(function () {
      var to = big.getBoundingClientRect();
      var from = thumbs[current].getBoundingClientRect();
      big.style.visibility = '';
      if (sameShape(from, to)) thumbs[current].style.visibility = 'hidden';
      fade(backdrop, 0, 1, 350);
      return flip(from, to, false);
    }).then(function () {
      thumbs[current].style.visibility = '';
      lb.classList.add('ready');
      btnClose.focus({ preventScroll: true });
      busy = false;
    });
  }

  function close() {
    if (busy || current < 0) return;
    busy = true;
    lb.classList.remove('ready');
    if (pageOf(current) !== page) setPage(pageOf(current));
    var thumb = thumbs[current];
    var from = thumb.getBoundingClientRect();
    var to = big.getBoundingClientRect();
    var visible = from.bottom > 0 && from.top < window.innerHeight;
    if (sameShape(from, to)) thumb.style.visibility = 'hidden';
    var anim = visible
      ? flip(from, to, true)
      : big.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.92)' }],
          { duration: reduce ? 1 : 250, easing: 'ease', fill: 'both' }).finished;
    Promise.all([anim, fade(backdrop, 1, 0, 320)]).then(function () {
      thumb.style.visibility = '';
      lb.classList.remove('open');
      lb.hidden = true;
      document.body.classList.remove('lb-lock');
      big.getAnimations().forEach(function (a) { a.cancel(); });
      backdrop.getAnimations().forEach(function (a) { a.cancel(); });
      backdrop.style.opacity = '';
      current = -1;
      busy = false;
      if (lastFocus) lastFocus.focus({ preventScroll: true });
    });
  }

  function go(dir) {
    if (busy || current < 0) return;
    busy = true;
    var dist = 60 * dir;
    big.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(' + (-dist) + 'px)' }],
      { duration: reduce ? 1 : 180, easing: 'ease-in', fill: 'both' }).finished
      .then(function () {
        big.getAnimations().forEach(function (a) { a.cancel(); });
        big.style.opacity = '0';
        show(current + dir);
        return ready(big);
      })
      .then(function () {
        big.style.opacity = '';
        return big.animate([{ opacity: 0, transform: 'translateX(' + dist + 'px)' }, { opacity: 1, transform: 'none' }],
          { duration: reduce ? 1 : 260, easing: EASE, fill: 'both' }).finished;
      })
      .then(function () {
        big.getAnimations().forEach(function (a) { a.cancel(); });
        busy = false;
      });
  }


  // ---------- Bläddring: 6 bilder per sida ----------
  var PER_PAGE = 6;
  var gallery = document.querySelector('.gallery');
  var figures = thumbs.map(function (t) { return t.closest('figure'); });
  var pages = Math.ceil(figures.length / PER_PAGE);
  var page = 0;
  var pager = document.querySelector('.pager');

  function pageOf(i) { return Math.floor(i / PER_PAGE); }

  function setPage(p, opts) {
    opts = opts || {};
    page = Math.max(0, Math.min(pages - 1, p));
    figures.forEach(function (f, i) { f.hidden = pageOf(i) !== page; });
    renderPager();
    if (opts.animate && !reduce) {
      gallery.classList.remove('fade');
      void gallery.offsetWidth;
      gallery.classList.add('fade');
    }
    if (opts.scroll) {
      var top = gallery.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.6) {
        document.getElementById('galleri').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
      }
    }
  }

  var ARROW_L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var ARROW_R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  function btn(html, label, onClick, disabled, current) {
    var b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = html;
    b.setAttribute('aria-label', label);
    if (current) b.setAttribute('aria-current', 'true');
    b.disabled = !!disabled;
    b.addEventListener('click', onClick);
    return b;
  }

  function renderPager() {
    if (!pager) return;
    pager.innerHTML = '';
    if (pages < 2) { pager.hidden = true; return; }
    pager.hidden = false;
    pager.appendChild(btn(ARROW_L, 'Föregående sida', function () { setPage(page - 1, { animate: true, scroll: true }); }, page === 0));
    for (var p = 0; p < pages; p++) {
      (function (p) {
        pager.appendChild(btn(String(p + 1), 'Sida ' + (p + 1), function () { setPage(p, { animate: true, scroll: true }); }, false, p === page));
      })(p);
    }
    pager.appendChild(btn(ARROW_R, 'Nästa sida', function () { setPage(page + 1, { animate: true, scroll: true }); }, page === pages - 1));
  }

  setPage(0);

  thumbs.forEach(function (img, i) {
    img.setAttribute('tabindex', '0');
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', 'Visa större: ' + img.alt);
    img.addEventListener('click', function () { open(i); });
    img.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i); }
    });
  });

  btnClose.addEventListener('click', close);
  btnPrev.addEventListener('click', function () { go(-1); });
  btnNext.addEventListener('click', function () { go(1); });

  // Klick utanför bilden stänger
  stage.addEventListener('click', function (e) { if (e.target === stage || e.target === caption) close(); });
  backdrop.addEventListener('click', close);

  document.addEventListener('keydown', function (e) {
    if (current < 0) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'Tab') {
      // Håll fokus inne i bildvisaren
      var f = [btnClose, btnPrev, btnNext];
      var idx = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(idx + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });

  // Svep i mobilen
  var sx = null, sy = null;
  stage.addEventListener('touchstart', function (e) {
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  }, { passive: true });
  stage.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    sx = sy = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
  }, { passive: true });
})();
