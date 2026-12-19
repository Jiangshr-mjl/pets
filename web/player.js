(() => {
  'use strict';

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const svgNS = 'http://www.w3.org/2000/svg';
  const bearings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const sectors = (dx, dy, count) =>
    (Math.round(Math.atan2(dx, -dy) * count / (Math.PI * 2)) + count) % count;

  // Use the original cell, including its transparent margins. All frames share a baseline.
  function paint(canvas, sheet, pet, frame) {
    const [w, h] = pet.cell;
    const [i] = frame;
    const image = sheet.cells ? sheet.cells.get(i).image : sheet;
    if (!image) return;
    // Sample onto the physical target pixels once, especially for the small dock previews.
    const scale = Math.min(2, (canvas.clientHeight || h) * devicePixelRatio / h);
    const width = Math.round(w * scale), height = Math.round(h * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, width, height);
    // Read the original cell directly, without a second canvas resampling step.
    ctx.drawImage(image, i % pet.columns * w, Math.floor(i / pet.columns) * h, w, h, 0, 0, width, height);
  }

  class Player {
    constructor(field, onPreview) {
      this.field = field;
      this.actor = field.querySelector('#actor');
      this.name = field.querySelector('#pet-name');
      this.button = field.querySelector('#pet');
      this.canvas = field.querySelector('canvas');
      this.shadow = field.querySelector('.shade');
      this.effects = field.querySelector('#effects');
      this.onPreview = onPreview;
      this.paused = motion.matches;
      this.suspended = false;
      this.watchSize = new ResizeObserver(() => this.layout());
      this.watchSize.observe(field);
      field.addEventListener('pointerdown', e => this.down(e));
      field.addEventListener('pointermove', e => this.move(e));
      field.addEventListener('pointerup', e => this.up(e));
      field.addEventListener('pointercancel', e => this.cancel(e));
      field.addEventListener('lostpointercapture', e => this.cancel(e));
      field.addEventListener('pointerleave', () => this.leave());
      field.addEventListener('contextmenu', e => e.preventDefault());
      field.addEventListener('dragstart', e => e.preventDefault());
      this.button.addEventListener('click', e => {
        if (e.detail === 0 && !e.pointerType && this.pet && !this.suspended) this.tap();
      });
      this.button.addEventListener('keydown', e => {
        if (!this.pet || this.suspended) return;
        const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (Object.hasOwn(offsets, e.key)) {
          e.preventDefault();
          const [dx, dy] = offsets[e.key];
          this.go(this.x + dx * this.width * .55, this.y + dy * this.height * .44, false);
        } else if (e.key === ' ' && e.shiftKey) {
          e.preventDefault();
          if (!e.repeat) this.treat();
        }
      });
    }

    setPet(pet, sheet) {
      this.cancel();
      this.leave();
      this.effects.replaceChildren();
      this.pet = pet;
      this.sheet = sheet;
      this.actions = new Map(pet.actions.map(a => [a.state, a]));
      this.idle = this.actions.get('idle');
      // The standing pose and the look strip may use more bottom padding than
      // the action rows. Ground them once per strip, preserving every jump.
      const ground = Math.max(...this.idle.frames.map(frame => frame[4]));
      this.shadow.style.bottom = Math.max(-.2, 100 * (1 - ground / pet.cell[1]) - 3.5) + '%';
      this.stillOffset = pet.neutral ? ground - pet.neutral[4] : 0;
      this.lookOffset = pet.looks.length ? ground - Math.max(...pet.looks.map(frame => frame[4])) : 0;
      this.frameOffset = null;
      this.frame = null;
      this.name.textContent = pet.name;
      this.name.title = pet.name;
      this.button.setAttribute('aria-label', '逗逗 ' + pet.name);
      this.actor.hidden = false;
      this.field.dataset.pet = pet.id;
      this.turn = 0;
      this.layout(true);
      this.rest(5600);
    }

    layout(reset = false) {
      if (!this.pet) return;
      const area = this.field.getBoundingClientRect();
      const [w, h] = this.pet.cell;
      const previous = this.bounds;
      const foot = this.name.offsetHeight + this.name.offsetTop - this.actor.offsetHeight;
      const room = Math.max(24, area.height - foot - 8);
      this.height = Math.floor(Math.min(422, innerHeight * .408, area.width * .755 * h / w, room * .79));
      this.width = this.height * w / h;
      this.actor.style.width = this.width + 'px';
      this.actor.style.height = this.height + 'px';
      if (this.frame) paint(this.canvas, this.sheet, this.pet, this.frame);
      const minX = Math.min(area.width / 2, this.width / 2 + 3);
      const minY = this.height / 2 + 3;
      this.bounds = { minX, minY, maxX: area.width - minX, maxY: Math.max(minY, area.height - minY - foot) };
      const b = this.bounds;
      const ratio = (n, a, z) => z > a ? (n - a) / (z - a) : .5;
      const u = reset ? .5 : ratio(this.x, previous.minX, previous.maxX);
      const v = reset ? .43 : ratio(this.y, previous.minY, previous.maxY);
      this.place(b.minX + u * (b.maxX - b.minX), b.minY + v * (b.maxY - b.minY));
      if (this.trip) this.rest();
    }

    place(x, y) {
      const b = this.bounds;
      this.x = clamp(x, b.minX, b.maxX);
      this.y = clamp(y, b.minY, b.maxY);
      this.actor.style.setProperty('--x', Math.round(this.x - this.width / 2) + 'px');
      this.actor.style.setProperty('--y', Math.round(this.y - this.height / 2) + 'px');
    }

    draw(frame, state) {
      if (this.frame === frame) return;
      this.frame = frame;
      this.actor.dataset.frame = frame[0];
      this.actor.dataset.action = state;
      const offset = state === 'neutral' ? this.stillOffset : state === 'look' ? this.lookOffset : 0;
      if (offset !== this.frameOffset) {
        this.canvas.style.transform = offset ? 'translateY(' + offset * 100 / this.pet.cell[1] + '%)' : '';
        this.frameOffset = offset;
      }
      paint(this.canvas, this.sheet, this.pet, frame);
    }

    // One scheduled frame per player. A mode change invalidates the previous sequence.
    enter(mode) {
      this.waiting = null;
      this.actor.removeAttribute('aria-busy');
      clearTimeout(this.timer);
      cancelAnimationFrame(this.raf);
      clearTimeout(this.hoverTimer);
      this.next = this.trip = null;
      if (this.mode === 'preview') this.onPreview(null);
      this.actor.dataset.mode = this.mode = mode;
    }

    // The timing of an action starts when all of its frames are available.
    // A newer gesture or a different pet always supersedes an earlier wait.
    whenReady(frames, run, urgent = true) {
      const pending = this.sheet.need?.(frames, urgent);
      if (!pending) return run();
      this.waiting = run;
      this.actor.setAttribute('aria-busy', 'true');
      pending.then(() => {
        if (this.waiting !== run) return;
        this.waiting = null;
        this.actor.removeAttribute('aria-busy');
        run();
      });
    }

    after(ms, step) {
      clearTimeout(this.timer);
      this.next = step;
      this.due = (this.suspended ? this.stopped : performance.now()) + ms;
      if (!this.suspended) this.timer = setTimeout(step, ms);
    }

    suspend(value) {
      if (value === this.suspended) return;
      if (value) {
        this.cancel();
        this.leave();
        this.stopped = performance.now();
        clearTimeout(this.timer);
        cancelAnimationFrame(this.raf);
      } else {
        if (this.trip) {
          this.trip.start += performance.now() - this.stopped;
          this.raf = requestAnimationFrame(t => this.advance(t));
        }
        if (this.next) {
          this.due += performance.now() - this.stopped;
          this.timer = setTimeout(this.next, Math.max(0, this.due - performance.now()));
        }
      }
      this.suspended = value;
      this.field.classList.toggle('suspended', value);
    }

    pause(value) {
      this.paused = value;
      this.field.classList.toggle('paused', value);
      if (!this.pet) return;
      if (this.mode === 'rest' || (value && (['sleep', 'doze', 'auto'].includes(this.mode) || this.trip?.auto))) {
        this.rest();
      }
    }

    rest(delay = 3500 + Math.random() * 2600) {
      this.enter('rest');
      const still = this.pet.neutral;
      this.draw(still ?? this.idle.frames[0], still ? 'neutral' : 'idle');
      if (!this.paused) this.after(delay, () => this.spontaneous());
    }

    spontaneous() {
      if (this.pointer) return this.rest(2200);
      const turn = this.turn++ % 6;
      if (turn === 0 || turn === 4) {
        if (!this.pet.sleep) return this.play(this.idle, 'auto');
        const { rest } = this.pet.sleep;
        this.enter('doze');
        let i = 0;
        const nod = () => {
          this.draw(this.idle.frames[i], 'idle');
          if (i++ < rest) return this.after(190, nod);
          this.enter('sleep');
          this.after(3100 + Math.random() * 1450, () => this.wake(false));
        };
        this.whenReady(this.idle.frames, nod, false);
      } else if (turn === 1 || turn === 3 || turn === 5) {
        const b = this.bounds;
        const sign = this.x >= (b.minX + b.maxX) / 2 ? -1 : 1;
        const u = turn === 3 ? .5 : .5 + sign * (.15 + .16 * Math.random());
        const v = turn === 3 ? .43 : .25 + Math.random() * .49;
        this.go(b.minX + u * (b.maxX - b.minX), b.minY + v * (b.maxY - b.minY), true);
      } else {
        const state = Math.random() < .5 ? 'waiting' : this.pet.gestures?.tap || 'waving';
        this.play(this.actions.get(state) || this.idle, 'auto');
      }
    }

    play(action, mode, rounds = 1) {
      this.enter(mode);
      if (mode === 'preview') this.onPreview(action.state);
      let step = 0;
      const tick = () => {
        if (step >= action.frames.length * rounds) return this.rest();
        const i = step++ % action.frames.length;
        this.draw(action.frames[i], action.state);
        this.after(action.times[i], tick);
      };
      this.whenReady(action.frames, tick, mode !== 'auto');
    }

    preview(action) {
      if (this.suspended || !this.pet) return;
      this.cancel();
      this.leave();
      this.effects.replaceChildren();
      this.play(action, 'preview', action.times.reduce((a, b) => a + b, 0) < 900 ? 3 : 2);
    }

    tap() {
      if (this.mode === 'sleep' || this.mode === 'doze') return this.wake(true);
      this.react('love');
      this.play(this.actions.get(this.pet.gestures?.tap || 'waving') || this.idle, 'tap');
    }

    wake(tapped) {
      if (tapped) this.react('spark');
      const custom = this.actions.get(this.pet.gestures?.wake);
      if (custom) return this.play(custom, 'wake');
      this.enter('wake');
      const frames = this.idle.frames;
      const start = this.pet.sleep.wake;
      this.whenReady(frames, () => {
        this.draw(frames[start], 'idle');
        this.after(tapped ? 740 : 420, () => {
          this.draw(frames[Math.min(start + 1, frames.length - 1)], 'idle');
          this.after(330, () => this.rest());
        });
      });
    }

    treat() {
      if (this.mode === 'sleep' || this.mode === 'doze') return this.wake(true);
      this.react('love');
      this.play(this.actions.get(this.pet.gestures?.hold || 'jumping') || this.actions.get('waving') || this.idle, 'hold');
    }

    look(p) {
      if (!['rest', 'look', 'auto'].includes(this.mode)) return;
      const looks = this.pet.looks;
      if (!looks.length) return;
      const dx = p.x - this.x, dy = p.y - this.y;
      if (Math.hypot(dx, dy) < this.width * .105) {
        if (this.mode === 'look') this.rest();
        return;
      }
      if (this.mode !== 'look') this.enter('look');
      this.gaze = looks[sectors(dx, dy, looks.length)];
      if (!this.waiting) this.whenReady([this.gaze], () => this.draw(this.gaze, 'look'));
      this.after(1300, () => this.rest());
    }

    heading(dx, dy) {
      const direction = bearings[sectors(dx, dy, 8)];
      const side = dx < 0 ? 'left' : 'right';
      const custom = this.pet.gestures?.[side];
      return this.actions.get('drag-' + direction) || this.actions.get(custom || 'running-' + side) ||
        this.actions.get('running') || this.idle;
    }

    roll(action) {
      if (this.rolling === action) return;
      this.enter('drag');
      this.rolling = action;
      let i = 0;
      const tick = () => {
        this.draw(action.frames[i], action.state);
        const ms = action.times[i];
        i = (i + 1) % action.frames.length;
        this.after(ms, tick);
      };
      this.whenReady(action.frames, tick);
    }

    go(x, y, auto) {
      const b = this.bounds;
      const tx = clamp(x, b.minX, b.maxX), ty = clamp(y, b.minY, b.maxY);
      const dx = tx - this.x, dy = ty - this.y;
      const distance = Math.hypot(dx, dy);
      if (!auto && !motion.matches) this.mark('ripple', x, y);
      if (distance < 4 || motion.matches && !auto) {
        this.place(tx, ty);
        return this.rest();
      }
      this.enter('travel');
      const action = this.heading(dx, dy);
      const cycle = action.times.reduce((a, b) => a + b, 0);
      const speed = auto ? .36 : .75;
      const duration = clamp(distance / speed + 290, auto ? 890 : 470, auto ? 1860 : 1400);
      const rounds = clamp(Math.round(duration / cycle), 1, 3);
      this.whenReady(action.frames, () => {
        if (auto && this.paused) return this.rest();
        const start = this.suspended ? this.stopped : performance.now();
        this.trip = { x: this.x, y: this.y, dx, dy, auto, action, duration, cycle, rounds, start };
        this.draw(action.frames[0], action.state);
        if (!this.suspended) this.raf = requestAnimationFrame(t => this.advance(t));
      }, !auto);
    }

    advance(now) {
      const trip = this.trip;
      if (!trip) return;
      const t = clamp((now - trip.start) / trip.duration, 0, 1);
      const progress = t * t * (3 - 2 * t);
      this.place(trip.x + trip.dx * progress, trip.y + trip.dy * progress);
      if (t === 1) return this.rest();
      // Keep a whole number of rolls in the trip, even on a short phone screen.
      const { action, cycle, rounds } = trip;
      let at = ((t + progress) * .5 * rounds % 1) * cycle;
      let i = 0;
      while (i < action.times.length - 1 && at >= action.times[i]) at -= action.times[i++];
      this.draw(action.frames[i], action.state);
      this.raf = requestAnimationFrame(t => this.advance(t));
    }

    mark(type, x, y, drift = 0) {
      const ripple = type === 'ripple';
      const el = ripple ? document.createElement('i') : document.createElementNS(svgNS, 'svg');
      if (ripple) el.className = 'ripple';
      else {
        el.setAttribute('class', type === 'love' ? 'reaction' : 'reaction glint');
        const use = document.createElementNS(svgNS, 'use');
        use.setAttribute('href', '#' + type);
        el.appendChild(use);
      }
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.setProperty('--drift', drift + 'px');
      this.effects.appendChild(el);
      el.addEventListener('animationend', () => el.remove(), { once: true });
      setTimeout(() => el.remove(), 1250);
    }

    react(type) {
      if (motion.matches) return;
      this.mark(type, this.x + this.width * .31, this.y - this.height * .27, 13);
      this.mark('spark', this.x - this.width * .36, this.y - this.height * .14, -10);
    }

    point(e) {
      const box = this.field.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    }

    hits(p) {
      const [, left, top, right, bottom] = this.frame;
      const scale = this.height / this.pet.cell[1];
      const px = p.x - (this.x - this.width / 2);
      const py = p.y - (this.y - this.height / 2) - this.frameOffset * scale;
      return px >= left * scale - 5 && px <= right * scale + 5 && py >= top * scale - 5 && py <= bottom * scale + 5;
    }

    leave() {
      clearTimeout(this.hoverTimer);
      this.inside = false;
    }

    down(e) {
      if (!this.pet || this.suspended || this.pointer || e.button !== 0 || !e.isPrimary) return;
      this.leave();
      const p = this.point(e);
      const g = this.pointer = { id: e.pointerId, body: this.hits(p), from: p, last: p, x: this.x, y: this.y };
      this.field.setPointerCapture(e.pointerId);
      if (g.body) {
        if (this.mode === 'travel') this.rest();
        this.holdTimer = setTimeout(() => {
          if (g !== this.pointer || g.moved) return;
          g.held = true;
          this.treat();
        }, 530);
      }
    }

    move(e) {
      if (!this.pet || this.suspended || !e.isPrimary) return;
      const p = this.point(e);
      const g = this.pointer;
      if (!g) {
        if (e.pointerType === 'touch' || e.buttons) return;
        if (!this.hits(p)) {
          this.leave();
          this.look(p);
        } else if (!this.inside && ['rest', 'look', 'auto'].includes(this.mode)) {
          this.inside = true;
          if (this.mode === 'look') this.rest();
          this.hoverTimer = setTimeout(() => {
            if (this.inside && !this.pointer && !this.suspended) this.treat();
          }, 690);
        }
        return;
      }
      if (g.id !== e.pointerId) return;
      const dx = p.x - g.from.x, dy = p.y - g.from.y;
      if (!g.moved) {
        if (Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 10 : 6)) return;
        clearTimeout(this.holdTimer);
        g.moved = true;
        if (g.body) {
          this.enter('drag');
          this.rolling = null;
        }
      }
      if (!g.body) return this.look(p);
      const mx = p.x - g.last.x, my = p.y - g.last.y;
      if (!this.rolling || Math.hypot(mx, my) > 4) {
        this.roll(this.heading(mx, my));
        g.last = p;
      }
      this.place(g.x + dx, g.y + dy);
    }

    up(e) {
      if (!this.pointer || this.pointer.id !== e.pointerId) return;
      const g = this.pointer;
      this.release();
      if (g.moved) {
        if (g.body) this.rest(4900);
      } else if (!g.held) {
        if (g.body) this.tap();
        else this.go(g.from.x, g.from.y, false);
      }
    }

    release() {
      const id = this.pointer.id;
      this.pointer = null;
      clearTimeout(this.holdTimer);
      if (this.field.hasPointerCapture(id)) this.field.releasePointerCapture(id);
    }

    cancel(e) {
      if (!this.pointer || e && this.pointer.id !== e.pointerId) return;
      this.release();
      if (this.mode === 'drag') this.rest();
    }
  }

  window.DeskPlayer = { Player, paint, motion };
})();
