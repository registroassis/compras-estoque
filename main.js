// Painel administrativo — login, instalação, navegação e notificações.
import * as B from './backend.js';
import { S, aoMudar, iniciarOuvintes, pararOuvintes, instalar, pode, ehAdmin, produtosParaRepor } from './nucleo.js';
import { esc, ic, $, $$, toast, erroAmigavel, situacaoCertificado } from './util.js';
import { naoVistos } from './alertas.js';

const raiz = $('#raiz');
const VIEWS = {
  painel: { t: 'Painel', i: 'home', m: () => import('./v-painel.js') },
  solicitacoes: { t: 'Solicitações', i: 'inbox', m: () => import('./v-solicitacoes.js') },
  compras: { t: 'Central de Compras', i: 'cart', m: () => import('./v-compras.js') },
  reposicao: { t: 'Reposição necessária', i: 'alert', m: () => import('./v-reposicao.js') },
  produtos: { t: 'Produtos e Estoque', i: 'box', m: () => import('./v-produtos.js') },
  movimentacoes: { t: 'Entradas e Saídas', i: 'layers', m: () => import('./v-movimentacoes.js') },
  fornecedores: { t: 'Fornecedores', i: 'truck', m: () => import('./v-fornecedores.js') },
  certificados: { t: 'Certificados Digitais', i: 'cert', m: () => import('./v-certificados.js') },
  relatorios: { t: 'Relatórios', i: 'chart', m: () => import('./v-relatorios.js'), perm: 'relatorios' },
  auditoria: { t: 'Histórico e Auditoria', i: 'history', m: () => import('./v-auditoria.js') },
  notificacoes: { t: 'Alertas', i: 'bell', m: () => import('./v-notificacoes.js') },
  config: { t: 'Configurações', i: 'gear', m: () => import('./v-config.js'), admin: true }
};
const MENU = [['Visão geral', ['painel']], ['Compras', ['solicitacoes', 'compras', 'reposicao']], ['Estoque', ['produtos', 'movimentacoes']], ['Cadastros', ['fornecedores', 'certificados']], ['Gestão', ['relatorios', 'auditoria', 'notificacoes', 'config']]];

// ---------- Login ----------
async function telaLogin(msg = '') {
  pararOuvintes();
  let instalado = true;
  if (B.configurado) { try { instalado = !!(await B.obter('config/instalacao')); } catch (e) { console.warn(e); } }
  raiz.innerHTML = `<div class="login-wrap"><div class="login">
    <div class="logo"><img src="icon-192.png" alt=""><h1 style="font-size:1.3rem">Gestão de Compras e Estoque</h1><div class="muted small">Registro Assis · Área administrativa</div></div>
    ${!B.configurado ? `<div class="alert-box warn">O sistema ainda não foi conectado ao Firebase. Preencha o arquivo <b>config.js</b> conforme o guia de publicação.</div>` : instalado ? `
    <form id="f-login" class="stack">
      <label class="f">E-mail<input class="inp" type="email" name="email" autocomplete="username" required></label>
      <label class="f">Senha<input class="inp" type="password" name="senha" autocomplete="current-password" required></label>
      ${msg ? `<div class="alert-box bad">${esc(msg)}</div>` : ''}
      <div id="l-erro" class="alert-box bad hidden"></div>
      <button class="btn primary lg block">Entrar</button>
      <button type="button" class="btn ghost sm" id="l-esqueci">Esqueci minha senha</button>
    </form>` : `
    <div class="alert-box info" style="margin-bottom:14px"><b>Primeiro acesso.</b> Crie a conta da administradora principal. Esta opção desaparece depois da instalação.</div>
    <form id="f-inst" class="stack">
      <label class="f">Seu nome<input class="inp" name="nome" required value="Beatriz Silva"></label>
      <label class="f">E-mail<input class="inp" type="email" name="email" required autocomplete="username"></label>
      <label class="f">Senha (mínimo 8 caracteres)<input class="inp" type="password" name="senha" minlength="8" required autocomplete="new-password"></label>
      ${msg ? `<div class="alert-box bad">${esc(msg)}</div>` : ''}
      <div id="l-erro" class="alert-box bad hidden"></div>
      <button class="btn gold lg block">Instalar sistema</button>
    </form>`}
  </div></div>`;
  const erro = m => { const e = $('#l-erro'); e.textContent = m; e.classList.remove('hidden'); };
  const fl = $('#f-login');
  if (fl) {
    fl.onsubmit = async e => { e.preventDefault(); const b = fl.querySelector('button.primary'); b.disabled = true; try { await B.entrar(fl.email.value.trim(), fl.senha.value); } catch (er) { erro(erroAmigavel(er)); b.disabled = false; } };
    $('#l-esqueci').onclick = async () => { const em = fl.email.value.trim(); if (!em) return erro('Digite seu e-mail acima e clique novamente.'); try { await B.redefinirSenha(em); toast('Enviamos um link de redefinição para ' + em, 'ok'); } catch (er) { erro(erroAmigavel(er)); } };
  }
  const fi = $('#f-inst');
  if (fi) fi.onsubmit = async e => {
    e.preventDefault(); const b = fi.querySelector('button'); b.disabled = true; b.textContent = 'Instalando…';
    pendenteInstalacao = { nome: fi.nome.value.trim(), email: fi.email.value.trim() };
    try { await B.criarConta(pendenteInstalacao.email, fi.senha.value); }
    catch (er) {
      // login já criado numa tentativa anterior: entra com ele e conclui a instalação
      if (String(er.code || er.message).includes('email-already-in-use')) { try { await B.entrar(pendenteInstalacao.email, fi.senha.value); return; } catch (er2) { pendenteInstalacao = null; erro('Este e-mail já tem login, mas a senha não confere. Use a mesma senha da primeira tentativa ou exclua o usuário em Firebase → Authentication → Users e tente de novo.'); b.disabled = false; b.textContent = 'Instalar sistema'; return; } }
      pendenteInstalacao = null; erro(erroAmigavel(er)); b.disabled = false; b.textContent = 'Instalar sistema';
    }
  };
}
let pendenteInstalacao = null;

