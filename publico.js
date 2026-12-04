// Página pública (sem login) — solicitação de materiais pelos colaboradores.
import * as B from './backend.js';
import { esc, ic, $, $$, normalizar, toast, erroAmigavel, paraNumero, SETORES_INICIAIS, descProduto, miniatura } from './util.js';

const tela = $('#tela'), rodape = $('#rodape');
const LS = { token: 'cri_token', quem: 'cri_quem', disp: 'cri_dispositivo', ultimo: 'cri_ultimo_envio' };
const abertoEm = Date.now();

// Token do QR Code (fica guardado no aparelho após o primeiro acesso pelo QR)
const urlToken = new URLSearchParams(location.search).get('k');
if (urlToken) { try { localStorage.setItem(LS.token, urlToken); } catch {} history.replaceState(null, '', location.pathname); }
const token = urlToken || (() => { try { return localStorage.getItem(LS.token); } catch { return null; } })();
let dispositivo; try { dispositivo = localStorage.getItem(LS.disp); if (!dispositivo) { dispositivo = 'd' + crypto.getRandomValues(new Uint32Array(3)).join('').slice(0, 24); localStorage.setItem(LS.disp, dispositivo); } } catch { dispositivo = 'd' + Math.random().toString(36).slice(2, 20); }

const st = { quem: null, catalogo: [], colaboradores: [], setores: SETORES_INICIAIS, categorias: [], filtroCat: '', busca: '', carrinho: [], item: null };
try { st.quem = JSON.parse(localStorage.getItem(LS.quem) || 'null'); } catch {}

function mostrarErroFatal(msg) { tela.innerHTML = `<div class="alert-box warn" style="margin-top:20px">${msg}</div>`; rodape.classList.add('hidden'); }

