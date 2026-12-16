// Utilidades compartilhadas: formatação, ícones, janelas, constantes do negócio.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

// ---------- Formatação ----------
const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const cf = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const num = v => (v === null || v === undefined || v === '' || isNaN(v) ? '—' : nf.format(Number(v)));
export const brl = v => (v === null || v === undefined || v === '' || isNaN(v) ? '—' : cf.format(Number(v)));
export const paraNumero = v => { if (typeof v === 'number') return v; const s = String(v ?? '').trim(); if (!s) return null; const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); return isNaN(n) ? null : n; };
export function comoData(v) { if (!v) return null; if (v instanceof Date) return v; if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const [a, m, d] = v.split('-').map(Number); return new Date(a, m - 1, d); } const d = new Date(v); return isNaN(d) ? null : d; }
export const data = v => { const d = comoData(v); return d ? d.toLocaleDateString('pt-BR') : '—'; };
export const dataHora = v => { const d = comoData(v); return d ? d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—'; };
export const isoDia = (d = new Date()) => { d = comoData(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const mesChave = d => { d = comoData(d); return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : ''; };
export const mesRotulo = k => { const [a, m] = k.split('-'); return ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+m - 1] + '/' + a.slice(2); };
export function diasAte(dia) { const d = comoData(dia); if (!d) return null; const h = new Date(); h.setHours(0, 0, 0, 0); const x = new Date(d); x.setHours(0, 0, 0, 0); return Math.round((x - h) / 86400000); }
export const diasDesde = v => { const d = comoData(v); return d ? Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000)) : null; };
export const soDigitos = s => String(s || '').replace(/\D/g, '');
export function telefone(s) { const d = soDigitos(s); if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`; if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`; return s || ''; }
export function linkWhatsApp(numero, texto) {
  let d = soDigitos(numero);
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}
export function cpfCnpj(s) { const d = soDigitos(s); if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'); if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5'); return s || ''; }
export const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'bom dia' : h < 18 ? 'boa tarde' : 'boa noite'; };
export const normalizar = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const ordenarPor = (arr, f, desc) => [...arr].sort((a, b) => { const x = f(a), y = f(b); const r = x < y ? -1 : x > y ? 1 : 0; return desc ? -r : r; });

