(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  // Fill in each public URL when that resource is released. Empty entries stay disabled.
  const resourceUrls = {
    paper: '',
    supplementary: ''
  };
  $$('button[data-resource]').forEach(button => {
    const url = resourceUrls[button.dataset.resource];
    if (!url) return;
    const link = document.createElement('a');
    link.className = button.className;
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.append($('span', button));
    button.replaceWith(link);
  });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const hero = $('#heroVideo');
  const playback = $('#heroPlayback');
  let wantsPlayback = !reducedMotion.matches;
  let heroVisible = true;
  function syncHero() {
    hero.autoplay = false;
    if (wantsPlayback && heroVisible && !document.hidden && !$('#mediaDialog').open) {
      hero.play().catch(() => updatePlayback());
    } else {
      hero.pause();
    }
    updatePlayback();
  }
  const sceneNames = { waterfall: 'Waterfall Landscape', temple: 'Underwater Temple', coast: 'Coastal Canyon' };
  function updatePlayback() {
    playback.setAttribute('aria-label', hero.paused ? 'Play background video' : 'Pause background video');
    $('use', playback).setAttribute('href', hero.paused ? '#i-play' : '#i-pause');
  }
  hero.addEventListener('play', updatePlayback);
  hero.addEventListener('pause', updatePlayback);
  new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    syncHero();
  }).observe(hero);
  reducedMotion.addEventListener('change', e => {
    if (e.matches) { wantsPlayback = false; syncHero(); }
  });
  playback.addEventListener('click', () => { wantsPlayback = hero.paused; syncHero(); });
  $$('[data-hero]').forEach(button => button.addEventListener('click', () => {
    const id = button.dataset.hero;
    hero.poster = `assets/${id}.webp`;
    hero.src = `assets/${id}.mp4`;
    hero.setAttribute('aria-label', `A camera moving through the reconstructed ${sceneNames[id]} scene`);
    hero.load();
    syncHero();
    $$('[data-hero]').forEach(b => { const active = b === button; b.classList.toggle('is-active', active); b.setAttribute('aria-pressed', String(active)); });
  }));
  const menu = $('#menuButton');
  menu.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    $('#navLinks').classList.toggle('is-open', open);
  });
  $$('#navLinks a').forEach(a => a.addEventListener('click', () => {
    menu.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-label', 'Open navigation'); $('#navLinks').classList.remove('is-open');
  }));

  const dialog = $('#mediaDialog');
  const modalVideo = $('#modalVideo');
  let lastVideoTrigger;
  function openVideo(button) {
    lastVideoTrigger = button;
    hero.pause();
    $$('.world-card video').forEach(v => v.pause());
    $('#mediaTitle').textContent = button.dataset.title;
    $('p', dialog).textContent = button.dataset.video.startsWith('comparison-')
      ? 'WRT + WM2, VGGT-X + WM2, GSFixer and TerraWeld follow the same camera path.'
      : 'A camera path through a single 3D Gaussian scene.';
    modalVideo.poster = `assets/${button.dataset.video}.webp`;
    modalVideo.src = `assets/${button.dataset.video}.mp4`;
    dialog.showModal();
    modalVideo.play().catch(() => {});
  }
  $$('[data-video]').forEach(button => button.addEventListener('click', () => openVideo(button)));
  $('#closeMedia').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    modalVideo.pause(); modalVideo.removeAttribute('src'); modalVideo.load();
    syncHero();
    if (lastVideoTrigger) lastVideoTrigger.focus({ preventScroll: true });
  });

  const cards = $$('.world-card');
  const hoverSupported = matchMedia('(hover: hover)');
  cards.forEach(card => {
    const video = $('video', card);
    card.addEventListener('pointerenter', () => {
      if (!hoverSupported.matches || reducedMotion.matches || dialog.open) return;
      if (!video.src) video.src = video.dataset.src;
      video.play().then(() => card.classList.add('is-playing')).catch(() => {});
    });
    card.addEventListener('pointerleave', () => { video.pause(); card.classList.remove('is-playing'); });
  });
  $$('[data-filter]').forEach(button => button.addEventListener('click', () => {
    const filter = button.dataset.filter;
    $$('[data-filter]').forEach(b => { const active = b === button; b.classList.toggle('is-active', active); b.setAttribute('aria-pressed', String(active)); });
    cards.forEach(card => { card.hidden = filter !== 'all' && card.dataset.category !== filter; if (card.hidden) { $('video', card).pause(); card.classList.remove('is-playing'); } });
    $('#galleryStatus').textContent = `Showing ${cards.filter(c => !c.hidden).length} worlds.`;
  }));

  $('#comparisonRange').addEventListener('input', e => $('#comparison').style.setProperty('--reveal', `${e.target.value}%`));

  const methods = {
    align: { kicker: 'A coherent geometric scaffold', title: 'Align surfaces across imperfect views.', text: 'TerraAlign uses dense image correspondences to jointly correct camera-Z depths with patch-wise scale and shift fields. Local shape and normal constraints preserve the scaffold while the supplied camera poses stay fixed.', tags: ['Patch-wise depth alignment', 'Fixed camera poses'] },
    init: { kicker: 'A surface-aligned starting point', title: 'Give each Gaussian its place on the surface.', text: 'TerraInit anchors Gaussian scales and orientations to the surface footprint of each pixel. A feed-forward predictor learns bounded attribute residuals, opacity, and color while the centers follow the recovered depth.', tags: ['Surface footprints', 'Feed-forward initialization'] },
    restore: { kicker: 'A reference-conditioned restoration model', title: 'Recover details in a single step.', text: 'TerraFix restores degraded Gaussian renderings using RGB, rendered opacity, and an input-view reference. A single-step diffusion transformer is adapted with pixel and perceptual losses, followed by adversarial continuation and EMA.', tags: ['One-step DiT', 'RGB + opacity + reference'] },
    weld: { kicker: 'One position, one fixed target set', title: 'Let the details become part of the world.', text: 'At each location, we restore six cubemap faces, hold those targets fixed, and take ten consecutive Gaussian updates. We then move to the next location and restore renderings of the updated scene. The main schedule uses 62 locations and 620 updates.', tags: ['Local target reuse', 'One shared Gaussian scene'] }
  };
  function selectMethod(button) {
    const content = methods[button.dataset.method];
    $$('[data-method]').forEach(b => { const active = b === button; b.classList.toggle('is-active', active); b.setAttribute('aria-selected', String(active)); b.tabIndex = active ? 0 : -1; });
    $('#methodKicker').textContent = content.kicker; $('#methodHeadline').textContent = content.title; $('#methodDescription').textContent = content.text;
    $('#methodTags').replaceChildren(...content.tags.map(tag => { const span = document.createElement('span'); span.textContent = tag; return span; }));
    $('#methodPanel').setAttribute('aria-labelledby', button.id);
  }
  $$('[data-method]').forEach(button => button.addEventListener('click', () => selectMethod(button)));
  function arrowTabs(selector, callback) {
    const tabs = $$(selector);
    tabs.forEach((tab, index) => tab.addEventListener('keydown', e => {
      const offset = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;
      if (!offset && !['Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[tabs.length - 1] : tabs[(index + offset + tabs.length) % tabs.length];
      callback(next); next.focus();
    }));
  }
  arrowTabs('[data-method]', selectMethod);
  const imageDialog = $('#imageDialog');
  const imageTitle = $('#imageTitle', imageDialog);
  const dialogImage = $('img', imageDialog);
  $$('[data-diagram-title]').forEach(button => {
    button.addEventListener('click', () => {
      const thumbnail = $('img', button);
      imageTitle.textContent = button.dataset.diagramTitle;
      dialogImage.alt = thumbnail.alt;
      dialogImage.src = thumbnail.currentSrc || thumbnail.src;
      imageDialog.showModal();
      imageDialog.scrollTop = 0;
      imageDialog.scrollLeft = 0;
    });
  });
  $('#closeDiagram').addEventListener('click', () => imageDialog.close());
  imageDialog.addEventListener('click', e => { if (e.target === imageDialog) imageDialog.close(); });

  const resultData = {
    panorama: { caption: 'Panoramic reconstruction at held-out validation views', headers: ['Method', 'PSNR ↑', 'SSIM ↑', 'LPIPS ↓', 'MUSIQ ↑'], rows: [['WRT', '18.09', '0.4847', '0.4783', '43.69'], ['VGGT-X', '12.92', '0.3391', '0.6777', '36.84'], ['GSFixer', '18.79', '0.5133', '0.3900', '49.60'], ['WRT + WM2', '18.39', '0.4827', '0.4415', '45.69'], ['VGGT-X + WM2', '18.93', '0.4903', '0.3926', '48.31'], ['TerraWeld', '21.04', '0.5921', '0.2674', '55.70']], note: 'Panoramic-track validation uses six held-out panorama centers per scene. PSNR, SSIM, and LPIPS measure agreement with generated validation images; MUSIQ measures visual quality. WM2 variants share camera-conditioned initial depths.' },
    perspective: { caption: 'Perspective reconstruction and exploration on the Hy-World 2.0 track', headers: ['Method', 'Validation MUSIQ ↑', 'Validation IQA ↑', 'Path MUSIQ ↑', 'Path IQA ↑'], rows: [['Hy-World 2.0', '56.68', '0.5215', '58.16', '0.5389'], ['VGGT-X + WM2', '54.22', '0.4796', '58.64', '0.5381'], ['WRT + WM2', '53.65', '0.4543', '55.34', '0.4825'], ['GSFixer', '58.63', '0.5246', '60.76', '0.5481'], ['TerraWeld', '62.08', '0.5752', '63.12', '0.5819']], note: 'The perspective track uses the same 50 scenes and follows the Hy-World 2.0 trajectory and WorldStereo configuration. Scores use 512 × 512 renderings. IQA denotes CLIP-IQA+. Exploration paths share the same camera poses across methods.' }
  };
  const panel = $('#resultsPanel');
  function updateScrollNote() {
    $('.scroll-note').hidden = panel.scrollWidth <= panel.clientWidth;
  }
  new ResizeObserver(updateScrollNote).observe($('#resultsTable'));
  window.addEventListener('resize', updateScrollNote);
  function selectResults(button) {
    const data = resultData[button.dataset.results];
    $$('[data-results]').forEach(b => { const active = b === button; b.classList.toggle('is-active', active); b.setAttribute('aria-selected', String(active)); b.tabIndex = active ? 0 : -1; });
    const table = $('#resultsTable');
    $('caption', table).textContent = data.caption;
    $('thead tr', table).replaceChildren(...data.headers.map(label => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; return th; }));
    $('tbody', table).replaceChildren(...data.rows.map(row => {
      const tr = document.createElement('tr'); const ours = row[0] === 'TerraWeld'; if (ours) tr.className = 'ours';
      row.forEach((label, index) => { const cell = document.createElement(index ? 'td' : 'th'); cell.textContent = label; if (!index) { cell.scope = 'row'; if (ours) { const badge = document.createElement('span'); badge.textContent = 'Ours'; cell.append(' ', badge); } } tr.append(cell); }); return tr;
    }));
    panel.scrollLeft = 0;
    updateScrollNote();
    $('#resultsNote').textContent = data.note; $('#resultsPanel').setAttribute('aria-labelledby', button.id);
  }
  $$('[data-results]').forEach(button => button.addEventListener('click', () => selectResults(button)));
  arrowTabs('[data-results]', selectResults);
  $('#copyCitation').addEventListener('click', async () => {
    const text = $('#citation').textContent;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const field = document.createElement('textarea'); field.value = text; field.style.position = 'fixed'; field.style.opacity = '0'; document.body.append(field); field.select(); ok = document.execCommand('copy'); field.remove();
    }
    $('#copyStatus').textContent = ok ? 'Citation copied to clipboard.' : 'Select the BibTeX text to copy the citation.';
    $('#copyCitation span').textContent = ok ? 'Copied' : 'Select text to copy';
    setTimeout(() => { $('#copyCitation span').textContent = 'Copy citation'; }, 2400);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cards.forEach(card => { $('video', card).pause(); card.classList.remove('is-playing'); });
    }
    syncHero();
  });
  syncHero();
})();
