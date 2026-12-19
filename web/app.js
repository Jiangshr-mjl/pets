(function start() {
  'use strict';

  // A retried script may arrive out of order. Start only once the DOM and both dependencies are ready.
  if (document.readyState === 'loading' || !window.DeskPlayer || !window.DESK_PETS) {
    document.addEventListener('DOMContentLoaded', start);
    document.addEventListener('load', start, true);
    return;
  }
  document.removeEventListener('DOMContentLoaded', start);
  document.removeEventListener('load', start, true);

  const { Player, paint, motion } = window.DeskPlayer;
  const pets = Array.isArray(window.DESK_PETS) ? window.DESK_PETS : [];
  const normalize = text => text.normalize('NFKC').trim().toLocaleLowerCase();
  const keys = pets.map(pet => [pet.name, pet.alias].filter(Boolean).map(normalize));
  const direct = new URL(location.href);
  const $ = id => document.getElementById(id);
  const room = document.querySelector('.room');
  const dock = $('dock'), strip = $('actions'), field = $('field'), gallery = $('gallery');
  const download = $('download'), install = $('install'), copyPath = $('copy-path');
  const positionBar = dock.querySelector('.scroll-position');
  const input = $('query'), results = $('results');
  const compact = matchMedia('(max-width: 760px), (pointer: coarse)');
  const player = new Player(field, state => {
    for (const button of strip.children) button.setAttribute('aria-pressed', String(button.dataset.action === state));
  });
  let current = -1, requested = -1;
  let selection, active, portraits, retryNow;
  let noticeTimer, loadingTimer, stopThumbnail, arrival;
  let fitCovers = () => {};
  let closing = false;

  function message(text) {
    clearTimeout(noticeTimer);
    $('notice').textContent = text;
    $('notice').hidden = false;
    noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 2800);
  }

  function icon(button, name, title) {
    button.querySelector('use').setAttribute('href', '#' + name);
    button.setAttribute('aria-label', title);
    button.title = title;
  }

  if (/^Win/i.test(navigator.userAgentData?.platform || navigator.platform)) {
    $('install-path').textContent = '%USERPROFILE%\\.codex\\pets';
  }

  function hideInstall(restoreFocus = false) {
    if (install.hidden) return;
    install.hidden = true;
    download.setAttribute('aria-expanded', 'false');
    if (restoreFocus) download.focus({ preventScroll:true });
  }

  // Keep the link bound to the displayed character, including failed or superseded switches.
  function syncDownload(pending = current !== requested) {
    hideInstall();
    const pet = pets[current], pack = pet?.download;
    const available = pack && /^[A-Za-z0-9_-]+-Codex-V[1-9]\.zip$/.test(pack.file);
    download.hidden = !available;
    download.removeAttribute('href');
    download.removeAttribute('download');
    if (!available) return;
    download.setAttribute('aria-disabled', String(pending));
    download.setAttribute('aria-label', '下载桌宠 ' + pet.name);
    download.title = pending ? '正在切换桌宠' : '下载 ' + pet.name + ' · Codex ZIP · ' + (pack.bytes / 1e6).toFixed(2) + ' MB';
    if (pending) return;
    download.href = './downloads/' + pack.file;
    download.download = pack.file;
    $('install-folder').textContent = pack.id;
    $('install-name').textContent = pet.name;
  }

  download.addEventListener('click', event => {
    if (!download.hasAttribute('href') || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    icon(copyPath, 'copy', '复制安装路径');
    install.hidden = false;
    download.setAttribute('aria-expanded', 'true');
    $('announcement').textContent = pets[current].name + ' 的安装说明已展开';
  });
  $('close-install').addEventListener('click', () => hideInstall(true));
  copyPath.addEventListener('click', async () => {
    const target = $('install-path');
    try {
      await navigator.clipboard.writeText(target.textContent);
      icon(copyPath, 'check', '路径已复制');
      $('announcement').textContent = '已复制安装路径';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      message('已选中路径，请手动复制');
    }
  });
  function dismissInstall(event) {
    if (!install.hidden && !install.contains(event.target) && !download.contains(event.target)) hideInstall();
  }
  document.addEventListener('pointerdown', dismissInstall, true);
  document.addEventListener('focusin', dismissInstall);

  function pause(value) {
    player.pause(value);
    const button = $('autonomy');
    button.dataset.paused = value;
    icon(button, value ? 'play' : 'pause', value ? '恢复自由活动' : '暂停自由活动');
  }

  function visibility() {
    const suspended = document.hidden || gallery.open;
    if (suspended) stopThumbnail?.();
    player.suspend(suspended);
  }

  function syncFullscreen() {
    const active = Boolean(document.fullscreenElement);
    icon($('fullscreen'), active ? 'collapse' : 'expand', active ? '退出全屏' : '全屏');
  }

  if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
    $('fullscreen').hidden = false;
    $('fullscreen').addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        message('当前浏览器无法切换全屏');
      }
    });
    document.addEventListener('fullscreenchange', syncFullscreen);
  }
  $('autonomy').addEventListener('click', () => pause(!player.paused));
  motion.addEventListener('change', () => pause(motion.matches));
  document.addEventListener('visibilitychange', visibility);
  pause(motion.matches);
  visibility();

  // A request has no deadline. Only a confirmed failure starts the backoff.
  function loadImage(image, src, signal, { valid, ready, failed, retrying } = {}) {
    let failures = 0, pending;
    image.decoding = 'async';
    function retry() {
      if (signal.aborted || pending) return;
      pending = retryResource(src, ++failures, url => {
        pending = null;
        retrying?.();
        image.src = url;
      });
      failed?.(failures, pending.resume);
    }
    function detach() {
      pending?.cancel();
      image.onload = image.onerror = null;
      signal.removeEventListener('abort', cancel);
    }
    function cancel() {
      detach();
      image.removeAttribute('src');
    }
    signal.addEventListener('abort', cancel, { once:true });
    image.onerror = retry;
    image.onload = async () => {
      if (valid && !valid(image)) return retry();
      try { await image.decode?.(); } catch { retry(); return; }
      if (signal.aborted) return;
      detach();
      ready?.(image);
    };
    image.src = src;
  }

  function empty(text, retry) {
    $('initial-text').textContent = text;
    $('initial').hidden = false;
    $('retry').hidden = !retry;
  }

  function select(index, direction = 0) {
    if (selection && index === requested) return;
    selection?.abort();
    selection = retryNow = null;
    requested = index;
    syncDownload();
    const pet = pets[index];
    clearTimeout(loadingTimer);
    $('notice').hidden = true;
    $('loader').hidden = true;
    $('initial').hidden = true;
    const loading = index !== current || field.dataset.stage === 'first';
    field.setAttribute('aria-busy', String(loading));
    if (!loading) return;
    loadingTimer = setTimeout(() => { $('loader').hidden = false; }, 180);
    if (index === current) return;
    const controller = selection = new AbortController();
    function activate(sheet) {
      active?.abort();
      active = controller;
      selection = retryNow = null;
      $('initial').hidden = $('notice').hidden = true;
      field.dataset.stage = 'first';
      showPet(index, direction, sheet);
    }
    const events = {
      retrying() {
        if (selection !== controller) return;
        retryNow = null;
        $('retry').disabled = true;
      },
      failed(count, retry) {
        if (selection && selection !== controller) return;
        if (current < 0) {
          clearTimeout(loadingTimer);
          $('loader').hidden = true;
          retryNow = retry;
          $('retry').disabled = false;
          empty('正在自动重试…', true);
        } else if (count === 1) {
          syncDownload(false);
          message(current === index ? '正在自动重试加载动作' : '正在自动重试，可继续和当前桌宠玩');
        }
      },
      first(sheet) {
        // Show the initial pose immediately. During a switch the previous pet stays playable.
        if (current < 0) activate(sheet);
      },
      ready(sheet) {
        if (active !== controller) activate(sheet);
        renderActions(pet, sheet);
        field.dataset.stage = 'core';
        if (selection) return;
        clearTimeout(loadingTimer);
        $('loader').hidden = $('initial').hidden = $('notice').hidden = true;
        field.setAttribute('aria-busy', 'false');
      },
      complete() {
        if (active === controller) field.dataset.stage = 'full';
      }
    };
    if (window.streamPet && pet.packs?.length) {
      window.streamPet(pet, controller.signal, events);
    } else {
      loadImage(new Image(), pet.sheet, controller.signal, {
        ...events,
        valid: image => image.naturalWidth === pet.columns * pet.cell[0] && image.naturalHeight === pet.rows * pet.cell[1],
        ready(sheet) { events.ready(sheet); events.complete(); }
      });
    }
  }

  function showPet(index, direction, sheet) {
    const pet = pets[index];
    const first = current < 0;
    current = index;
    syncDownload();
    stopThumbnail?.();
    player.setPet(pet, sheet);
    $('autonomy').disabled = false;
    $('announcement').textContent = pet.name;
    if (gallery.open && !closing) markChoice();
    arrival?.cancel();
    if (!motion.matches && player.actor.animate) {
      const offset = first ? 0 : direction * Math.min(62, innerWidth * .08);
      arrival = player.actor.animate([
        { opacity: .15, translate: offset + 'px ' + (offset ? 0 : 12) + 'px' },
        { opacity: 1, translate: '0px 0px' }
      ], { duration: 330, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    }
    try { localStorage.setItem('desk-pets:last', pet.id); } catch { /* file mode may deny storage */ }
    if (direct.searchParams.has('pet')) {
      direct.searchParams.set('pet', pet.alias || pet.name);
      try { history.replaceState(null, '', direct); } catch { /* local file origin */ }
    }
  }

  function step(delta) {
    if (pets.length < 2) return;
    select((requested + delta + pets.length) % pets.length, delta);
  }

  $('prev').addEventListener('click', () => step(-1));
  $('next').addEventListener('click', () => step(1));
  $('retry').addEventListener('click', () => retryNow?.());

  function thumbnail(button, action, pet, sheet) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.aspectRatio = pet.cell.join(' / ');
    const cover = () => paint(canvas, sheet, pet, action.frames[action.cover]);
    const label = document.createElement('span');
    label.textContent = action.label;
    button.append(canvas, label);
    let timer, pending;
    const stop = () => {
      pending = null;
      clearTimeout(timer);
      if (stopThumbnail === stop) stopThumbnail = null;
      cover();
    };
    function start() {
      if (motion.matches || player.suspended) return;
      stopThumbnail?.();
      stopThumbnail = stop;
      let i = 0;
      const tick = () => {
        paint(canvas, sheet, pet, action.frames[i]);
        timer = setTimeout(tick, action.times[i]);
        i = (i + 1) % action.frames.length;
      };
      const frames = sheet.need?.(action.frames, false);
      if (!frames) return tick();
      pending = tick;
      frames.then(() => { if (pending === tick) tick(); });
    }
    button.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !e.buttons) start(); });
    button.addEventListener('pointerleave', stop);
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) start(); });
    button.addEventListener('blur', stop);
    return () => {
      if (stopThumbnail !== stop) cover();
      if (label.scrollWidth > label.clientWidth + 1) button.title = action.label;
      else button.removeAttribute('title');
    };
  }

  function renderActions(pet, sheet) {
    const list = document.createDocumentFragment();
    const covers = [];
    for (const action of pet.actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'action';
      button.dataset.action = action.state;
      button.setAttribute('aria-pressed', 'false');
      covers.push(thumbnail(button, action, pet, sheet));
      button.addEventListener('click', () => {
        player.preview(action);
        $('announcement').textContent = pet.name + '，' + action.label;
      });
      list.appendChild(button);
    }
    strip.replaceChildren(list);
    strip.scrollLeft = 0;
    dock.hidden = false;
    updateStrip();
    fitCovers = () => covers.forEach(render => render());
    fitCovers();
  }

  function updateStrip() {
    if (dock.hidden) return;
    const arrows = !compact.matches && strip.scrollWidth > dock.clientWidth + 1;
    $('earlier').hidden = $('later').hidden = !arrows;
    const before = strip.scrollLeft > 1;
    const after = strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 1;
    $('earlier').disabled = !before;
    $('later').disabled = !after;
    strip.classList.toggle('fade-left', before);
    strip.classList.toggle('fade-right', after);
    positionBar.hidden = !compact.matches || !(before || after);
    if (!positionBar.hidden) {
      const amount = Math.max(.15, strip.clientWidth / strip.scrollWidth);
      const progress = Math.min(1, Math.max(0, strip.scrollLeft / (strip.scrollWidth - strip.clientWidth)));
      positionBar.firstElementChild.style.width = amount * 100 + '%';
      positionBar.firstElementChild.style.transform = 'translateX(' + (1 - amount) * progress * 100 / amount + '%)';
    }
  }

  function scroll(delta) {
    strip.scrollBy({ left: delta * strip.clientWidth * .83, behavior: motion.matches ? 'instant' : 'smooth' });
  }

  $('earlier').addEventListener('click', () => scroll(-1));
  $('later').addEventListener('click', () => scroll(1));
  strip.addEventListener('scroll', updateStrip, { passive: true });
  new ResizeObserver(() => { updateStrip(); fitCovers(); }).observe(dock);
  compact.addEventListener('change', updateStrip);
  strip.addEventListener('wheel', e => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || strip.scrollWidth <= strip.clientWidth) return;
    e.preventDefault();
    strip.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 18 : 1);
  }, { passive: false });

  // Native touch panning keeps its momentum. On a mouse, only capture after a real drag.
  let pan, skipClick = false;
  strip.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    skipClick = false;
    pan = { id: e.pointerId, x: e.clientX, y: e.clientY, left: strip.scrollLeft };
  });
  strip.addEventListener('pointermove', e => {
    if (e.pointerId !== pan?.id) return;
    const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
    if (!skipClick && Math.hypot(dx, dy) < 7) return;
    skipClick = true;
    if (e.pointerType !== 'mouse' || strip.scrollWidth <= strip.clientWidth) return;
    if (!strip.hasPointerCapture(e.pointerId)) {
      strip.setPointerCapture(e.pointerId);
      strip.classList.add('drag-scroll');
      stopThumbnail?.();
    }
    strip.scrollLeft = pan.left - dx;
  });
  function endPan(e) {
    if (e.pointerId !== pan?.id) return;
    pan = null;
    strip.classList.remove('drag-scroll');
  }
  window.addEventListener('pointerup', endPan);
  window.addEventListener('pointercancel', endPan);
  strip.addEventListener('click', e => {
    if (e.detail && skipClick) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  function markChoice() {
    for (const choice of results.children) {
      const selected = Number(choice.dataset.index) === current;
      choice.setAttribute('aria-current', String(selected));
      const check = choice.querySelector('svg');
      if (!selected) check?.remove();
      else if (!check) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS(svg.namespaceURI, 'use');
        use.setAttribute('href', '#check');
        svg.appendChild(use);
        choice.appendChild(svg);
      }
    }
  }

  function search() {
    portraits?.abort();
    portraits = new AbortController();
    const value = normalize(input.value);
    const list = document.createDocumentFragment();
    pets.forEach((pet, index) => {
      if (!keys[index].some(key => key.includes(value))) return;
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'choice';
      choice.dataset.index = index;
      const face = new Image();
      face.alt = '';
      face.draggable = false;
      face.loading = 'lazy';
      loadImage(face, pet.avatar, portraits.signal, {
        failed: () => { face.style.visibility = 'hidden'; },
        ready: () => { face.style.visibility = ''; }
      });
      const name = document.createElement('span');
      name.dir = 'auto';
      name.textContent = pet.name;
      choice.append(face, name);
      choice.addEventListener('click', () => dismiss(index));
      list.appendChild(choice);
    });
    results.replaceChildren(list);
    results.scrollTop = 0;
    markChoice();
    $('no-results').hidden = Boolean(results.childElementCount);
    $('clear').hidden = !input.value;
  }

  function browse() {
    if (!pets.length || gallery.open) return;
    input.value = '';
    search();
    gallery.showModal();
    visibility();
    if (!compact.matches) input.focus({ preventScroll: true });
    results.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  function dismiss(index) {
    if (closing || !gallery.open) return;
    closing = true;
    gallery.classList.add('closing');
    const finish = () => {
      portraits?.abort();
      gallery.close();
      gallery.classList.remove('closing');
      closing = false;
      visibility();
      if (Number.isInteger(index)) select(index, Math.sign(index - current));
    };
    if (motion.matches) finish();
    else setTimeout(finish, 160);
  }

  $('browse').addEventListener('click', browse);
  $('dismiss').addEventListener('click', () => dismiss());
  gallery.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  gallery.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); dismiss(); }
  });
  gallery.addEventListener('click', e => { if (e.target === gallery) dismiss(); });
  input.addEventListener('input', search);
  input.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Enter') results.firstElementChild?.click();
    if (e.key === 'ArrowDown') { e.preventDefault(); results.firstElementChild?.focus(); }
  });
  $('clear').addEventListener('click', () => {
    input.value = '';
    search();
    input.focus();
  });
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Escape' && !install.hidden) {
      e.preventDefault();
      hideInstall(true);
      return;
    }
    const arrow = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (e.target.closest('.action, .choice')) {
      const item = e.target;
      const set = item.parentElement;
      const choices = [...set.children];
      let index = choices.indexOf(item);
      if (arrow) index += arrow;
      else if (e.key === 'Home') index = 0;
      else if (e.key === 'End') index = choices.length - 1;
      else if (set === results && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
        const columns = getComputedStyle(results).gridTemplateColumns.split(' ').length;
        index += columns * (e.key === 'ArrowUp' ? -1 : 1);
        if (index < 0) { e.preventDefault(); input.focus(); return; }
      } else return;
      e.preventDefault();
      const next = choices[(index + choices.length) % choices.length];
      next.focus({ preventScroll: true });
      next.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    } else if (!gallery.open && arrow && pets.length > 1) {
      e.preventDefault();
      step(arrow);
    }
  });

  room.classList.toggle('many', pets.length > 1);
  $('prev').hidden = $('next').hidden = pets.length < 2;
  $('browse').disabled = !pets.length;
  if (pets.length) {
    // A tab can still have the previous HTML during a Pages rollout.
    select(window.initialPet?.(pets) ?? 0);
  } else {
    field.setAttribute('aria-busy', 'false');
    empty('暂时没有可展示的桌宠', false);
  }
})();
