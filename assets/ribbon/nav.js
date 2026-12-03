/* nav.js: shared file, byte-identical on ebranlard.github.io (/assets/ribbon/nav.js) and the free.fr blog (/_includes/ribbon/nav.js).
   1) phone menu toggle  2) marks the current menu item  3) marks the active side of the Work | Personal switch. */
(function () {
  var btn = document.getElementById('rb-toggle'), nav = document.getElementById('rb-nav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  function key(u) {
    var a = document.createElement('a'); a.href = u;
    return a.host + a.pathname.replace(/index\.(html|php)$/, '');
  }
  var here = key(location.href), best = null, bestLen = -1;
  var items = document.querySelectorAll('.rb-menu > .rb-item');
  for (var i = 0; i < items.length; i++) {
    var links = items[i].querySelectorAll('a');
    for (var j = 0; j < links.length; j++) {
      var k = key(links[j].href), isRoot = /\/$/.test(k) && k.indexOf('/') === k.length - 1;
      var hit = here === k || (!isRoot && here.indexOf(k) === 0 && /\/$/.test(k)) || (!isRoot && here === k + '/');
      if (hit && k.length > bestLen) { best = items[i]; bestLen = k.length; }
    }
  }
  if (!best) {
    for (var m = 0; m < items.length; m++) {
      if (items[m].getAttribute('data-rb-host') === location.host) { best = items[m]; }
    }
  }
  if (best) { best.querySelector('a.rb-link').setAttribute('aria-current', 'page'); }
  var site = document.body ? document.body.getAttribute('data-site') : null;
  var sw = document.querySelector(site === 'personal' ? '.rb-sw-personal' : '.rb-sw-work');
  if (sw) { sw.setAttribute('aria-current', 'true'); }
})();
/* free.fr search box helper (clears the field on focus; unused on github.io) */
function eff_rech() {
  var d = document.getElementById('rechercher');
  if (d) d.value = '';
}
