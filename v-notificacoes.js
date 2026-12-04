// Alertas na tela: o que precisa de atenção agora, o que já foi visto e quais tipos cada um acompanha.
import * as B from './backend.js';
import { S, auditar } from './nucleo.js';
import { esc, ic, $, $$, toast, erroAmigavel, TIPOS_NOTIF } from './util.js';
import { meusAlertas, visto, marcarVistos, quer } from './alertas.js';

let filtro = 'nao';
export const prefEfetiva = (u, tipo) => quer(u, tipo);

export function render(el, nav) {
  nav.subtitulo('Os alertas aparecem aqui, no sino do topo e no Painel. Eles somem sozinhos quando a pendência é resolvida.');
  const todos = meusAlertas();
  const lista = todos.filter(x => filtro === 'todos' || !visto(x));
  const nv = todos.filter(x => !visto(x)).length;
  el.innerHTML = `
  <div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)" id="al-g">
    <div class="card"><div class="card-h"><h2>Alertas</h2><div class="row"><div class="chips"><button class="chip ${filtro === 'nao' ? 'on' : ''}" data-fl="nao">Não vistos (${nv})</button><button class="chip ${filtro === 'todos' ? 'on' : ''}" data-fl="todos">Todos (${todos.length})</button></div>
      <button class="btn sm" id="al-todos" ${nv ? '' : 'disabled'}>${ic('check')} Marcar todos como vistos</button></div></div>
      ${lista.length ? lista.map(x => `<div class="pend" style="${visto(x) ? 'opacity:.55' : ''}"><span class="pi tag ${x.cor}" style="padding:0">${ic(x.i)}</span>
        <a class="grow" href="${x.h}" data-ir="${esc(x.k)}" style="text-decoration:none;color:inherit"><b style="color:var(--navy-800)">${esc(x.t)}</b>${!visto(x) ? ' <span class="tag bad">novo</span>' : ''}<div class="small">${esc(x.d)}</div></a>
        ${!visto(x) ? `<button class="btn sm" data-v="${esc(x.k)}" title="Marcar como visto">${ic('check')}</button>` : ''}</div>`).join('') : `<div class="empty">${ic('check')} ${filtro === 'nao' ? 'Nenhum alerta novo.' : 'Nenhuma pendência no momento.'}</div>`}
    </div>
    <div class="card"><div class="card-h"><h2>Quais alertas eu acompanho</h2></div>
      ${TIPOS_NOTIF.map(([k, r]) => `<label class="check" style="padding:7px 0;border-bottom:1px solid var(--line)"><input type="checkbox" data-pref="${k}" ${quer(S.eu, k) ? 'checked' : ''}> ${r}</label>`).join('')}
      <p class="tiny muted">Os tipos desmarcados não aparecem no sino nem nesta lista (continuam no Painel). A administradora principal pode ajustar isso para cada usuário em Configurações → Usuários.</p></div>
  </div>`;
  if (window.innerWidth < 1000) $('#al-g').style.gridTemplateColumns = '1fr';
  $$('[data-fl]').forEach(b => (b.onclick = () => { filtro = b.dataset.fl; render(el, nav); }));
  const marcar = async ls => { try { await marcarVistos(ls); } catch (e) { toast(erroAmigavel(e), 'bad'); } };
  $('#al-todos').onclick = () => marcar(todos.filter(x => !visto(x)));
  $$('[data-v]').forEach(b => (b.onclick = () => marcar(todos.filter(x => x.k === b.dataset.v))));
  $$('[data-ir]').forEach(a => (a.onclick = () => { const x = todos.find(y => y.k === a.dataset.ir); if (x && !visto(x)) marcar([x]); }));
  $$('[data-pref]').forEach(c => (c.onchange = async () => {
    const notificacoes = { ...(S.eu.notificacoes || {}) }; TIPOS_NOTIF.forEach(([k]) => (notificacoes[k] = quer(S.eu, k))); notificacoes[c.dataset.pref] = c.checked;
    try { const l = B.lote(); l.update('usuarios/' + S.uid, { notificacoes }); auditar(l, 'editar', 'usuario', S.uid, `Preferências de alertas alteradas por ${S.eu.nome}`); await l.commit(); toast('Preferência salva.', 'ok'); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  }));
}