// ---------- Estrutura ----------
let rotaAtual = null, viewAtual = null, pendente = false;
function montarLayout() {
  raiz.innerHTML = `<div class="app">
    <aside class="side" id="side">
      <div class="brand"><img src="icon-192.png" alt=""><div><b>Compras e Estoque</b><span>Registro Assis</span></div></div>
      <nav class="nav" id="nav"></nav>
      <div class="me"><b>${esc(S.eu.nome)}</b><span class="muted">${S.eu.papel === 'admin' ? (S.eu.principal ? 'Administradora principal' : 'Administrador') : 'Usuário autorizado'}</span>
        <div class="row" style="margin-top:8px"><button class="btn sm" id="b-sair" style="background:transparent;color:#dfe6f0;border-color:rgba(255,255,255,.2)">${ic('logout')} Sair</button></div></div>
    </aside>
    <div class="main">
      <header class="top"><button class="icon-btn menu-btn" id="b-menu" aria-label="Menu">${ic('menu')}</button>
        <div class="grow"><h1 id="titulo"></h1><div class="sub" id="subtitulo"></div></div>
        <button class="icon-btn bell" id="b-sino" title="Alertas">${ic('bell')}<span class="dot hidden" id="sino-n"></span></button>
      </header>
      <main class="content" id="conteudo"></main>
    </div></div>`;
  $('#b-sair').onclick = async () => { pararOuvintes(); conhecidas = null; await B.sair(); };
  $('#b-menu').onclick = () => abrirMenu(true);
  $('#b-sino').onclick = () => (location.hash = '#notificacoes');
}
function abrirMenu(v) {
  $('#side').classList.toggle('open', v);
  let s = $('.scrim'); if (v && !s) { s = document.createElement('div'); s.className = 'scrim'; s.onclick = () => abrirMenu(false); document.body.appendChild(s); } if (!v && s) s.remove();
}
function contadores() {
  const novas = S.solicitacoes.filter(s => s.status === 'nova').length;
  const aprov = S.compras.filter(c => c.status === 'aguardando_aprovacao').length;
  const repor = produtosParaRepor().length;
  const cert = S.certificados.filter(c => { const x = situacaoCertificado(c); return ['vencido', 'hoje', 'urg'].includes(x.k); }).length;
  const naoLidas = S.eu ? naoVistos().length : 0;
  return { solicitacoes: novas, compras: aprov, reposicao: repor, certificados: cert, notificacoes: naoLidas };
}
function desenharMenu() {
  const n = contadores();
  $('#nav').innerHTML = MENU.map(([sec, itens]) => {
    const vis = itens.filter(k => visivel(k));
    return vis.length ? `<div class="sec">${sec}</div>` + vis.map(k => `<a href="#${k}" class="${rotaAtual === k ? 'on' : ''}">${ic(VIEWS[k].i)} ${VIEWS[k].t}${n[k] ? `<span class="badge">${n[k]}</span>` : ''}</a>`).join('') : '';
  }).join('');
  $$('#nav a').forEach(a => (a.onclick = () => abrirMenu(false)));
  const d = $('#sino-n'); d.textContent = n.notificacoes; d.classList.toggle('hidden', !n.notificacoes);
  document.title = (n.solicitacoes ? `(${n.solicitacoes}) ` : '') + 'Compras e Estoque | Registro Assis';
}
const visivel = k => (VIEWS[k].admin ? ehAdmin() : VIEWS[k].perm ? pode(VIEWS[k].perm) : true);