async function iniciar() {
  if (!B.configurado) return mostrarErroFatal('O sistema ainda não foi configurado. Avise a administração.');
  if (!token) return mostrarErroFatal(`<b>Acesse pelo QR Code oficial.</b><br>Esta página só aceita solicitações feitas pelo QR Code fixado no cartório (copa, almoxarifado e setores). Se o problema continuar, fale com a administração.`);
  try {
    const [cat, col, listas] = await Promise.all([
      B.listar('catalogo', { where: [['ativo', '==', true]] }),
      B.listar('colaboradores', { where: [['ativo', '==', true]] }),
      B.obter('config/listas')
    ]);
    st.catalogo = cat.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    st.colaboradores = col.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    if (listas && listas.setores && listas.setores.length) st.setores = listas.setores;
    st.categorias = [...new Set(st.catalogo.map(p => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  } catch (e) { console.error(e); return mostrarErroFatal('Não foi possível carregar a lista de produtos. Verifique a internet e tente novamente.<br><br><button class="btn" onclick="location.reload()">Tentar novamente</button>'); }
  if (st.quem && st.colaboradores.length && st.quem.id && !st.colaboradores.find(c => c.id === st.quem.id)) st.quem = null;
  st.quem ? telaProdutos() : telaQuem();
}

// ---------- Passo 1: identificação ----------
function telaQuem() {
  rodape.classList.add('hidden');
  const temLista = st.colaboradores.length > 0;
  tela.innerHTML = `
    <div class="step"><div class="step-t"><span class="n">1</span> Quem está solicitando?</div>
    <p class="muted small" style="margin-top:0">Seu nome fica registrado na solicitação. Neste aparelho, só precisa informar uma vez.</p>
    ${temLista ? `
      <label class="f">Seu nome <span class="req">*</span>
        <select class="inp" id="q-colab" style="padding:13px"><option value="">Selecione seu nome…</option>
        ${st.colaboradores.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}
        <option value="__outro">Meu nome não está na lista</option></select></label>` : ''}
    <div id="q-livre" class="stack ${temLista ? 'hidden' : ''}" style="margin-top:12px">
      <label class="f">Nome completo <span class="req">*</span><input class="inp" id="q-nome" maxlength="80" autocomplete="name" style="padding:13px"></label>
    </div>
    <div id="q-erro" class="alert-box bad hidden" style="margin-top:12px"></div>
    <button class="btn primary lg block" id="q-ok" style="margin-top:16px">Continuar</button></div>`;
  const sel = $('#q-colab');
  if (sel) sel.onchange = () => $('#q-livre').classList.toggle('hidden', sel.value !== '__outro');
  $('#q-ok').onclick = () => {
    const erro = m => { $('#q-erro').textContent = m; $('#q-erro').classList.remove('hidden'); };
    let quem;
    if (sel && sel.value && sel.value !== '__outro') { const c = st.colaboradores.find(x => x.id === sel.value); quem = { id: c.id, nome: c.nome }; }
    else {
      const nome = $('#q-nome').value.trim().replace(/\s+/g, ' ');
      if (sel && !sel.value) return erro('Selecione seu nome.');
      if (nome.length < 5 || !nome.includes(' ')) return erro('Informe seu nome e sobrenome.');
      quem = { id: null, nome };
    }
    st.quem = quem; try { localStorage.setItem(LS.quem, JSON.stringify(quem)); } catch {}
    telaProdutos();
  };
}

// ---------- Passo 2: escolha do produto ----------
function blocoQuem() {
  return `<div class="who"><div><div class="tiny muted">Solicitante</div><b>${esc(st.quem.nome)}</b></div><button class="btn sm ghost" id="trocar">Não sou eu</button></div>`;
}
function telaProdutos() {
  tela.innerHTML = `${blocoQuem()}
    ${st.carrinho.length ? `<div class="step" style="margin-top:14px"><div class="step-t">${ic('cart')} Itens desta solicitação (${st.carrinho.length})</div>${st.carrinho.map((it, i) => `
      <div class="cart-item"><div><b>${esc(it.produtoNome)}</b><div class="small muted">${it.tipo === 'acabando' ? 'Está acabando' : 'Comprar'} · tem ${it.qtdDisponivel} · precisa ${it.qtdNecessaria} ${esc(it.unidade || '')}</div></div><button class="icon-btn" data-rm="${i}" aria-label="Remover">${ic('x')}</button></div>`).join('')}</div>` : ''}
    <div class="step" style="margin-top:14px"><div class="step-t"><span class="n">2</span> ${st.carrinho.length ? 'Adicionar outro produto' : 'Qual produto?'}</div>
      <div style="position:relative"><input class="inp" id="busca" placeholder="Buscar produto…" value="${esc(st.busca)}" style="padding:13px 13px 13px 40px" autocomplete="off"><span style="position:absolute;left:12px;top:13px;color:var(--ink-3)">${ic('search')}</span></div>
      <div class="chips" style="margin-top:10px"><button class="chip ${!st.filtroCat ? 'on' : ''}" data-cat="">Todos</button>${st.categorias.map(c => `<button class="chip ${st.filtroCat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="prod-list" id="lista"></div>
    </div>`;
  $('#trocar').onclick = () => { st.quem = null; try { localStorage.removeItem(LS.quem); } catch {} telaQuem(); };
  $$('[data-rm]').forEach(b => (b.onclick = () => { st.carrinho.splice(+b.dataset.rm, 1); telaProdutos(); }));
  $$('[data-cat]').forEach(b => (b.onclick = () => { st.filtroCat = b.dataset.cat; telaProdutos(); }));
  const busca = $('#busca');
  busca.oninput = () => { st.busca = busca.value; desenharLista(); };
  desenharLista();
  atualizarRodape();
}
function desenharLista() {
  const q = normalizar(st.busca);
  const itens = st.catalogo.filter(p => (!st.filtroCat || p.categoria === st.filtroCat) && (!q || normalizar(p.nome + ' ' + descProduto(p) + ' ' + (p.categoria || '')).includes(q)));
  $('#lista').innerHTML = itens.map(p => `<button class="prod" data-id="${esc(p.id)}"><div><b>${esc(p.nome)}</b><div class="c">${esc(descProduto(p) || p.categoria || '')}</div></div>${ic('plus')}</button>`).join('')
    + `<button class="prod" data-id="__livre" style="border-style:dashed"><div><b>Produto não está na lista</b><div class="c">Descreva o que você precisa</div></div>${ic('edit')}</button>`;
  $$('#lista [data-id]').forEach(b => (b.onclick = () => telaItem(b.dataset.id)));
}

// ---------- Passo 3: detalhes do item ----------
function telaItem(id) {
  const p = id === '__livre' ? null : st.catalogo.find(x => x.id === id);
  st.item = { produtoId: p ? p.id : null, produtoNome: p ? p.nome : '', categoria: p ? p.categoria || '' : '', unidade: p ? p.unidade || '' : '', tipo: 'compra', qtdDisponivel: 0, qtdNecessaria: 1, observacoes: '' };
  rodape.classList.add('hidden');
  tela.innerHTML = `${blocoQuem()}
    <div class="step" style="margin-top:14px"><div class="step-t"><span class="n">3</span> ${p ? esc(p.nome) : 'Produto não cadastrado'}</div>
      ${p ? `<div class="muted small" style="margin:-4px 0 12px">${esc(descProduto(p))}${p.unidade ? `<div>pedir em: <b>${esc(p.unidade)}</b></div>` : ''}</div>` : `<label class="f" style="margin-bottom:12px">Qual produto? <span class="req">*</span><input class="inp" id="i-nome" maxlength="120" placeholder="Ex.: grampo 26/6, detergente neutro…" style="padding:13px"></label>`}
      <div class="seg" style="margin-bottom:14px"><button data-tipo="acabando">Está acabando</button><button data-tipo="compra" class="on">Precisa comprar</button></div>
      <div class="grid g2">
        <label class="f">Quanto ainda tem? ${p && p.unidade ? `<span class="muted">(${esc(p.unidade)})</span>` : ''}<div class="qty"><button data-q="disp" data-d="-1">−</button><input id="i-disp" inputmode="decimal" value="0"><button data-q="disp" data-d="1">+</button></div></label>
        <label class="f">Quanto precisa? <span class="req">*</span><div class="qty"><button data-q="nec" data-d="-1">−</button><input id="i-nec" inputmode="decimal" value="1"><button data-q="nec" data-d="1">+</button></div></label>
      </div>
      <label class="f" style="margin-top:12px">Observações <span class="muted">(opcional)</span><textarea class="inp" id="i-obs" maxlength="500" placeholder="Marca, modelo, urgência…" style="min-height:64px"></textarea></label>
      <input class="hp" id="i-site" tabindex="-1" autocomplete="off" aria-hidden="true">
      <div id="i-erro" class="alert-box bad hidden" style="margin-top:12px"></div>
      <div class="grid g2" style="margin-top:16px"><button class="btn lg" id="i-mais">${ic('plus')} Adicionar e escolher outro</button><button class="btn primary lg" id="i-enviar">ENVIAR SOLICITAÇÃO</button></div>
      <button class="btn ghost block" id="i-voltar" style="margin-top:8px">Voltar à lista</button>
    </div>`;
  $('#trocar').onclick = () => { st.quem = null; telaQuem(); };
  $$('[data-tipo]').forEach(b => (b.onclick = () => { $$('[data-tipo]').forEach(x => x.classList.toggle('on', x === b)); st.item.tipo = b.dataset.tipo; }));
  $$('[data-q]').forEach(b => (b.onclick = e => { e.preventDefault(); const inp = $(b.dataset.q === 'disp' ? '#i-disp' : '#i-nec'); const v = Math.max(b.dataset.q === 'nec' ? 1 : 0, (paraNumero(inp.value) || 0) + Number(b.dataset.d)); inp.value = v; }));
  $('#i-voltar').onclick = telaProdutos;
  $('#i-mais').onclick = () => { if (lerItem()) { st.carrinho.push(st.item); st.busca = ''; telaProdutos(); toast('Item adicionado. Escolha o próximo ou envie.'); } };
  $('#i-enviar').onclick = () => { if (lerItem()) { st.carrinho.push(st.item); enviar(); } };
}
function lerItem() {
  const erro = m => { $('#i-erro').textContent = m; $('#i-erro').classList.remove('hidden'); return false; };
  if (!st.item.produtoId) { const n = $('#i-nome').value.trim(); if (n.length < 2) return erro('Descreva o produto.'); st.item.produtoNome = n; }
  const disp = paraNumero($('#i-disp').value), nec = paraNumero($('#i-nec').value);
  if (disp === null || disp < 0 || disp > 100000) return erro('Informe quanto ainda tem (use 0 se acabou).');
  if (!nec || nec <= 0 || nec > 100000) return erro('Informe quanto precisa.');
  st.item.qtdDisponivel = disp; st.item.qtdNecessaria = nec; st.item.observacoes = $('#i-obs').value.trim();
  st.item.hp = $('#i-site').value;
  if (st.carrinho.length >= 10) return erro('Máximo de 10 itens por envio. Envie estes e faça outra solicitação.');
  return true;
}
function atualizarRodape() {
  if (!st.carrinho.length) return rodape.classList.add('hidden');
  rodape.classList.remove('hidden');
  rodape.innerHTML = `<button class="btn primary lg block" id="r-enviar">ENVIAR SOLICITAÇÃO (${st.carrinho.length} ${st.carrinho.length > 1 ? 'itens' : 'item'})</button>`;
  $('#r-enviar').onclick = enviar;
}

// ---------- Envio ----------
let enviando = false;
async function enviar() {
  if (enviando) return;
  // proteção contra robôs: campo invisível preenchido ou envio rápido demais
  if (st.carrinho.some(i => i.hp) || Date.now() - abertoEm < 3000) { st.carrinho = []; return telaSucesso([]); }
  let ultimo = 0; try { ultimo = Number(localStorage.getItem(LS.ultimo) || 0); } catch {}
  const espera = 30 - Math.floor((Date.now() - ultimo) / 1000);
  if (espera > 0) { toast(`Aguarde ${espera}s para enviar outra solicitação.`, 'bad'); st.carrinho.pop(); return telaProdutos(); }
  enviando = true;
  const btn = $('#i-enviar') || $('#r-enviar'); if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
  try {
    const l = B.lote();
    l.set('limites/' + dispositivo, { ultima: B.agora(), n: B.incrementar(1) }, true);
    const enviados = [];
    for (const it of st.carrinho) {
      const id = B.novoId('solicitacoes');
      l.set('solicitacoes/' + id, {
        tipo: it.tipo, produtoId: it.produtoId, produtoNome: it.produtoNome.slice(0, 120), categoria: it.categoria || '', unidade: it.unidade || '',
        qtdDisponivel: it.qtdDisponivel, qtdNecessaria: it.qtdNecessaria, observacoes: (it.observacoes || '').slice(0, 500),
        nome: st.quem.nome, setor: '', colaboradorId: st.quem.id || null,
        criadoEm: B.agora(), status: 'nova', token, dispositivo, origem: 'qrcode'
      });
      enviados.push(it);
    }
    await l.commit();
    try { localStorage.setItem(LS.ultimo, String(Date.now())); } catch {}
    st.carrinho = [];
    telaSucesso(enviados);
  } catch (e) {
    console.error(e);
    const negado = String(e.code || e.message).includes('permission');
    toast(negado ? 'Envio recusado. Aguarde 30 segundos e tente de novo. Se continuar, o QR Code pode ter sido trocado — escaneie o QR Code atual.' : erroAmigavel(e), 'bad');
    st.carrinho.pop();
    telaProdutos();
  } finally { enviando = false; }
}
function telaSucesso(itens) {
  rodape.classList.add('hidden');
  tela.innerHTML = `<div class="success"><div class="big">${ic('check')}</div><h2>Solicitação enviada!</h2>
    <p class="muted">Obrigado, ${esc(st.quem.nome.split(' ')[0])}. A administração foi avisada.</p>
    ${itens.length ? `<div style="text-align:left;margin:18px 0">${itens.map(i => `<div class="cart-item"><div><b>${esc(i.produtoNome)}</b><div class="small muted">${i.tipo === 'acabando' ? 'Está acabando' : 'Comprar'} · precisa ${i.qtdNecessaria} ${esc(i.unidade || '')}</div></div>${ic('check')}</div>`).join('')}</div>` : ''}
    <p class="tiny muted">${new Date().toLocaleString('pt-BR')}</p>
    <button class="btn primary lg block" id="s-nova">Fazer outra solicitação</button></div>`;
  $('#s-nova').onclick = () => { st.busca = ''; telaProdutos(); };
}

iniciar();
