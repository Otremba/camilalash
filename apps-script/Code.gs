/**
 * Camila Lash — Backend de agendamento (Google Apps Script)
 *
 * Este script fica "dentro" da planilha do Google e funciona como a API do site.
 *  - GET  ?action=config               -> dados do salão, serviços e dias disponíveis
 *  - GET  ?action=slots&date=&service= -> horários livres de um dia para um serviço
 *  - POST {service,date,time,name,phone,notes} -> cria o agendamento
 *
 * Primeira vez: rode a função `setup` (menu Executar) para criar as abas.
 */

const SHEET = {
  BOOKINGS: 'Agendamentos',
  SERVICES: 'Serviços',
  HOURS: 'Horários',
  BLOCKS: 'Bloqueios',
  SPECIAL: 'Datas especiais',
  CONFIG: 'Configuração',
};

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const CANCELLED = ['cancelado', 'cancelada'];

const BOOKING_HEADERS = ['ID', 'Criado em', 'Data', 'Hora', 'Duração (min)', 'Serviço',
  'Cliente', 'Telefone', 'Observações', 'Status'];

/* ------------------------------------------------------------------ */
/*  Setup                                                             */
/* ------------------------------------------------------------------ */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('America/Sao_Paulo');

  createSheet_(ss, SHEET.BOOKINGS, BOOKING_HEADERS, [], ['C:D', 'H:H']);

  createSheet_(ss, SHEET.SERVICES,
    ['Serviço', 'Duração (min)', 'Descrição', 'Foto (URL, opcional)', 'Ativo'],
    [
      ['Volume Brasileiro', 180, 'Fios em formato de Y: olhar marcado com volume leve e natural.', '', 'Sim'],
      ['Volume Egípcio', 180, 'Fios em formato de W: volume mais cheio e olhar marcante.', '', 'Sim'],
      ['Volume Delicado', 180, 'Efeito suave e natural, perfeito para o dia a dia.', '', 'Sim'],
      ['Manutenção', 90, 'Reposição dos fios para manter o volume (até 21 dias).', '', 'Sim'],
    ]);

  createSheet_(ss, SHEET.HOURS,
    ['Dia', 'Aberto', 'Abre', 'Fecha', 'Pausa início', 'Pausa fim', 'Vagas no dia'],
    [
      ['Domingo', 'Não', '', '', '', '', ''],
      ['Segunda', 'Não', '', '', '', '', ''],
      ['Terça', 'Sim', '17:30', '20:30', '', '', 1],
      ['Quarta', 'Sim', '10:00', '13:00', '', '', 1],
      ['Quinta', 'Não', '', '', '', '', ''],
      ['Sexta', 'Sim', '09:00', '19:00', '', '', 2],
      ['Sábado', 'Sim', '08:00', '14:00', '', '', 2],
    ], ['C:F']);

  createSheet_(ss, SHEET.SPECIAL,
    ['Data', 'Aberto', 'Abre', 'Fecha', 'Vagas no dia', 'Observação'],
    [
      ['2026-12-24', 'Sim', '09:00', '12:00', 1, 'Véspera de Natal: só de manhã'],
      ['2026-12-25', 'Não', '', '', '', 'Natal: fechado'],
    ], ['A:A', 'C:D']);

  createSheet_(ss, SHEET.BLOCKS,
    ['Data', 'Início', 'Fim', 'Motivo (deixe Início vazio para bloquear o dia todo)'],
    [], ['A:C']);

  createSheet_(ss, SHEET.CONFIG, ['Chave', 'Valor', 'Explicação'], [
    ['nome_salao', 'Camila Lash', 'Nome exibido no site'],
    ['intervalo_min', 30, 'De quantos em quantos minutos os horários aparecem'],
    ['antecedencia_min_horas', 2, 'Antecedência mínima para agendar (horas)'],
    ['dias_max', 30, 'Até quantos dias à frente a cliente pode agendar'],
    ['whatsapp', '', 'WhatsApp do salão com DDD, ex: 11987654321'],
    ['instagram', 'ca.milalash', 'Usuário do Instagram (sem @)'],
    ['endereco', '', 'Endereço exibido no site'],
    ['email_notificacao', '', 'E-mail que recebe aviso a cada novo agendamento (opcional)'],
    ['mensagem_confirmacao', 'Chegue com 5 minutos de antecedência e sem maquiagem nos olhos. 💕', 'Texto mostrado após agendar'],
  ], ['B:B']);

  const sheet1 = ss.getSheetByName('Página1') || ss.getSheetByName('Sheet1');
  if (sheet1 && ss.getSheets().length > 1 && sheet1.getLastRow() === 0) ss.deleteSheet(sheet1);

  safeAlert_('Planilha pronta! Agora implante como App da Web (Implantar > Nova implantação).');
}