async function navegar() {
  const [rota, ...params] = (location.hash.slice(1) || 'painel').split('/');
  const k = VIEWS[rota] && visivel(rota) ? rota : 'painel';
  rotaAtual = k;
  $('#titulo').textContent = VIEWS[k].t; $('#subtitulo').textContent = '';
  desenharMenu();
  const el = $('#conteudo');
  el.innerHTML = '<div class="spinner"></div>';
  try {
    const mod = await VIEWS[k].m();
    if (rotaAtual !== k) return;
    viewAtual = { mod, params: params.map(decodeURIComponent) };
    desenhar();
    window.scrollTo(0, 0);
  } catch (e) { console.error(e); el.innerHTML = `<div class="alert-box bad">Erro ao abrir a tela: ${esc(e.message)}</div>`; }
}
const ESSENCIAIS = ['produtos', 'fornecedores', 'compras', 'solicitacoes', 'certificados', 'colaboradores', 'usuarios', 'listas', 'alertas', 'eu'];
const pronto = () => ESSENCIAIS.every(k => S.carregado[k]);
function desenhar() {
  if (!viewAtual) return;
  const el = $('#conteudo');
  if (!pronto()) { el.innerHTML = '<div class="spinner"></div>'; return; }
  const ativo = document.activeElement; const fid = ativo && el.contains(ativo) && ativo.id; const pos = fid && ativo.selectionStart;
  const sy = window.scrollY;
  viewAtual.mod.render(el, { params: viewAtual.params, subtitulo: t => ($('#subtitulo').textContent = t) });
  if (fid) { const n = document.getElementById(fid); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch {} } }
  window.scrollTo(0, sy);
}
// Atualização em tempo real: espera janelas abertas fecharem para não atrapalhar o preenchimento
// Aviso na tela quando chega uma solicitação nova com o app aberto
let conhecidas = null, avisoDeEntrada = false;
function avisosNaTela() {
  if (!pronto()) return;
  const novas = S.solicitacoes.filter(s => s.status === 'nova');
  if (conhecidas === null) conhecidas = new Set(novas.map(s => s.id));
  else {
    const chegaram = novas.filter(s => !conhecidas.has(s.id));
    chegaram.forEach(s => conhecidas.add(s.id));
    if (chegaram.length) mostrarFaixa(chegaram.length === 1 ? `Nova solicitação: ${chegaram[0].produtoNome} — ${chegaram[0].nome}` : `${chegaram.length} novas solicitações chegaram`, '#solicitacoes');
  }
  if (avisoDeEntrada) { avisoDeEntrada = false; const n = naoVistos().length; if (n) mostrarFaixa(`Você tem ${n} alerta(s) não visto(s).`, '#notificacoes'); }
}
function mostrarFaixa(texto, link) {
  let f = document.getElementById('faixa-alerta');
  if (!f) { f = document.createElement('div'); f.id = 'faixa-alerta'; f.className = 'faixa-alerta'; document.body.appendChild(f); }
  f.innerHTML = `<span>${ic('bell')}</span><a href="${link}">${esc(texto)}</a><button class="icon-btn" aria-label="Fechar">${ic('x')}</button>`;
  f.querySelector('a').onclick = () => f.remove(); f.querySelector('button').onclick = () => f.remove();
  clearTimeout(f._t); f._t = setTimeout(() => f.remove(), 20000);
  try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.08, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .4); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .4); } catch {}
}
aoMudar(() => {
  if (!S.eu || !$('#nav')) return;
  avisosNaTela();
  desenharMenu();
  if (document.querySelector('.modal-bg') || (viewAtual && viewAtual.mod.pausar && viewAtual.mod.pausar())) { pendente = true; return; }
  desenhar();
});
new MutationObserver(() => { if (pendente && !document.querySelector('.modal-bg')) { pendente = false; desenhar(); } }).observe(document.body, { childList: true });
window.addEventListener('hashchange', () => S.eu && navegar());

// ---------- Sessão ----------
if (!B.configurado) telaLogin();
else B.aoMudarUsuario(async user => {
  if (!user) { S.eu = null; S.uid = null; return telaLogin(); }
  S.uid = user.uid;
  raiz.innerHTML = '<div class="spinner" style="margin-top:30vh"></div>';
  try {
    let eu = await B.obter('usuarios/' + user.uid);
    if (!eu && pendenteInstalacao) { await instalar(pendenteInstalacao); pendenteInstalacao = null; eu = await B.obter('usuarios/' + user.uid); toast('Sistema instalado! Bem-vinda.', 'ok'); }
    if (!eu || eu.ativo === false) { await B.sair(); return telaLogin(!eu ? 'Este login não tem acesso ao sistema. Peça à administradora principal para liberar seu usuário.' : 'Seu acesso está desativado.'); }
    S.eu = eu;
    const inst = await B.obter('config/instalacao'); S.principalUid = inst && inst.adminUid;
    montarLayout();
    iniciarOuvintes();
    navegar();
    avisoDeEntrada = true;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch (e) { console.error(e); await B.sair(); telaLogin(erroAmigavel(e)); }
});
