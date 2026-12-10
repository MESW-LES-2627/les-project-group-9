/*
 * US-079 prototype behaviour. Simulates the production behaviour with FIXTURE data only:
 * one variant state in the URL (as useOptimisticVariant + ?option= does today), story
 * sections filtered by an explicit variant list, per-image failure, and the mobile bar.
 * There is no wheel/touch/scroll handling: motion is CSS-only (see prototype.css).
 */
(function () {
  'use strict';

  var IMG = '../../../content/blog/journal/images/';

  // FIXTURE gallery and variants. Names and prices are invented; images are stand-ins.
  var gallery = [
    {id: 'g1', src: IMG + 'choosing-earrings-for-every-occasion--01.jpg', alt: 'Fixture alt: a pair of round gold-tone studs on pink linen'},
    {id: 'g2', src: IMG + 'build-a-look-in-the-fitting-room--02.jpg', alt: 'Fixture alt: a pair of gold-tone drop earrings on beige linen'},
    {id: 'g3', src: IMG + 'choosing-earrings-for-every-occasion--hero.jpg', alt: 'Fixture alt: four pairs of gold-tone earrings in a row on cream paper'},
  ];
  var variants = [
    {key: 'a', label: 'Variant A', price: '€39.00', available: true, image: 'g1'},
    {key: 'b', label: 'Variant B', price: '€42.00', available: true, image: 'g2'},
    {key: 'c', label: 'Variant C', price: '€42.00', available: false, image: 'g3'},
  ];

  var params = new URLSearchParams(location.search);
  var state = {
    variant: variants.some(function (v) { return v.key === params.get('variant'); }) ? params.get('variant') : 'a',
    image: null,
  };

  var $ = function (id) { return document.getElementById(id); };
  var form = document.querySelector('.proto-controls');

  function currentVariant() {
    return variants.filter(function (v) { return v.key === state.variant; })[0];
  }

  function syncUrl() {
    var p = new URLSearchParams(location.search);
    p.set('variant', state.variant);
    // replaceState mirrors the storefront's `navigate(?…, {replace: true})`: variant changes
    // do not add history entries, so Back leaves the product as it does today.
    history.replaceState(null, '', '?' + p.toString() + location.hash);
  }

  function renderGallery() {
    var v = currentVariant();
    var activeId = state.image || v.image;
    var active = gallery.filter(function (g) { return g.id === activeId; })[0] || gallery[0];
    var main = $('main-image');
    if (main.getAttribute('src') !== active.src) main.src = active.src;
    main.alt = active.alt;

    var list = $('thumbs');
    list.innerHTML = '';
    gallery.forEach(function (g, i) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Show image ' + (i + 1) + ' of ' + gallery.length);
      b.setAttribute('aria-current', String(g.id === active.id));
      b.innerHTML = '<img alt="" src="' + g.src + '">';
      b.addEventListener('click', function () { state.image = g.id; renderGallery(); });
      li.appendChild(b);
      list.appendChild(li);
    });
  }

  function renderPurchase() {
    var v = currentVariant();
    $('price').textContent = v.price;
    $('availability').textContent = v.available ? 'In stock' : 'Sold out';
    $('availability').dataset.state = v.available ? 'in-stock' : 'sold-out';
    $('selected-label').textContent = v.label;
    ['add', 'bar-add'].forEach(function (id) {
      $(id).disabled = !v.available;
      $(id).textContent = v.available ? 'Add to bag' : 'Sold out';
    });
    $('bar-price').textContent = v.price;
    $('bar-variant').textContent = v.label + (v.available ? '' : ' · Sold out');

    var opts = $('options');
    opts.innerHTML = '';
    variants.forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = o.label;
      b.setAttribute('aria-pressed', String(o.key === v.key));
      if (!o.available) {
        b.dataset.soldOut = '';
        b.title = o.label + ' (sold out)';
      }
      b.addEventListener('click', function () {
        if (o.key === state.variant) return;
        state.variant = o.key;
        state.image = null; // as ProductGallery: a variant change resets the manual pick
        syncUrl();
        render();
      });
      opts.appendChild(b);
    });
  }

  // Story sections with data-variants show only for those variants; others always show.
  function renderStory() {
    document.querySelectorAll('[data-variants]').forEach(function (section) {
      var keys = section.getAttribute('data-variants').split(',');
      section.hidden = keys.indexOf(state.variant) === -1;
    });
    // The "may differ" note appears only when the product sells more than one finish.
    var multi = variants.length > 1;
    document.querySelectorAll('[data-generic-note]').forEach(function (n) { n.hidden = !multi; });
  }

  function render() {
    renderGallery();
    renderPurchase();
    renderStory();
  }

  // Per-image failure: drop the image; drop the section if it has no text either.
  function watchImageFailures() {
    document.querySelectorAll('.story-section img').forEach(function (img) {
      var section = img.closest('.story-section');
      var fail = function () {
        section.setAttribute('data-image-failed', '');
        if (!section.querySelector('h2, p:not(.variant-note)')) section.setAttribute('data-text-empty', '');
      };
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) fail();
      img.addEventListener('error', fail);
    });
  }

  // Editorial on/off: without editorial content the page is today's layout.
  function applyContentMode(mode) {
    var editorial = mode !== 'none';
    $('story').hidden = !editorial;
    $('details-band').hidden = !editorial;
    var accordions = $('accordions');
    (editorial ? $('band-accordions') : $('rail-accordions')).appendChild(accordions);
  }

  // Mobile bar (approved): visible only once the main buy row has scrolled up past the
  // header, hidden again when it returns. Observes visibility; never handles scrolling.
  function watchBuyRow() {
    var bar = $('buy-bar');
    var row = document.querySelector('[data-product-actions]');
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      var e = entries[0];
      var offscreen = !e.isIntersecting && e.boundingClientRect.bottom <= (e.rootBounds ? e.rootBounds.top : 66);
      bar.dataset.visible = String(offscreen);
      document.body.dataset.bar = String(offscreen);
    }, {rootMargin: '-66px 0px 0px 0px'});
    io.observe(row);
  }

  // Fixture "Add to bag": no network; shows the existing kind of feedback immediately.
  document.getElementById('add-form').addEventListener('submit', function () {
    var count = Number($('bag-count').textContent) + 1;
    $('bag-count').textContent = String(count);
    $('feedback').textContent = currentVariant().label + ' added to bag (fixture, nothing was sent).';
  });
  ['fav', 'fit'].forEach(function (id) {
    $(id).addEventListener('click', function () {
      var b = $(id);
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
    });
  });

  // Prototype controls ↔ URL.
  form.content.value = params.get('content') === 'none' ? 'none' : 'editorial';
  form.motion.value = params.get('motion') === 'reduced' ? 'reduced' : 'normal';
  form.fail.checked = params.get('fail') === '1';
  if (form.fail.checked) $('wide-image').src = IMG + 'intentionally-broken.jpg';
  form.addEventListener('change', function () {
    var p = new URLSearchParams(location.search);
    p.set('content', form.content.value);
    p.set('motion', form.motion.value);
    p.set('fail', form.fail.checked ? '1' : '0');
    location.search = p.toString();
  });

  applyContentMode(form.content.value);
  watchImageFailures();
  watchBuyRow();
  render();
})();
