// Histórico e auditoria: todas as operações, quem fez e quando. Registros não podem ser apagados.
import * as B from './backend.js';
import { S } from './nucleo.js';
import { manter, esc, ic, $, dataHora, normalizar, isoDia, toast } from './util.js';

const F = { de: isoDia(new Date(Date.now() - 30 * 86400000)), entidade: '', usuario: '', busca: '' };
let cache = { de: null, dados: null, parar: null };
const ENT = { produto: 'Produtos', estoque: 'Estoque', compra: 'Compras', solicitacao: 'Solicitações', fornecedor: 'Fornecedores', certificado: 'Certificados', usuario: 'Usuários', colaborador: 'Colaboradores', config: 'Configurações', relatorio: 'Relatórios', sistema: 'Sistema' };

export function render(el, nav) {
  const re = () => manter(() => render(el, nav));
  nav.subtitulo('Registro permanente de quem solicitou, aprovou, comprou, recebeu e alterou dados.');
  if (cache.de !== F.de) {
    if (cache.parar) cache.parar();
    cache = { de: F.de, dados: null, parar: null };
    cache.parar = B.ouvir('auditoria', { where: [['em', '>=', new Date(F.de + 'T00:00')]], orderBy: ['em', 'desc'] }, d => { cache.dados = d; if ((location.hash || '').startsWith('#auditoria')) re(); }, e => { cache.dados = []; toast(e.message, 'bad'); });
  }
  const usuarios = [...new Set((cache.dados || []).map(a => a.nome))].sort();
  const lista = (cache.dados || []).filter(a => (!F.entidade || a.entidade === F.entidade) && (!F.usuario || a.nome === F.usuario) && (!F.busca || normalizar(a.descricao).includes(normalizar(F.busca))));
  el.innerHTML = `
  <div class="filters"><label class="f">Desde<input type="date" class="inp" id="a-de" value="${F.de}"></label>
    <label class="f">Área<select class="inp" id="a-ent"><option value="">Todas</option>${Object.entries(ENT).map(([k, v]) => `<option value="${k}" ${F.entidade === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="f">Usuário<select class="inp" id="a-us"><option value="">Todos</option>${usuarios.map(u => `<option ${F.usuario === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
    <label class="f">Buscar<input class="inp" id="a-b" value="${esc(F.busca)}" placeholder="Produto, compra, nome…"></label></div>
  <div class="alert-box info small" style="margin-bottom:12px">${ic('shield')} As solicitações dos colaboradores ficam registradas com nome, setor, data e hora na tela de Solicitações. Os registros desta tela não podem ser alterados nem excluídos.</div>
  ${!cache.dados ? '<div class="spinner"></div>' : `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data e hora</th><th>Usuário</th><th>Área</th><th>Operação</th></tr></thead>
  <tbody>${lista.map(a => `<tr><td class="small nowrap">${dataHora(a.em)}</td><td class="small"><b>${esc(a.nome)}</b></td><td><span class="tag">${esc(ENT[a.entidade] || a.entidade)}</span></td>
    <td class="small">${esc(a.descricao)}${a.dados && a.acao === 'editar' && typeof a.dados === 'object' && !Array.isArray(a.dados) && Object.values(a.dados).every(v => v && typeof v === 'object' && 'de' in v) ? `<div class="tiny muted">${Object.entries(a.dados).map(([k, v]) => `${esc(k)}: ${esc(JSON.stringify(v.de))} → ${esc(JSON.stringify(v.para))}`).join(' · ')}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Nenhum registro.</td></tr>'}</tbody></table></div>
  <p class="tiny muted">${lista.length} registro(s).</p>`}`;
  $('#a-de').onchange = e => { F.de = e.target.value; re(); };
  $('#a-ent').onchange = e => { F.entidade = e.target.value; re(); };
  $('#a-us').onchange = e => { F.usuario = e.target.value; re(); };
  $('#a-b').oninput = e => { F.busca = e.target.value; re(); };
}
