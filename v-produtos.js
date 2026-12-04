// Cadastro de produtos, posição de estoque, movimentações e histórico individual.
import * as B from './backend.js';
import { S, pode, produto, fornecedor, salvarProduto, movimentar, auditar, emCompraAberta } from './nucleo.js';
import { manter, esc, ic, $, $$, num, brl, data, dataHora, normalizar, modal, toast, erroAmigavel, lerForm, paraNumero, situacaoEstoque, sugestaoReposicao, comoData, isoDia, descProduto, reduzirImagem, miniatura } from './util.js';

const F = { busca: '', categoria: '', situacao: '', inativos: false };

export function render(el, nav) {
  const re = () => manter(() => render(el, nav));
  nav.subtitulo('O estoque oficial só muda com entrada, saída ou ajuste registrados.');
  const lista = S.produtos.filter(p => (F.inativos || p.ativo !== false) && (!F.categoria || p.categoria === F.categoria)
    && (!F.situacao || situacaoEstoque(p).k === F.situacao) && (!F.busca || normalizar(p.nome + ' ' + descProduto(p)).includes(normalizar(F.busca))));
  const pp = pode('produtos'), pe = pode('estoque');
  el.innerHTML = `
  <div class="filters">
    <label class="f">Buscar<input class="inp" id="p-busca" value="${esc(F.busca)}" placeholder="Nome do produto"></label>
    <label class="f">Categoria<select class="inp" id="p-cat"><option value="">Todas</option>${S.listas.categorias.map(c => `<option ${F.categoria === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="f">Situação<select class="inp" id="p-sit"><option value="">Todas</option><option value="repor" ${F.situacao === 'repor' ? 'selected' : ''}>Reposição necessária</option><option value="atencao" ${F.situacao === 'atencao' ? 'selected' : ''}>Atenção</option><option value="ok" ${F.situacao === 'ok' ? 'selected' : ''}>Adequado</option></select></label>
    <label class="check small"><input type="checkbox" id="p-inat" ${F.inativos ? 'checked' : ''}> Mostrar inativos</label>
    <span class="grow"></span>
    ${pp ? `<button class="btn" id="p-imp">${ic('xls')} Importar planilha</button><button class="btn primary" id="p-novo">${ic('plus')} Novo produto</button>` : ''}
  </div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Produto</th><th>Categoria</th><th>Estoque</th><th class="num">Mín.</th><th class="num">Ideal</th><th>Situação</th><th>Fornecedor</th><th class="right">Ações</th></tr></thead>
  <tbody>${lista.length ? lista.map(p => { const s = situacaoEstoque(p); const pct = Math.min(100, (Number(p.estoqueAtual) / Math.max(1, Number(p.quantidadeIdeal) || Number(p.estoqueMinimo) * 2 || 1)) * 100); const f = fornecedor(p.fornecedorId); const ca = emCompraAberta(p.id); return `<tr class="${s.k === 'repor' ? 'alert' : ''}">
    <td><b>${esc(p.nome)}</b>${descProduto(p) ? `<div class="tiny muted">${esc(descProduto(p))}</div>` : ''}</td><td class="small">${esc(p.categoria || '')}</td>
    <td><b style="font-size:1rem">${num(p.estoqueAtual)}</b> <span class="tiny muted">${esc(p.unidade || '')}</span><div class="bar ${s.k === 'repor' ? 'bad' : s.k === 'atencao' ? 'warn' : ''}" style="margin-top:4px"><i style="width:${pct}%"></i></div></td>
    <td class="num">${num(p.estoqueMinimo)}</td><td class="num">${num(p.quantidadeIdeal)}</td>
    <td><span class="tag ${s.c}">${s.r}</span>${s.k === 'repor' ? `<div class="tiny muted">${ca ? 'em compra nº ' + ca.numero : 'sugerido: ' + num(sugestaoReposicao(p))}</div>` : ''}</td>
    <td class="small">${esc(f ? f.nome : '—')}</td>
    <td class="right nowrap">${pe && p.ativo !== false ? `<button class="btn sm" data-mov="entrada" data-id="${esc(p.id)}" title="Entrada">${ic('in')}</button> <button class="btn sm" data-mov="saida" data-id="${esc(p.id)}" title="Saída">${ic('out')}</button> ` : ''}
      <button class="btn sm" data-hist="${esc(p.id)}" title="Histórico">${ic('history')}</button>${pp ? ` <button class="btn sm" data-ed="${esc(p.id)}" title="Editar">${ic('edit')}</button>` : ''}</td></tr>`; }).join('') : `<tr><td colspan="11" class="empty">Nenhum produto encontrado.${pp && !S.produtos.length ? ' Cadastre o primeiro produto ou importe uma planilha.' : ''}</td></tr>`}</tbody></table></div>
  <p class="tiny muted">${lista.length} produto(s). ${ic('in')} entrada · ${ic('out')} saída · ${ic('history')} histórico individual · ajuste de inventário fica no histórico.</p>`;
  $('#p-busca').oninput = e => { F.busca = e.target.value; re(); };
  $('#p-cat').onchange = e => { F.categoria = e.target.value; re(); };
  $('#p-sit').onchange = e => { F.situacao = e.target.value; re(); };
  $('#p-inat').onchange = e => { F.inativos = e.target.checked; re(); };
  const bn = $('#p-novo'); if (bn) bn.onclick = () => abrirProduto();
  const bi = $('#p-imp'); if (bi) bi.onclick = importarPlanilha;
  $$('[data-ed]').forEach(b => (b.onclick = () => abrirProduto(b.dataset.ed)));
  $$('[data-mov]').forEach(b => (b.onclick = () => abrirMovimento(b.dataset.id, b.dataset.mov)));
  $$('[data-hist]').forEach(b => (b.onclick = () => abrirHistorico(b.dataset.hist)));
}

export function abrirProduto(id, preset = {}) {
  const p = id ? produto(id) : { ativo: true, ...preset };
  const opt = (arr, v) => arr.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const m = modal({
    titulo: id ? 'Editar produto' : 'Novo produto', largo: true,
    corpo: `<form id="fp" class="grid g3">
      <label class="f" style="grid-column:span 2">Nome do produto <span class="req">*</span><input class="inp" name="nome" required maxlength="120" value="${esc(p.nome || '')}"></label>
      <label class="f">Categoria <span class="req">*</span><select class="inp" name="categoria">${opt(S.listas.categorias, p.categoria)}<option value="__nova">+ Nova categoria…</option></select></label>
      <label class="f">Marca<input class="inp" name="marca" value="${esc(p.marca || '')}" placeholder="Ex.: Chamex"></label>
      <label class="f">Tamanho / especificação<input class="inp" name="tamanho" value="${esc(p.tamanho || '')}" placeholder="Ex.: A4 75 g/m² · 500 ml"></label>
      <label class="f">Quantidade que vem<input class="inp" name="embalagem" value="${esc(p.embalagem || '')}" placeholder="Ex.: pacote com 500 folhas"></label>
      <label class="f">Unidade de medida<select class="inp" name="unidade">${opt(S.listas.unidades, p.unidade || 'unidade')}</select></label>
      <label class="f">Estoque mínimo<input class="inp" name="estoqueMinimo" data-num value="${p.estoqueMinimo ?? ''}" inputmode="decimal"></label>
      <label class="f">Quantidade ideal (reposição)<input class="inp" name="quantidadeIdeal" data-num value="${p.quantidadeIdeal ?? ''}" inputmode="decimal"></label>
      ${!id ? `<label class="f">Quantidade atual em estoque<input class="inp" name="estoqueInicial" data-num value="0" inputmode="decimal"></label>` : `<div class="f"><span class="small muted" style="font-weight:600">Quantidade atual</span><div style="padding:9px 0"><b>${num(p.estoqueAtual)}</b> <span class="tiny muted">— altere por entrada/saída/ajuste</span></div></div>`}
      <label class="f">Fornecedor principal<select class="inp" name="fornecedorId"><option value="">—</option>${S.fornecedores.filter(f => f.ativo !== false || f.id === p.fornecedorId).map(f => `<option value="${esc(f.id)}" ${p.fornecedorId === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label>
      <label class="f" style="grid-column:1/-1">Observações<textarea class="inp" name="observacoes">${esc(p.observacoes || '')}</textarea></label>
      <label class="check"><input type="checkbox" name="ativo" ${p.ativo !== false ? 'checked' : ''}> Produto ativo (aparece para os colaboradores)</label>
    </form>`,
    rodape: `${id && pode('estoque') ? `<button class="btn" id="fp-aj">Ajuste de inventário</button>` : ''}<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="fp-ok">${ic('check')} Salvar</button>`
  });
  const cat = m.$('[name=categoria]');
  cat.onchange = async () => {
    if (cat.value !== '__nova') return;
    const n = prompt('Nome da nova categoria:'); if (!n || !n.trim()) { cat.value = S.listas.categorias[0]; return; }
    const nova = n.trim();
    try { const l = B.lote(); l.set('config/listas', { categorias: [...S.listas.categorias, nova] }, true); auditar(l, 'editar', 'config', 'listas', `Categoria criada: ${nova}`); await l.commit(); S.listas.categorias = [...S.listas.categorias, nova]; cat.insertAdjacentHTML('afterbegin', `<option>${esc(nova)}</option>`); cat.value = nova; toast('Categoria criada.', 'ok'); }
    catch (e) { toast(erroAmigavel(e), 'bad'); cat.value = S.listas.categorias[0]; }
  };
  const aj = m.$('#fp-aj'); if (aj) aj.onclick = () => { m.fechar(); abrirMovimento(id, 'ajuste'); };
  m.$('#fp-ok').onclick = async () => {
    const d = lerForm(m.$('#fp'));
    if (!d.nome || d.nome.length < 2) return toast('Informe o nome do produto.', 'bad');
    if (d.categoria === '__nova') return toast('Escolha a categoria.', 'bad');
    if (!id && S.produtos.some(x => normalizar(x.nome) === normalizar(d.nome))) return toast('Já existe um produto com este nome.', 'bad');
    d.fornecedorId = d.fornecedorId || null; d.imagem = '';
    const inicial = d.estoqueInicial || 0; delete d.estoqueInicial;
    const b = m.$('#fp-ok'); b.disabled = true;
    try { await salvarProduto(id, d, inicial); toast('Produto salvo.', 'ok'); m.fechar(); } catch (e) { toast(erroAmigavel(e), 'bad'); b.disabled = false; }
  };
}

export function abrirMovimento(produtoId, tipo) {
  const p = produto(produtoId);
  const R = { entrada: ['Registrar entrada', 'Quantidade recebida', 'Doação, devolução, compra avulsa…'], saida: ['Registrar saída', 'Quantidade retirada', 'Ex.: retirado para o setor de Registro'], ajuste: ['Ajuste de inventário', 'Saldo contado fisicamente', 'Ex.: contagem do almoxarifado em ' + new Date().toLocaleDateString('pt-BR')] }[tipo];
  const m = modal({
    titulo: `${R[0]} — ${esc(p.nome)}`,
    corpo: `<div class="alert-box info" style="margin-bottom:12px">Saldo atual: <b>${num(p.estoqueAtual)} ${esc(p.unidade || '')}</b>${tipo === 'ajuste' ? '. O ajuste corrige o saldo para a contagem física e fica registrado no histórico com a diferença.' : ''}</div>
      <div class="grid g2"><label class="f">${R[1]} <span class="req">*</span><input class="inp" id="mv-q" inputmode="decimal" autofocus></label>
      ${tipo === 'saida' ? `<label class="f">Setor / destino<select class="inp" id="mv-setor"><option value="">—</option>${S.listas.setores.map(s => `<option>${esc(s)}</option>`).join('')}</select></label>` : '<div></div>'}</div>
      <label class="f" style="margin-top:12px">Motivo <span class="req">*</span><input class="inp" id="mv-mot" placeholder="${esc(R[2])}"></label>
      <div id="mv-prev" class="small muted" style="margin-top:10px"></div>`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="mv-ok">${ic('check')} Confirmar</button>`
  });
  const q = m.$('#mv-q');
  q.oninput = () => { const v = paraNumero(q.value); if (v === null) return (m.$('#mv-prev').textContent = ''); const at = Number(p.estoqueAtual) || 0; const novo = tipo === 'entrada' ? at + v : tipo === 'saida' ? at - v : v; m.$('#mv-prev').innerHTML = `Saldo após a operação: <b style="color:${novo < 0 ? 'var(--bad)' : 'var(--navy-800)'}">${num(novo)} ${esc(p.unidade || '')}</b>${novo <= (p.estoqueMinimo || 0) && novo >= 0 && p.estoqueMinimo ? ' · <span class="tag bad">ficará em reposição necessária</span>' : ''}`; };
  m.$('#mv-ok').onclick = async () => {
    const v = paraNumero(q.value); let mot = m.$('#mv-mot').value.trim();
    const setor = m.$('#mv-setor') && m.$('#mv-setor').value; if (setor) mot = `${setor}${mot ? ' — ' + mot : ''}`;
    if (v === null || v < 0 || (tipo !== 'ajuste' && v <= 0)) return toast('Informe a quantidade.', 'bad');
    if (!mot) return toast('Informe o motivo.', 'bad');
    const b = m.$('#mv-ok'); b.disabled = true;
    try { await movimentar({ produtoId, tipo, quantidade: v, motivo: mot }); toast('Movimentação registrada. Estoque atualizado.', 'ok'); m.fechar(); } catch (e) { toast(e.message && !e.code ? e.message : erroAmigavel(e), 'bad'); b.disabled = false; }
  };
}

export async function abrirHistorico(produtoId) {
  const p = produto(produtoId);
  const m = modal({ titulo: `Histórico — ${esc(p.nome)}`, largo: true, corpo: '<div class="spinner"></div>' });
  try {
    const [movs, aud] = await Promise.all([B.listar('movimentacoes', { where: [['produtoId', '==', produtoId]] }), B.listar('auditoria', { where: [['entidadeId', '==', produtoId]] })]);
    movs.sort((a, b) => comoData(b.em) - comoData(a.em)); aud.sort((a, b) => comoData(b.em) - comoData(a.em));
    const compras = S.compras.filter(c => c.itens.some(i => i.produtoId === produtoId));
    const solic = S.solicitacoes.filter(s => s.produtoId === produtoId);
    const TIPO = { entrada: ['Entrada', 'ok'], saida: ['Saída', 'warn'], ajuste: ['Ajuste', 'info'], inicial: ['Saldo inicial', ''] };
    m.$('.modal-b').innerHTML = `
      <div class="grid g4 small" style="margin-bottom:14px"><div><div class="muted tiny">Estoque atual</div><b style="font-size:1.3rem">${num(p.estoqueAtual)}</b> ${esc(p.unidade || '')}</div><div><div class="muted tiny">Mínimo / ideal</div><b>${num(p.estoqueMinimo)} / ${num(p.quantidadeIdeal)}</b></div><div><div class="muted tiny">Compras</div><b>${compras.length}</b></div><div><div class="muted tiny">Solicitações (12 meses)</div><b>${solic.length}</b></div></div>
      <div class="tabs"><button class="on" data-t="mov">Movimentações (${movs.length})</button><button data-t="cmp">Compras (${compras.length})</button><button data-t="sol">Solicitações (${solic.length})</button><button data-t="aud">Alterações no cadastro (${aud.length})</button></div>
      <div data-p="mov"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Tipo</th><th class="num">Qtd.</th><th class="num">Saldo</th><th>Motivo</th><th>Responsável</th></tr></thead><tbody>${movs.map(x => `<tr><td class="small nowrap">${dataHora(x.em)}</td><td><span class="tag ${TIPO[x.tipo][1]}">${TIPO[x.tipo][0]}</span></td><td class="num">${x.quantidade > 0 && x.tipo !== 'saida' ? '+' : x.tipo === 'saida' ? '−' : ''}${num(Math.abs(x.quantidade))}</td><td class="num small">${num(x.saldoAnterior)} → <b>${num(x.saldoNovo)}</b></td><td class="small">${esc(x.motivo)}</td><td class="small">${esc(x.responsavel)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Sem movimentações.</td></tr>'}</tbody></table></div></div>
      <div data-p="cmp" class="hidden"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nº</th><th>Data</th><th>Fornecedor</th><th class="num">Qtd.</th><th class="num">Unit.</th><th>Status</th></tr></thead><tbody>${compras.map(c => { const i = c.itens.find(x => x.produtoId === produtoId); return `<tr><td><a href="#compras/${esc(c.id)}">${c.numero}</a></td><td class="small">${data(c.dataPedido || c.criadoEm)}</td><td>${esc(c.fornecedorNome || '—')}</td><td class="num">${num(i.qtd)}</td><td class="num">${brl(i.valorUnitComprado ?? i.valorUnitOrcado)}</td><td class="small">${esc(c.status)}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">Nenhuma compra.</td></tr>'}</tbody></table></div></div>
      <div data-p="sol" class="hidden"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Colaborador</th><th class="num">Tinha</th><th class="num">Pediu</th><th>Situação</th></tr></thead><tbody>${solic.map(s => `<tr><td class="small">${dataHora(s.criadoEm)}</td><td>${esc(s.nome)}</td><td class="num">${num(s.qtdDisponivel)}</td><td class="num">${num(s.qtdNecessaria)}</td><td class="small">${esc(s.status)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nenhuma solicitação.</td></tr>'}</tbody></table></div></div>
      <div data-p="aud" class="hidden">${aud.map(a => `<div style="padding:8px 0;border-bottom:1px solid var(--line)" class="small"><b>${dataHora(a.em)}</b> · ${esc(a.nome)}<div>${esc(a.descricao)}</div>${a.dados && a.acao === 'editar' ? `<div class="tiny muted">${Object.entries(a.dados).map(([k, v]) => `${esc(k)}: ${esc(JSON.stringify(v.de))} → ${esc(JSON.stringify(v.para))}`).join(' · ')}</div>` : ''}</div>`).join('') || '<div class="empty">Sem registros.</div>'}</div>`;
    m.$$('[data-t]').forEach(b => (b.onclick = () => { m.$$('[data-t]').forEach(x => x.classList.toggle('on', x === b)); m.$$('[data-p]').forEach(x => x.classList.toggle('hidden', x.dataset.p !== b.dataset.t)); }));
  } catch (e) { m.$('.modal-b').innerHTML = `<div class="alert-box bad">${esc(erroAmigavel(e))}</div>`; }
}

// Importação inicial de produtos a partir de Excel/CSV
async function importarPlanilha() {
  const m = modal({
    titulo: 'Importar produtos de planilha', largo: true,
    corpo: `<p style="margin-top:0">Use uma planilha (.xlsx ou .csv) com a primeira linha de títulos. Colunas reconhecidas: <span class="kbd">Produto</span> <span class="kbd">Marca</span> <span class="kbd">Tamanho</span> <span class="kbd">Quantidade que vem</span> <span class="kbd">Categoria</span> <span class="kbd">Unidade</span> <span class="kbd">Estoque atual</span> <span class="kbd">Estoque mínimo</span> <span class="kbd">Quantidade ideal</span> <span class="kbd">Fornecedor</span> <span class="kbd">Observações</span></p>
      <div class="row"><input type="file" id="imp-arq" accept=".xlsx,.xls,.csv"><button class="btn sm" id="imp-modelo">${ic('download')} Baixar modelo</button></div><div id="imp-prev" style="margin-top:14px"></div>`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="imp-ok" disabled>Importar</button>`
  });
  const { XLSX } = await import('./rel.js');
  m.$('#imp-modelo').onclick = () => { const ws = XLSX.utils.aoa_to_sheet([['Produto', 'Marca', 'Tamanho', 'Quantidade que vem', 'Categoria', 'Unidade', 'Estoque atual', 'Estoque mínimo', 'Quantidade ideal', 'Fornecedor', 'Observações'], ['Papel sulfite A4', 'Chamex', 'A4 75 g/m²', 'resma com 500 folhas', 'Papel sulfite', 'resma', 5, 10, 30, '', '']]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Produtos'); XLSX.writeFile(wb, 'Modelo - Importar produtos.xlsx'); };
  let linhas = [];
  const col = (r, ...nomes) => { for (const k of Object.keys(r)) if (nomes.some(n => normalizar(k).includes(n))) return r[k]; return ''; };
  m.$('#imp-arq').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const wb = XLSX.read(await f.arrayBuffer()); const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    linhas = rows.map(r => {
      const fn = String(col(r, 'fornecedor')).trim(); const forn = fn && S.fornecedores.find(x => normalizar(x.nome) === normalizar(fn));
      return { nome: String(col(r, 'produto', 'nome')).trim(), marca: String(col(r, 'marca')).trim(), tamanho: String(col(r, 'tamanho', 'especifica')).trim(), embalagem: String(col(r, 'que vem', 'embalagem')).trim(), imagem: '', categoria: String(col(r, 'categoria')).trim() || 'Outros materiais', unidade: String(col(r, 'unidade')).trim() || 'unidade', estoqueAtual: paraNumero(col(r, 'estoque atual', 'atual')) || 0, estoqueMinimo: paraNumero(col(r, 'minimo')), quantidadeIdeal: paraNumero(col(r, 'ideal')), fornecedorId: forn ? forn.id : null, observacoes: String(col(r, 'observ')).trim(), ativo: true };
    }).filter(l => l.nome);
    const dup = l => S.produtos.some(p => normalizar(p.nome) === normalizar(l.nome));
    m.$('#imp-prev').innerHTML = `<div class="small" style="margin-bottom:6px"><b>${linhas.length}</b> produto(s) lidos · <b>${linhas.filter(dup).length}</b> já existem e serão ignorados.</div><div class="tbl-wrap" style="max-height:300px"><table class="tbl"><thead><tr><th>Produto</th><th>Marca · tamanho · embalagem</th><th>Categoria</th><th>Unid.</th><th class="num">Atual</th><th class="num">Mín.</th><th class="num">Ideal</th></tr></thead><tbody>${linhas.map(l => `<tr style="${dup(l) ? 'opacity:.45' : ''}"><td>${esc(l.nome)}</td><td>${esc(descProduto(l))}</td><td>${esc(l.categoria)}</td><td>${esc(l.unidade)}</td><td class="num">${num(l.estoqueAtual)}</td><td class="num">${num(l.estoqueMinimo)}</td><td class="num">${num(l.quantidadeIdeal)}</td></tr>`).join('')}</tbody></table></div>`;
    linhas = linhas.filter(l => !dup(l));
    m.$('#imp-ok').disabled = !linhas.length;
  };
  m.$('#imp-ok').onclick = async () => {
    const b = m.$('#imp-ok'); b.disabled = true;
    const novasCat = [...new Set(linhas.map(l => l.categoria))].filter(c => !S.listas.categorias.includes(c));
    const novasUn = [...new Set(linhas.map(l => l.unidade))].filter(c => !S.listas.unidades.includes(c));
    try {
      if (novasCat.length || novasUn.length) { const l = B.lote(); l.set('config/listas', { categorias: [...S.listas.categorias, ...novasCat], unidades: [...S.listas.unidades, ...novasUn] }, true); auditar(l, 'editar', 'config', 'listas', 'Listas atualizadas pela importação'); await l.commit(); }
      let n = 0; for (const l of linhas) { const ini = l.estoqueAtual; delete l.estoqueAtual; await salvarProduto(null, l, ini); b.textContent = `Importando ${++n}/${linhas.length}…`; }
      toast(`${n} produto(s) importado(s).`, 'ok'); m.fechar();
    } catch (e) { toast(erroAmigavel(e), 'bad'); b.disabled = false; b.textContent = 'Importar'; }
  };
}