function createSheet_(ss, name, headers, rows, textColumns) {
  let sh = ss.getSheetByName(name);
  if (sh) return sh; // não sobrescreve dados existentes
  sh = ss.insertSheet(name);
  (textColumns || []).forEach(a1 => sh.getRange(a1).setNumberFormat('@'));
  sh.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setBackground('#f3e3e0').setFontColor('#5a3a3a');
  if (rows.length) {
    sh.getRange(2, 1, rows.length, headers.length)
      .setValues(rows.map(r => r.map(v => (typeof v === 'number' ? v : String(v)))));
  }
  sh.setFrozenRows(1);
  sh.autoResizeColumns(1, headers.length);
  return sh;
}

function safeAlert_(msg) {
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}

/* ------------------------------------------------------------------ */
/*  Web app endpoints                                                 */
/* ------------------------------------------------------------------ */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.action === 'config') return json_(getPublicConfig_());
    if (p.action === 'slots') return json_({ ok: true, slots: getSlots_(p.date, p.service) });
    return json_({ ok: false, error: 'Ação inválida.' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return json_(createBooking_(data));
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ */
/*  Leitura da planilha                                               */
/* ------------------------------------------------------------------ */

function tz_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'America/Sao_Paulo';
}

function rows_(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
}

function getConfig_() {
  const conf = {};
  rows_(SHEET.CONFIG).forEach(r => { if (r[0]) conf[String(r[0]).trim()] = r[1]; });
  return {
    nome_salao: conf.nome_salao || 'Camila Lash',
    intervalo_min: Number(conf.intervalo_min) || 30,
    antecedencia_min_horas: Number(conf.antecedencia_min_horas) || 0,
    dias_max: Number(conf.dias_max) || 30,
    whatsapp: String(conf.whatsapp || '').replace(/\D/g, ''),
    instagram: String(conf.instagram || '').replace(/^@/, '').trim(),
    endereco: String(conf.endereco || ''),
    email_notificacao: String(conf.email_notificacao || '').trim(),
    mensagem_confirmacao: String(conf.mensagem_confirmacao || ''),
  };
}

function isYes_(v) {
  return ['sim', 's', 'yes', 'true', '1', 'x'].indexOf(String(v).trim().toLowerCase()) !== -1 || v === true;
}

function getServices_() {
  return rows_(SHEET.SERVICES)
    .filter(r => r[0] && isYes_(r[4]))
    .map(r => ({
      name: String(r[0]).trim(),
      duration: Number(r[1]) || 60,
      description: String(r[2] || ''),
      image: String(r[3] || '').trim(),
    }));
}

/** Converte célula (texto "09:00", número ou Date) para minutos desde 00:00. */
function toMinutes_(v) {
  if (v === '' || v === null || v === undefined) return null;
  if (v instanceof Date) {
    const s = Utilities.formatDate(v, tz_(), 'HH:mm');
    return toMinutes_(s);
  }
  if (typeof v === 'number') return Math.round(v * 24 * 60); // fração do dia
  const m = String(v).trim().match(/^(\d{1,2})[:h.]?(\d{2})?/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2] || 0);
}

function toDateStr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // dd/mm/aaaa
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return s;
}

function fmtTime_(min) {
  return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2);
}

function weekdayOf_(dateStr) {
  const p = dateStr.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
}

function addDays_(dateStr, n) {
  const p = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.toISOString().slice(0, 10);
}