// ---------- Ícones (traço simples) ----------
const P = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  inbox: '<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v6H3v-6z"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h12L22 7H6"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
  truck: '<path d="M1 6h13v10H1z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="5.5" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4a3.5 3.5 0 010 7"/><path d="M18 15c2.5.5 4 2.5 4 6"/>',
  cert: '<rect x="3" y="4" width="18" height="13" rx="2"/><circle cx="12" cy="17" r="3"/><path d="M10.5 19.5L10 23l2-1 2 1-.5-3.5"/><path d="M7 8h10M7 11h6"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',
  history: '<path d="M3 12a9 9 0 109-9 9.7 9.7 0 00-7 3L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  bell: '<path d="M6 8a6 6 0 0112 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 004 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  in: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 21h16"/>',
  out: '<path d="M12 15V3"/><path d="M7 8l5-5 5 5"/><path d="M4 21h16"/>',
  file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>',
  xls: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M9 12l4 5M13 12l-4 5"/>',
  pdf: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M9 15h6M9 18h4"/>',
  qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 18v3"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  logout: '<path d="M9 21H5V3h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  wa: '<path d="M3 21l1.6-4.8A8.5 8.5 0 1112 20.5a8.4 8.4 0 01-4.2-1.1z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.3-1.8-1-1 .8a4 4 0 01-2.4-2.4l.8-1-1-1.8z"/>',
  layers: '<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 12l10 5 10-5"/><path d="M2 17l10 5 10-5"/>',
  download: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 21h14"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  tag: '<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  refresh: '<path d="M21 12a9 9 0 11-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>'
};
export const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------- Avisos rápidos ----------
export function toast(msg, tipo = '') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast ' + tipo; t.textContent = msg; box.appendChild(t);
  setTimeout(() => t.remove(), tipo === 'bad' ? 7000 : 3800);
}
export function erroAmigavel(e) {
  const c = (e && (e.code || e.message)) || '';
  if (c.includes('permission-denied') || c.includes('insufficient permissions')) return 'Você não tem permissão para esta operação (ou a regra de segurança bloqueou o envio).';
  if (c.includes('unavailable') || c.includes('network')) return 'Sem conexão com o servidor. Verifique a internet e tente novamente.';
  if (c.includes('auth/invalid-credential') || c.includes('auth/wrong-password') || c.includes('auth/user-not-found')) return 'E-mail ou senha incorretos.';
  if (c.includes('auth/too-many-requests')) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
  if (c.includes('auth/email-already-in-use')) return 'Este e-mail já possui login cadastrado.';
  if (c.includes('auth/weak-password')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (c.includes('auth/invalid-email')) return 'E-mail inválido.';
  return 'Não foi possível concluir: ' + (e && e.message ? e.message : c);
}

// ---------- Janelas (modal) ----------
export function modal({ titulo, corpo, rodape = '', largo = false, aoAbrir }) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${largo ? 'wide' : ''}" role="dialog" aria-modal="true">
    <div class="modal-h"><h2>${titulo}</h2><button class="icon-btn" data-x aria-label="Fechar">${ic('x')}</button></div>
    <div class="modal-b">${corpo}</div>${rodape ? `<div class="modal-f">${rodape}</div>` : ''}</div>`;
  document.body.appendChild(bg);
  const fechar = () => { bg.remove(); document.removeEventListener('keydown', tecla); };
  const tecla = e => { if (e.key === 'Escape') fechar(); };
  document.addEventListener('keydown', tecla);
  bg.addEventListener('mousedown', e => { if (e.target === bg) fechar(); });
  bg.querySelector('[data-x]').onclick = fechar;
  $$('[data-fechar]', bg).forEach(b => (b.onclick = fechar));
  // evita clique duplo (dois cadastros iguais) nos botões de confirmação
  const rod = bg.querySelector('.modal-f');
  if (rod) rod.addEventListener('click', e => { const b = e.target.closest('button[id]'); if (!b) return; if (b.dataset.ocupado) { e.stopImmediatePropagation(); e.preventDefault(); return; } b.dataset.ocupado = '1'; setTimeout(() => delete b.dataset.ocupado, 1500); }, true);
  const m = { el: bg, fechar, $: s => bg.querySelector(s), $$: s => [...bg.querySelectorAll(s)] };
  aoAbrir && aoAbrir(m);
  setTimeout(() => { if (bg.contains(document.activeElement) && document.activeElement !== bg) return; const f = bg.querySelector('[autofocus]') || bg.querySelector('.modal-b input:not([type=hidden]):not([readonly]), .modal-b select, .modal-b textarea'); f && f.focus(); }, 30);
  return m;
}
export function confirmar(titulo, texto, { ok = 'Confirmar', perigo = false, campo = null } = {}) {
  return new Promise(res => {
    const m = modal({
      titulo, corpo: `<p style="margin-top:0">${texto}</p>${campo ? `<label class="f">${campo}<textarea class="inp" id="cf-campo"></textarea></label>` : ''}`,
      rodape: `<button class="btn" data-fechar>Voltar</button><button class="btn ${perigo ? 'danger' : 'primary'}" id="cf-ok">${ok}</button>`
    });
    let resp = false;
    m.$('#cf-ok').onclick = () => { resp = campo ? (m.$('#cf-campo').value.trim() || '') : true; if (campo && !resp) { m.$('#cf-campo').focus(); return; } m.fechar(); };
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); res(resp); } });
    obs.observe(document.body, { childList: true });
  });
}
export function lerForm(el) {
  const o = {};
  $$('[name]', el).forEach(i => {
    if (i.type === 'checkbox') { if (i.dataset.lista) { (o[i.name] = o[i.name] || []); if (i.checked) o[i.name].push(i.value); } else o[i.name] = i.checked; }
    else if (i.type === 'radio') { if (i.checked) o[i.name] = i.value; }
    else if (i.dataset.num !== undefined) o[i.name] = paraNumero(i.value);
    else o[i.name] = i.value.trim();
  });
  return o;
}
export function baixarArquivo(nome, conteudo, tipo = 'application/octet-stream') {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ---------- Constantes do negócio ----------
export const CATEGORIAS_INICIAIS = ['Material de escritório e papelaria', 'Papel sulfite', 'Toners e suprimentos de impressão', 'Material de higiene e limpeza', 'Fichas de livros', 'Blocos de rascunho', 'Certificados digitais', 'Outros materiais'];
export const UNIDADES_INICIAIS = ['unidade', 'resma', 'caixa', 'pacote', 'cartucho', 'rolo', 'litro', 'galão', 'frasco', 'kg', 'fardo', 'bloco', 'certificado'];
export const SETORES_INICIAIS = ['Atendimento', 'Caixa', 'Registro', 'Títulos e Documentos', 'Pessoa Jurídica', 'Certidões', 'Arquivo', 'Financeiro', 'Administrativo', 'Copa', 'Limpeza', 'TI'];

export const STATUS_COMPRA = {
  aguardando_aprovacao: { r: 'Aguardando aprovação', c: 'warn' },
  aguardando_orcamento: { r: 'Aguardando orçamento', c: 'info' },
  orcamento_recebido: { r: 'Orçamento recebido', c: 'gold' },
  aprovada: { r: 'Aprovada para compra', c: 'ok' },
  pedido_realizado: { r: 'Pedido realizado', c: 'navy' },
  recebida: { r: 'Compra recebida', c: 'ok' },
  cancelada: { r: 'Cancelada', c: '' }
};
export const ORDEM_STATUS = ['aguardando_aprovacao', 'aguardando_orcamento', 'orcamento_recebido', 'aprovada', 'pedido_realizado', 'recebida', 'cancelada'];
export const STATUS_SOLIC = {
  nova: { r: 'Nova solicitação', c: 'bad' },
  em_compra: { r: 'Em compra', c: 'info' },
  atendida: { r: 'Atendida', c: 'ok' },
  ciente: { r: 'Registrada (sem compra)', c: '' },
  rejeitada: { r: 'Rejeitada', c: '' }
};
export const tagStatus = (mapa, s) => { const x = mapa[s] || { r: s, c: '' }; return `<span class="tag ${x.c}">${esc(x.r)}</span>`; };

export const PERMISSOES = [
  ['solicitacoes', 'Tratar solicitações dos colaboradores'],
  ['compras', 'Gerenciar compras (orçamentos, pedidos, recebimentos)'],
  ['aprovar', 'Aprovar compras'],
  ['estoque', 'Registrar entradas, saídas e ajustes de estoque'],
  ['produtos', 'Cadastrar e editar produtos e categorias'],
  ['fornecedores', 'Cadastrar e editar fornecedores'],
  ['certificados', 'Gerenciar certificados digitais'],
  ['relatorios', 'Ver relatórios e exportar']
];
export const TIPOS_NOTIF = [
  ['nova_solicitacao', 'Nova solicitação de compra', true],
  ['estoque_minimo', 'Produto abaixo do estoque mínimo', true],
  ['aguardando_aprovacao', 'Solicitação aguardando aprovação', true],
  ['orcamento_pendente', 'Orçamento pendente', false],
  ['compra_nao_realizada', 'Compra aprovada ainda não realizada', false],
  ['aguardando_recebimento', 'Pedido aguardando recebimento', false],
  ['certificado_vencendo', 'Certificado próximo do vencimento', true],
  ['certificado_vencido', 'Certificado vencido', true],
  ['uso_indevido', 'Volume anormal de solicitações (possível uso indevido)', true]
];
export const ALERTAS_PADRAO = { diasCertificado: [90, 60, 30, 15, 7, 0], diasAprovacao: 1, diasOrcamento: 2, diasCompraAprovada: 2, diasRecebimento: 5, horaResumo: 8, limiteSolicitacoesHora: 25 };

export function situacaoEstoque(p) {
  const at = Number(p.estoqueAtual || 0), mn = Number(p.estoqueMinimo || 0);
  if (p.ativo === false) return { k: 'inativo', r: 'Inativo', c: '' };
  if (mn > 0 && at <= mn) return { k: 'repor', r: 'REPOSIÇÃO NECESSÁRIA', c: 'bad' };
  if (mn > 0 && at <= mn * 1.3) return { k: 'atencao', r: 'Atenção', c: 'warn' };
  return { k: 'ok', r: 'Adequado', c: 'ok' };
}
export const sugestaoReposicao = p => Math.max(0, Number(p.quantidadeIdeal || 0) - Number(p.estoqueAtual || 0)) || Math.max(1, Number(p.estoqueMinimo || 0) * 2 - Number(p.estoqueAtual || 0));

export function situacaoCertificado(c) {
  if (c.situacao === 'substituido') return { k: 'subst', r: 'Substituído', c: '', d: diasAte(c.vencimento) };
  const d = diasAte(c.vencimento);
  if (d === null) return { k: 'sem', r: 'Sem data', c: '', d };
  if (d < 0) return { k: 'vencido', r: 'VENCIDO', c: 'bad', d };
  if (d === 0) return { k: 'hoje', r: 'Vence hoje', c: 'bad', d };
  if (d <= 30) return { k: 'urg', r: 'Vence em breve', c: 'warn', d };
  if (d <= 90) return { k: 'atencao', r: 'Atenção', c: 'gold', d };
  return { k: 'ok', r: 'Vigente', c: 'ok', d };
}

// Redesenha mantendo o foco e o cursor do campo em edição (busca em tempo real)
export function manter(fn) {
  const a = document.activeElement, id = a && a.id, p = a && a.selectionStart;
  fn();
  if (id) { const n = document.getElementById(id); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch {} } }
}

// Rótulos das colunas para o modo cartão (telas estreitas)
function rotularTabelas() {
  document.querySelectorAll('table.tbl').forEach(t => {
    const ths = [...(t.tHead ? t.tHead.rows[0].cells : [])];
    if (!ths.length) return;
    const nomes = []; ths.forEach(th => { for (let i = 0; i < (th.colSpan || 1); i++) nomes.push(th.textContent.trim()); });
    t.querySelectorAll('tbody tr, tfoot tr').forEach(tr => { let i = 0; [...tr.cells].forEach(td => { if (!td.hasAttribute('data-l')) td.setAttribute('data-l', td.colSpan > 1 ? '' : (nomes[i] || '')); i += td.colSpan || 1; }); });
  });
}
// Se a tabela não couber na largura disponível, mostra cada linha como cartão (sem rolagem lateral)
function ajustarTabelas() {
  document.querySelectorAll('.tbl-wrap > table.tbl').forEach(t => {
    t.classList.remove('cartao');
    if (t.scrollWidth > t.parentElement.clientWidth + 1) t.classList.add('cartao');
  });
}
let agTab = null;
const agendarTabelas = () => { cancelAnimationFrame(agTab); agTab = requestAnimationFrame(() => { rotularTabelas(); ajustarTabelas(); }); };
if (typeof document !== 'undefined') { new MutationObserver(agendarTabelas).observe(document.documentElement, { childList: true, subtree: true }); window.addEventListener('resize', agendarTabelas); }

// Marca · tamanho · quantidade que vem na embalagem
export const descProduto = p => [p && p.marca, p && p.tamanho, p && p.embalagem].filter(Boolean).join(' · ');
// Reduz a foto do produto (máx. 360 px, JPEG) para guardar junto do cadastro
export function reduzirImagem(arquivo, max = 360) {
  return new Promise((ok, falha) => {
    const fr = new FileReader();
    fr.onerror = () => falha(new Error('Não foi possível ler a imagem.'));
    fr.onload = () => { const im = new Image(); im.onerror = () => falha(new Error('Arquivo de imagem inválido.')); im.onload = () => {
      const r = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * r); c.height = Math.round(im.height * r);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      let q = .8, url = c.toDataURL('image/jpeg', q); while (url.length > 90000 && q > .35) { q -= .1; url = c.toDataURL('image/jpeg', q); } ok(url); }; im.src = fr.result; };
    fr.readAsDataURL(arquivo);
  });
}
export const miniatura = (p, tam = 44) => p && p.imagem && /^data:image\/(jpeg|png|webp);base64,/.test(p.imagem) ? `<img src="${p.imagem}" alt="" style="width:${tam}px;height:${tam}px;object-fit:contain;border-radius:8px;background:#fff;border:1px solid var(--line);flex:none">` : `<span style="width:${tam}px;height:${tam}px;border-radius:8px;background:var(--navy-50);border:1px solid var(--line);display:inline-flex;align-items:center;justify-content:center;color:var(--ink-3);flex:none">${ic('box')}</span>`;
