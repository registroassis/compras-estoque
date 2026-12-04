// Solicitações enviadas pelos colaboradores (QR Code).
import { S, pode, produto, atualizarSolicitacoes } from './nucleo.js';
import { manter, esc, ic, $, $$, num, dataHora, normalizar, toast, erroAmigavel, confirmar, STATUS_SOLIC, tagStatus, comoData } from './util.js';
import { abrirNovaCompra, abrirIncluirEmCompra, itemDeProduto, abrirCompra } from './compras-ui.js';

const F = { status: 'nova', setor: '', busca: '', de: '', ate: '' };
let sel = new Set();

export function render(el, nav) {
  const re = () => manter(() => render(el, nav));
  const lista = S.solicitacoes.filter(s => (!F.status || s.status === F.status) && (!F.setor || s.setor === F.setor)
    && (!F.busca || normalizar(`${s.produtoNome} ${s.nome} ${s.observacoes}`).includes(normalizar(F.busca)))
    && (!F.de || comoData(s.criadoEm) >= new Date(F.de + 'T00:00')) && (!F.ate || comoData(s.criadoEm) <= new Date(F.ate + 'T23:59')));
  sel = new Set([...sel].filter(id => lista.some(s => s.id === id && s.status === 'nova')));
  const setores = [...new Set(S.solicitacoes.map(s => s.setor).filter(Boolean))].sort();
  const cont = k => S.solicitacoes.filter(s => s.status === k).length;
  const trata = pode('solicitacoes') || pode('compras');
  nav.subtitulo('Pedidos feitos pelos colaboradores pelo QR Code. A solicitação não altera o estoque.');
  el.innerHTML = `
  <div class="tabs">${[['nova', 'Novas'], ['em_compra', 'Em compra'], ['atendida', 'Atendidas'], ['ciente', 'Registradas sem compra'], ['rejeitada', 'Rejeitadas'], ['', 'Todas']].map(([k, r]) => `<button data-st="${k}" class="${F.status === k ? 'on' : ''}">${r}${k ? ` <span class="tag ${k === 'nova' && cont(k) ? 'bad' : ''}">${cont(k)}</span>` : ''}</button>`).join('')}</div>
  <div class="filters">
    <label class="f">Buscar<input class="inp" id="f-busca" value="${esc(F.busca)}" placeholder="Produto, colaborador…"></label>
    <label class="f hidden">Setor<select class="inp" id="f-setor"><option value="">Todos</option>${setores.map(s => `<option ${F.setor === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
    <label class="f">De<input type="date" class="inp" id="f-de" value="${F.de}"></label><label class="f">Até<input type="date" class="inp" id="f-ate" value="${F.ate}"></label>
    <span class="grow"></span>
    ${trata && F.status === 'nova' ? `<button class="btn primary" id="b-criar" ${sel.size ? '' : 'disabled'}>${ic('cart')} Criar compra (${sel.size})</button><button class="btn" id="b-incluir" ${sel.size ? '' : 'disabled'}>Incluir em compra existente</button>` : ''}
  </div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr>${trata && F.status === 'nova' ? `<th><input type="checkbox" id="sel-todos"></th>` : ''}<th>Data e hora</th><th>Colaborador</th><th>Produto</th><th>Tipo</th><th class="num">Tem</th><th class="num">Precisa</th><th>Observações</th><th>Situação</th><th></th></tr></thead>
  <tbody>${lista.length ? lista.map(s => {
    const p = s.produtoId && produto(s.produtoId);
    return `<tr>${trata && F.status === 'nova' ? `<td><input type="checkbox" data-sel="${esc(s.id)}" ${sel.has(s.id) ? 'checked' : ''}></td>` : ''}
    <td class="nowrap small">${dataHora(s.criadoEm)}</td><td><b>${esc(s.nome)}</b></td>
    <td><b>${esc(s.produtoNome)}</b><div class="tiny muted">${s.produtoId ? esc(s.categoria || '') + (p ? ` · estoque oficial: ${num(p.estoqueAtual)}` : '') : '<span class="tag warn">não cadastrado</span>'}</div></td>
    <td>${s.tipo === 'acabando' ? '<span class="tag warn">Está acabando</span>' : '<span class="tag info">Comprar</span>'}</td>
    <td class="num">${num(s.qtdDisponivel)}</td><td class="num"><b>${num(s.qtdNecessaria)}</b> <span class="tiny muted">${esc(s.unidade || '')}</span></td>
    <td class="small" style="max-width:220px">${esc(s.observacoes || '')}${s.motivo ? `<div class="tiny muted">Motivo: ${esc(s.motivo)}</div>` : ''}</td>
    <td>${tagStatus(STATUS_SOLIC, s.status)}${s.compraNumero ? `<div class="tiny"><a href="#compras/${esc(s.compraId)}">compra nº ${s.compraNumero}</a></div>` : ''}${s.tratadoPor ? `<div class="tiny muted">${esc(s.tratadoPor)}</div>` : ''}</td>
    <td class="nowrap">${trata && s.status === 'nova' ? `<button class="btn sm" data-ciente="${esc(s.id)}" title="Registrar sem gerar compra">Ciente</button> <button class="btn sm danger" data-rej="${esc(s.id)}">Rejeitar</button>` : ''}${s.compraId ? `<button class="btn sm" data-compra="${esc(s.compraId)}">Ver compra</button>` : ''}</td></tr>`;
  }).join('') : `<tr><td colspan="10" class="empty">Nenhuma solicitação ${F.status ? 'nesta situação' : ''}.</td></tr>`}</tbody></table></div>
  <p class="tiny muted" style="margin-top:10px">Dica: selecione várias solicitações (inclusive de colaboradores diferentes) para agrupá-las numa única compra. Itens do mesmo produto são somados.</p>`;

  $$('[data-st]').forEach(b => (b.onclick = () => { F.status = b.dataset.st; sel.clear(); re(); }));
  $('#f-busca').oninput = e => { F.busca = e.target.value; re(); };
  $('#f-setor').onchange = e => { F.setor = e.target.value; re(); };
  $('#f-de').onchange = e => { F.de = e.target.value; re(); };
  $('#f-ate').onchange = e => { F.ate = e.target.value; re(); };
  $$('[data-sel]').forEach(c => (c.onchange = () => { c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel); re(); }));
  const st = $('#sel-todos'); if (st) { st.checked = lista.length && sel.size === lista.length; st.onchange = () => { sel = new Set(st.checked ? lista.map(s => s.id) : []); re(); }; }
  const montarItens = () => {
    const escolhidas = S.solicitacoes.filter(s => sel.has(s.id)), itens = [];
    escolhidas.forEach(s => {
      const chave = s.produtoId || 'livre:' + normalizar(s.produtoNome);
      let it = itens.find(i => i._k === chave);
      if (!it) { it = itemDeProduto(s.produtoId ? produto(s.produtoId) : null, 0, { produtoNome: s.produtoNome, categoria: s.categoria, unidade: s.unidade }); it._k = chave; it.qtd = 0; itens.push(it); }
      it.qtd += Number(s.qtdNecessaria) || 0; it.solicitacaoIds.push(s.id); it.solicitantes.push(s.nome);
    });
    itens.forEach(i => delete i._k);
    return { itens, solicitacaoIds: escolhidas.map(s => s.id) };
  };
  const bc = $('#b-criar'); if (bc) bc.onclick = () => abrirNovaCompra({ ...montarItens(), aoSalvar: () => sel.clear() });
  const bi = $('#b-incluir'); if (bi) bi.onclick = () => { abrirIncluirEmCompra(montarItens()); sel.clear(); };
  $$('[data-rej]').forEach(b => (b.onclick = async () => { const s = S.solicitacoes.find(x => x.id === b.dataset.rej); const mot = await confirmar('Rejeitar solicitação', `Rejeitar o pedido de <b>${esc(s.produtoNome)}</b> feito por ${esc(s.nome)}?`, { ok: 'Rejeitar', perigo: true, campo: 'Motivo *' }); if (mot) try { await atualizarSolicitacoes([s.id], { status: 'rejeitada', motivo: mot }, `Solicitação rejeitada: ${s.produtoNome} (${s.nome}) — ${mot}`); toast('Solicitação rejeitada.'); } catch (e) { toast(erroAmigavel(e), 'bad'); } }));
  $$('[data-ciente]').forEach(b => (b.onclick = async () => { const s = S.solicitacoes.find(x => x.id === b.dataset.ciente); const mot = await confirmar('Registrar sem compra', `Marcar o aviso de <b>${esc(s.produtoNome)}</b> como registrado, sem gerar compra (ex.: há estoque no almoxarifado)?`, { ok: 'Registrar', campo: 'Observação *' }); if (mot) try { await atualizarSolicitacoes([s.id], { status: 'ciente', motivo: mot }, `Solicitação registrada sem compra: ${s.produtoNome} (${s.nome}) — ${mot}`); toast('Registrado.'); } catch (e) { toast(erroAmigavel(e), 'bad'); } }));
  $$('[data-compra]').forEach(b => (b.onclick = () => abrirCompra(b.dataset.compra)));
}