function getHours_() {
  const map = {};
  rows_(SHEET.HOURS).forEach(r => {
    const idx = WEEKDAYS.map(w => w.toLowerCase()).indexOf(String(r[0]).trim().toLowerCase());
    if (idx === -1 || !isYes_(r[1])) return;
    const open = toMinutes_(r[2]);
    const close = toMinutes_(r[3]);
    if (open === null || close === null || close <= open) return;
    map[idx] = {
      open: open, close: close,
      breakStart: toMinutes_(r[4]), breakEnd: toMinutes_(r[5]),
      maxBookings: Number(r[6]) || 0, // 0 = sem limite
    };
  });
  return map;
}

/** Datas especiais (feriados, vésperas…): substituem o horário normal do dia da semana. */
function getSpecial_() {
  const map = {};
  rows_(SHEET.SPECIAL).forEach(r => {
    if (r[0] === '') return;
    const d = toDateStr_(r[0]);
    if (!isYes_(r[1])) { map[d] = null; return; }
    const open = toMinutes_(r[2]);
    const close = toMinutes_(r[3]);
    if (open === null || close === null || close <= open) { map[d] = null; return; }
    map[d] = { open: open, close: close, breakStart: null, breakEnd: null, maxBookings: Number(r[4]) || 0 };
  });
  return map;
}

/** Regra de funcionamento para uma data (data especial tem prioridade). */
function dayRule_(dateStr, hours, special) {
  if (Object.prototype.hasOwnProperty.call(special, dateStr)) return special[dateStr];
  return hours[weekdayOf_(dateStr)] || null;
}

function getBlocks_(dateStr) {
  return rows_(SHEET.BLOCKS)
    .filter(r => r[0] !== '' && toDateStr_(r[0]) === dateStr)
    .map(r => {
      const s = toMinutes_(r[1]);
      const e = toMinutes_(r[2]);
      return s === null ? { start: 0, end: 24 * 60 } : { start: s, end: e === null ? 24 * 60 : e };
    });
}

function getBusy_(dateStr) {
  return rows_(SHEET.BOOKINGS)
    .filter(r => r[2] !== '' && toDateStr_(r[2]) === dateStr &&
      CANCELLED.indexOf(String(r[9]).trim().toLowerCase()) === -1)
    .map(r => {
      const s = toMinutes_(r[3]);
      return { start: s, end: s + (Number(r[4]) || 60) };
    })
    .filter(b => b.start !== null);
}

function countBookingsByDate_() {
  const counts = {};
  rows_(SHEET.BOOKINGS).forEach(r => {
    if (r[2] === '' || CANCELLED.indexOf(String(r[9]).trim().toLowerCase()) !== -1) return;
    const d = toDateStr_(r[2]);
    counts[d] = (counts[d] || 0) + 1;
  });
  return counts;
}

function nowParts_() {
  const s = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm').split(' ');
  return { date: s[0], minutes: toMinutes_(s[1]) };
}

/* ------------------------------------------------------------------ */
/*  Regras de disponibilidade                                         */
/* ------------------------------------------------------------------ */

function getPublicConfig_() {
  const conf = getConfig_();
  const hours = getHours_();
  const special = getSpecial_();
  const now = nowParts_();
  const counts = countBookingsByDate_();
  const days = [];
  for (let i = 0; i <= conf.dias_max; i++) {
    const d = addDays_(now.date, i);
    const rule = dayRule_(d, hours, special);
    if (!rule) continue;
    if (rule.maxBookings && (counts[d] || 0) >= rule.maxBookings) continue; // vagas esgotadas
    const fullDay = getBlocks_(d).some(b => b.start <= rule.open && b.end >= rule.close);
    if (!fullDay) days.push(d);
  }
  return {
    ok: true,
    salon: {
      name: conf.nome_salao,
      whatsapp: conf.whatsapp,
      instagram: conf.instagram,
      address: conf.endereco,
      confirmationMessage: conf.mensagem_confirmacao,
    },
    services: getServices_(),
    days: days,
    today: now.date,
  };
}

