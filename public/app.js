(() => {
  'use strict';

  const API = ((window.CAMILA_CONFIG || {}).SCRIPT_URL || '').trim();
  const DEMO = !API;

  /* ---------- Fotos ilustrativas (Unsplash) ---------- */
  const PHOTOS = {
    hero: 'photo-1589710751893-f9a6770ad71b',
    'volume brasileiro': 'photo-1639629509821-c54cdd984227',
    'volume egipcio': 'photo-1683719312734-e31de63957ab',
    'volume delicado': 'photo-1548902378-2ec44c906391',
    manutencao: 'photo-1772236617396-2f8460293c07',
    fallback: 'photo-1770999086860-143f54adf01b',
  };
  const unsplash = (id, w, h) =>
    `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}${h ? `&h=${h}` : ''}&q=70`;
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function serviceImage(s, w, h) {
    if (s.image) return s.image;
    const key = Object.keys(PHOTOS).find((k) => norm(s.name).includes(k));
    return unsplash(PHOTOS[key] || PHOTOS.fallback, w, h);
  }

  /* ---------- Utils ---------- */
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

  const WEEK_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const longDate = (s) => { const d = parseDate(s); return `${WEEK_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
  const shortDate = (s) => { const d = parseDate(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
  const duration = (min) => {
    const h = Math.floor(min / 60), m = min % 60;
    return h ? `${h}h${m ? pad(m) : ''}` : `${m} min`;
  };
  const endTime = (t, min) => {
    const [h, m] = t.split(':').map(Number);
    const e = h * 60 + m + min;
    return `${pad(Math.floor(e / 60) % 24)}:${pad(e % 60)}`;
  };
  const ICON = {
    clock: '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    cal: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="3.5" y="5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    user: '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 20c1.5-4 4.5-5.5 8-5.5s6.5 1.5 8 5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    note: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M5 4h10l4 4v12H5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 12h6M9 16h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  };

  /* ---------- API ---------- */
  async function apiGet(params) {
    if (DEMO) return mock.get(params);
    const res = await fetch(API + '?' + new URLSearchParams(params));
    if (!res.ok) throw new Error('Falha de conexão (' + res.status + ')');
    return res.json();
  }
  async function apiPost(body) {
    if (DEMO) return mock.post(body);
    // text/plain evita o "preflight" CORS, que o Apps Script não suporta
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('Falha de conexão (' + res.status + ')');
    return res.json();
  }

  /* ---------- Estado & navegação ---------- */
  const STEPS = ['welcome', 'service', 'date', 'time', 'info', 'review', 'done'];
  const state = {
    config: null, service: null, date: null, time: null,
    name: '', phone: '', notes: '',
    step: 'welcome', calMonth: null, slotsReq: 0, booked: null,
  };

  function canEnter(step) {
    switch (step) {
      case 'welcome': return true;
      case 'service': return !!state.config;
      case 'date': return !!state.service;
      case 'time': return !!(state.service && state.date);
      case 'info': return !!(state.service && state.date && state.time);
      case 'review': return canEnter('info') && state.name.length >= 2 && state.phone.length >= 10;
      case 'done': return !!state.booked;
      default: return false;
    }
  }

  function show(step, { push = true, back = false } = {}) {
    if (!canEnter(step)) step = STEPS.slice().reverse().find((s) => s !== 'done' && canEnter(s));
    state.step = step;
    document.querySelectorAll('.screen').forEach((s) => {
      const on = s.dataset.step === step;
      s.classList.toggle('active', on);
      s.classList.toggle('from-back', on && back);
    });

    const idx = STEPS.indexOf(step);
    const inFlow = idx >= 1 && idx <= 5;
    $('#topbar').hidden = !inFlow;
    $('#progress').hidden = !inFlow;
    if (inFlow) {
      $('#step-label').textContent = `${idx} de 5`;
      $('#progress-bar').style.width = `${(idx / 5) * 100}%`;
    }

    if (step === 'date') renderCalendar();
    if (step === 'time') loadSlots();
    if (step === 'review') renderReview();

    if (push) history.pushState({ step }, '', '#' + step);
    document.querySelector('.screens').scrollTop = 0;
    window.scrollTo(0, 0);
  }

  function next(step) { setTimeout(() => show(step), 180); }

  window.addEventListener('popstate', (e) => {
    const target = (e.state && e.state.step) || 'welcome';
    if (state.step === 'done' && target !== 'done') { resetBooking(); show('welcome', { push: false, back: true }); return; }
    show(target, { push: false, back: STEPS.indexOf(target) < STEPS.indexOf(state.step) });
  });
  $('#back').addEventListener('click', () => history.back());

  /* ---------- 1. Serviços ---------- */
  function renderServices() {
    const box = $('#services');
    box.innerHTML = '';
    if (!state.config.services.length) { box.append(el('p', 'empty', 'Nenhum serviço disponível no momento.')); return; }
    state.config.services.forEach((s) => {
      const b = el('button', 'service');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(state.service === s));
      b.innerHTML = `
        <img src="${esc(serviceImage(s, 200, 200))}" alt="" loading="lazy">
        <span>
          <span class="s-name">${esc(s.name)}</span>
          ${s.description ? `<span class="s-desc">${esc(s.description)}</span>` : ''}
          <span class="s-dur">${ICON.clock.replace(/20/g, '14')} ${esc(duration(s.duration))}</span>
        </span>`;
      b.addEventListener('click', () => {
        box.querySelectorAll('.service').forEach((x) => x.setAttribute('aria-checked', 'false'));
        b.setAttribute('aria-checked', 'true');
        if (state.service !== s) state.time = null;
        state.service = s;
        next('date');
      });
      box.append(b);
    });
  }

  /* ---------- 2. Calendário ---------- */
  function renderCalendar() {
    const days = new Set(state.config.days);
    const first = state.config.days[0] || state.config.today;
    const last = state.config.days[state.config.days.length - 1] || state.config.today;
    const today = parseDate(state.config.today);
    if (!state.calMonth) {
      const d = parseDate(state.date || first);
      state.calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
    }
    const m = state.calMonth;
    $('#date-sub').textContent = `${state.service.name} · ${duration(state.service.duration)}`;
    $('#cal-title').textContent = `${MONTHS[m.getMonth()]} ${m.getFullYear()}`;
    $('#cal-prev').disabled = m <= new Date(today.getFullYear(), today.getMonth(), 1);
    const lastD = parseDate(last);
    $('#cal-next').disabled = m >= new Date(lastD.getFullYear(), lastD.getMonth(), 1);

    const grid = $('#cal-grid');
    grid.innerHTML = '';
    for (let i = 0; i < m.getDay(); i++) grid.append(el('span'));
    const nDays = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= nDays; d++) {
      const ds = iso(new Date(m.getFullYear(), m.getMonth(), d));
      const ok = days.has(ds);
      const b = el('button', 'cal-day ' + (ok ? 'available' : 'off'), String(d));
      b.type = 'button';
      if (ds === state.config.today) b.classList.add('today');
      b.setAttribute('aria-label', longDate(ds) + (ok ? '' : ' (indisponível)'));
      if (ok) {
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(ds === state.date));
        b.addEventListener('click', () => {
          grid.querySelectorAll('[aria-checked]').forEach((x) => x.setAttribute('aria-checked', 'false'));
          b.setAttribute('aria-checked', 'true');
          if (state.date !== ds) state.time = null;
          state.date = ds;
          next('time');
        });
      } else {
        b.disabled = true;
      }
      grid.append(b);
    }
  }
  $('#cal-prev').addEventListener('click', () => { state.calMonth = new Date(state.calMonth.getFullYear(), state.calMonth.getMonth() - 1, 1); renderCalendar(); });
  $('#cal-next').addEventListener('click', () => { state.calMonth = new Date(state.calMonth.getFullYear(), state.calMonth.getMonth() + 1, 1); renderCalendar(); });

  /* ---------- 3. Horários ---------- */
  async function loadSlots() {
    const box = $('#times');
    const req = ++state.slotsReq;
    $('#time-sub').textContent = `${longDate(state.date)} · ${state.service.name}`;
    box.innerHTML = '<div class="loading"><span class="spinner"></span> Buscando horários livres…</div>';
    try {
      const r = await apiGet({ action: 'slots', date: state.date, service: state.service.name });
      if (req !== state.slotsReq) return;
      if (!r.ok) throw new Error(r.error || 'Erro ao buscar horários');
      box.innerHTML = '';
      if (!r.slots.length) {
        const e = el('div', 'empty', 'Esse dia já está sem horários para esse serviço. 💕<br>Que tal escolher outro dia?');
        const b = el('button', 'btn btn-ghost', 'Escolher outro dia');
        b.type = 'button';
        b.addEventListener('click', () => history.back());
        e.append(b);
        box.append(e);
        return;
      }
      const groups = [['Manhã', (t) => t < '12:00'], ['Tarde', (t) => t >= '12:00' && t < '18:00'], ['Noite', (t) => t >= '18:00']];
      groups.forEach(([label, fn]) => {
        const list = r.slots.filter(fn);
        if (!list.length) return;
        const sec = el('div', 'period', `<h3>${label}</h3>`);
        const grid = el('div', 'times');
        grid.setAttribute('role', 'radiogroup');
        grid.setAttribute('aria-label', label);
        list.forEach((t) => {
          const b = el('button', 'time', t);
          b.type = 'button';
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', String(t === state.time));
          b.addEventListener('click', () => {
            box.querySelectorAll('.time').forEach((x) => x.setAttribute('aria-checked', 'false'));
            b.setAttribute('aria-checked', 'true');
            state.time = t;
            next('info');
          });
          grid.append(b);
        });
        sec.append(grid);
        box.append(sec);
      });
    } catch (err) {
      if (req !== state.slotsReq) return;
      box.innerHTML = '';
      box.append(el('p', 'empty', 'Não foi possível carregar os horários. Verifique sua internet e tente novamente.'));
    }
  }

  /* ---------- 4. Dados ---------- */
  function maskPhone(v) {
    const d = v.replace(/\D/g, '').slice(0, 11);
    if (d.length <= 2) return d.length ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  $('#phone').addEventListener('input', (e) => { e.target.value = maskPhone(e.target.value); });
  $('#info-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = $('#info-error');
    state.name = $('#name').value.trim();
    state.phone = $('#phone').value.replace(/\D/g, '');
    state.notes = $('#notes').value.trim();
    if (state.name.length < 2) { err.textContent = 'Informe seu nome.'; err.hidden = false; $('#name').focus(); return; }
    if (state.phone.length < 10) { err.textContent = 'Informe seu WhatsApp com DDD.'; err.hidden = false; $('#phone').focus(); return; }
    err.hidden = true;
    try { localStorage.setItem('camila_cliente', JSON.stringify({ name: state.name, phone: $('#phone').value })); } catch (_) { /* ok */ }
    show('review');
  });

  /* ---------- 5. Revisão ---------- */
  function renderReview() {
    const s = state.service;
    $('#review-img').src = serviceImage(s, 900, 400);
    $('#review-body').innerHTML = `
      <h3>${esc(s.name)}</h3>
      <div class="review-row">${ICON.cal}<span><b>${esc(longDate(state.date))}</b><small>${esc(state.time)} às ${esc(endTime(state.time, s.duration))} · ${esc(duration(s.duration))}</small></span></div>
      <div class="review-row">${ICON.user}<span><b>${esc(state.name)}</b><small>${esc(maskPhone(state.phone))}</small></span></div>
      ${state.notes ? `<div class="review-row">${ICON.note}<span><small>${esc(state.notes)}</small></span></div>` : ''}`;
    $('#review-error').hidden = true;
  }

  $('#confirm').addEventListener('click', async () => {
    const btn = $('#confirm');
    const err = $('#review-error');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner light"></span> Confirmando…';
    try {
      const r = await apiPost({
        service: state.service.name, date: state.date, time: state.time,
        name: state.name, phone: state.phone, notes: state.notes, website: $('#website').value,
      });
      if (!r.ok) {
        err.textContent = r.error || 'Não foi possível agendar.';
        err.hidden = false;
        if (r.taken) {
          state.time = null;
          setTimeout(() => show('time', { back: true }), 1600);
        }
        return;
      }
      state.booked = r.booking;
      renderDone();
      history.replaceState({ step: 'done' }, '', '#done');
      show('done', { push: false });
    } catch (_) {
      err.textContent = 'Erro de conexão. Verifique sua internet e tente novamente.';
      err.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Confirmar agendamento';
    }
  });

  /* ---------- 6. Concluído ---------- */
  function renderDone() {
    const b = state.booked;
    const salon = state.config.salon;
    $('#done-details').innerHTML = `<strong>${esc(b.service)}</strong><br>${esc(longDate(b.date))} às <strong>${esc(b.time)}</strong>`;
    $('#done-msg').textContent = salon.confirmationMessage || '';
    const wa = $('#done-wa');
    if (salon.whatsapp) {
      const msg = `Olá, Camila! Acabei de agendar pelo site 💕\n\n*${b.service}*\n${shortDate(b.date)} às ${b.time}\nNome: ${b.name}\nCódigo: ${b.id}`;
      wa.href = `https://wa.me/55${salon.whatsapp}?text=${encodeURIComponent(msg)}`;
      wa.hidden = false;
    } else wa.hidden = true;
    const ig = $('#done-insta');
    ig.hidden = !salon.instagram;
    if (salon.instagram) ig.href = `https://instagram.com/${salon.instagram}`;
  }

  function resetBooking() {
    Object.assign(state, { service: null, date: null, time: null, notes: '', booked: null, calMonth: null });
    $('#notes').value = '';
  }
  $('#again').addEventListener('click', async () => {
    resetBooking();
    await loadConfig(); // atualiza dias disponíveis
    show('service');
  });

  /* ---------- Início ---------- */
  async function loadConfig() {
    const cfg = await apiGet({ action: 'config' });
    if (!cfg.ok) throw new Error(cfg.error || 'Erro ao carregar');
    state.config = cfg;
    renderServices();
  }

  async function init() {
    if (DEMO) $('#demo-banner').hidden = false;
    $('#hero-img').src = unsplash(PHOTOS.hero, 900, 900);
    $('#side-img').src = unsplash(PHOTOS.hero, 1400);

    try {
      const saved = JSON.parse(localStorage.getItem('camila_cliente') || 'null');
      if (saved) { $('#name').value = saved.name || ''; $('#phone').value = saved.phone || ''; }
    } catch (_) { /* ok */ }

    history.replaceState({ step: 'welcome' }, '', location.pathname + location.search);
    show('welcome', { push: false });

    const start = $('#start');
    try {
      await loadConfig();
      const s = state.config.salon;
      document.title = `${s.name} · Agende seu horário`;
      $('#salon-name').textContent = s.name;
      if (s.instagram) {
        $('#insta').href = `https://instagram.com/${s.instagram}`;
        $('#insta-handle').textContent = '@' + s.instagram;
        $('#insta').hidden = false;
      }
      start.disabled = false;
      $('#start-spinner').hidden = true;
      $('#start-text').textContent = 'Agendar meu horário';
    } catch (err) {
      console.error(err);
      $('#start-spinner').hidden = true;
      $('#start-text').textContent = 'Agenda indisponível';
      $('#load-error').textContent = 'Não foi possível carregar a agenda agora. Tente novamente em instantes.';
      $('#load-error').hidden = false;
    }
  }
  $('#start').addEventListener('click', () => show('service'));

  /* ---------- Modo demonstração (sem planilha) ---------- */
  const mock = (() => {
    const services = [
      { name: 'Volume Brasileiro', duration: 180, description: 'Fios em formato de Y: olhar marcado com volume leve e natural.' },
      { name: 'Volume Egípcio', duration: 180, description: 'Fios em formato de W: volume mais cheio e olhar marcante.' },
      { name: 'Volume Delicado', duration: 180, description: 'Efeito suave e natural, perfeito para o dia a dia.' },
      { name: 'Manutenção', duration: 90, description: 'Reposição dos fios para manter o volume (até 21 dias).' },
    ];
    // Mesmo horário padrão da planilha (aba Horários / Datas especiais)
    const HOURS = { 2: [1050, 1230, 1], 3: [600, 780, 1], 5: [540, 1140, 2], 6: [480, 840, 2] }; // [abre, fecha, vagas]
    const SPECIAL = { '2026-12-24': [540, 720, 1], '2026-12-25': null }; // null = fechado
    const rule = (date) => (date in SPECIAL ? SPECIAL[date] : HOURS[parseDate(date).getDay()] || null);
    const booked = {};
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const busyFor = (date) => (booked[date] = booked[date] || []);
    return {
      async get(p) {
        await wait(400);
        const now = new Date();
        if (p.action === 'config') {
          const days = [];
          for (let i = 0; i <= 30; i++) {
            const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
            const r = rule(iso(d));
            if (r && busyFor(iso(d)).length < r[2]) days.push(iso(d));
          }
          return {
            ok: true,
            salon: { name: 'Camila Lash', whatsapp: '', instagram: 'ca.milalash', address: '', confirmationMessage: 'Chegue com 5 minutos de antecedência e sem maquiagem nos olhos. 💕' },
            services, days, today: iso(now),
          };
        }
        if (p.action === 'slots') {
          const svc = services.find((s) => s.name === p.service);
          const r = rule(p.date);
          const busy = busyFor(p.date);
          if (!r || busy.length >= r[2]) return { ok: true, slots: [] };
          const [open, close] = r;
          const minStart = p.date === iso(now) ? now.getHours() * 60 + now.getMinutes() + 120 : -1;
          const slots = [];
          for (let t = open; t + svc.duration <= close; t += 30) {
            if (t < minStart) continue;
            if (!busy.some((b) => t < b.end && t + svc.duration > b.start)) slots.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
          }
          return { ok: true, slots };
        }
        return { ok: false, error: 'Ação inválida' };
      },
      async post(b) {
        await wait(800);
        const svc = services.find((s) => s.name === b.service);
        const start = toMin(b.time);
        busyFor(b.date).push({ start, end: start + svc.duration });
        return { ok: true, booking: { id: Math.random().toString(36).slice(2, 8).toUpperCase(), service: b.service, date: b.date, time: b.time, name: b.name } };
      },
    };
  })();

  init();
})();