function getSlots_(dateStr, serviceName) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) throw new Error('Data inválida.');
  const service = getServices_().filter(s => s.name === serviceName)[0];
  if (!service) throw new Error('Serviço não encontrado.');

  const conf = getConfig_();
  const now = nowParts_();
  if (dateStr < now.date || dateStr > addDays_(now.date, conf.dias_max)) return [];

  const h = dayRule_(dateStr, getHours_(), getSpecial_());
  if (!h) return [];

  const booked = getBusy_(dateStr);
  if (h.maxBookings && booked.length >= h.maxBookings) return []; // vagas do dia esgotadas

  const busy = booked.concat(getBlocks_(dateStr));
  if (h.breakStart !== null && h.breakEnd !== null && h.breakEnd > h.breakStart) {
    busy.push({ start: h.breakStart, end: h.breakEnd });
  }

  // Minutos "agora + antecedência" relativos ao dia pedido
  let minStart = -1;
  if (dateStr === now.date) minStart = now.minutes + conf.antecedencia_min_horas * 60;
  else {
    const daysAhead = (Date.parse(dateStr) - Date.parse(now.date)) / 86400000;
    minStart = now.minutes + conf.antecedencia_min_horas * 60 - daysAhead * 1440;
  }

  const slots = [];
  for (let t = h.open; t + service.duration <= h.close; t += conf.intervalo_min) {
    if (t < minStart) continue;
    const end = t + service.duration;
    const clash = busy.some(b => t < b.end && end > b.start);
    if (!clash) slots.push(fmtTime_(t));
  }
  return slots;
}

/* ------------------------------------------------------------------ */
/*  Criar agendamento                                                 */
/* ------------------------------------------------------------------ */

function createBooking_(d) {
  if (d.website) return { ok: false, error: 'Requisição inválida.' }; // honeypot anti-robô

  const name = String(d.name || '').trim().slice(0, 80);
  const phone = String(d.phone || '').replace(/\D/g, '');
  const notes = String(d.notes || '').trim().slice(0, 300);
  const date = String(d.date || '');
  const time = String(d.time || '');

  if (name.length < 2) return { ok: false, error: 'Informe seu nome.' };
  if (phone.length < 10 || phone.length > 13) return { ok: false, error: 'Informe um WhatsApp válido com DDD.' };

  const service = getServices_().filter(s => s.name === d.service)[0];
  if (!service) return { ok: false, error: 'Serviço não encontrado.' };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, error: 'Sistema ocupado, tente novamente em instantes.' };
  try {
    const free = getSlots_(date, service.name);
    if (free.indexOf(time) === -1) {
      return { ok: false, error: 'Esse horário acabou de ser ocupado. Escolha outro, por favor.', taken: true };
    }
    const id = Utilities.getUuid().slice(0, 8).toUpperCase();
    const created = Utilities.formatDate(new Date(), tz_(), 'dd/MM/yyyy HH:mm');
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET.BOOKINGS);
    const row = sh.getLastRow() + 1;
    sh.getRange(row, 3, 1, 2).setNumberFormat('@');
    sh.getRange(row, 8).setNumberFormat('@');
    sh.getRange(row, 1, 1, BOOKING_HEADERS.length).setValues([[
      id, created, date, time, service.duration, service.name, name, phone, notes, 'Confirmado',
    ]]);
    SpreadsheetApp.flush();

    notify_(service, date, time, name, phone, notes, id);

    return { ok: true, booking: { id: id, service: service.name, date: date, time: time, name: name } };
  } finally {
    lock.releaseLock();
  }
}

function notify_(service, date, time, name, phone, notes, id) {
  const conf = getConfig_();
  if (!conf.email_notificacao) return;
  const p = date.split('-');
  try {
    MailApp.sendEmail({
      to: conf.email_notificacao,
      subject: 'Novo agendamento: ' + name + ' — ' + p[2] + '/' + p[1] + ' ' + time,
      body: [
        'Novo agendamento pelo site!', '',
        'Cliente: ' + name,
        'WhatsApp: ' + phone,
        'Serviço: ' + service.name + ' (' + service.duration + ' min)',
        'Data: ' + p[2] + '/' + p[1] + '/' + p[0] + ' às ' + time,
        notes ? 'Observações: ' + notes : '',
        'Código: ' + id,
      ].join('\n'),
    });
  } catch (e) {
    Logger.log('Falha ao enviar e-mail: ' + e);
  }
}
