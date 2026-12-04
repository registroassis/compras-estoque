// Painel inicial: indicadores, pendências prioritárias e gráficos.
import * as B from './backend.js';
import { calcularAlertas } from './alertas.js';
import { S, produtosParaRepor, emCompraAberta, pode } from './nucleo.js';
import { esc, ic, $, $$, num, brl, data, diasDesde, diasAte, mesChave, mesRotulo, situacaoCertificado, comoData, STATUS_COMPRA, sugestaoReposicao } from './util.js';

let charts = [], prodHist = '';
export const dataCompra = c => comoData(c.dataRecebimento) || comoData(c.dataPedido) || comoData(c.criadoEm);
export function ultimosMeses(n = 12) { const r = []; const d = new Date(); d.setDate(1); for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); r.push(mesChave(x)); } return r; }

export const pendencias = () => calcularAlertas();

export function render(el, nav) {
  nav.subtitulo('Visão geral do dia — ' + new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
  const ativos = S.produtos.filter(p => p.ativo !== false);
  const repor = produtosParaRepor();
  const cnt = s => S.compras.filter(c => c.status === s).length;
  const certs = S.certificados.filter(c => c.situacao !== 'substituido').map(situacaoCertificado);
  const K = [
    ['Produtos cadastrados', ativos.length, 'box', '', '#produtos'],
    ['Abaixo do estoque mínimo', repor.length, 'alert', repor.length ? 'bad' : 'ok', '#reposicao'],
    ['Solicitações novas', S.solicitacoes.filter(s => s.status === 'nova').length, 'inbox', 'warn', '#solicitacoes'],
    ['Compras aguardando aprovação', cnt('aguardando_aprovacao'), 'clock', 'warn', '#compras'],
    ['Orçamentos pendentes', cnt('aguardando_orcamento') + cnt('orcamento_recebido'), 'file', '', '#compras'],
    ['Pedidos aguardando recebimento', cnt('pedido_realizado') + cnt('aprovada'), 'truck', '', '#compras'],
    ['Certificados próximos do vencimento', certs.filter(x => x.d !== null && x.d >= 0 && x.d <= 90).length, 'cert', 'warn', '#certificados'],
    ['Certificados vencidos', certs.filter(x => x.k === 'vencido').length, 'cert', certs.some(x => x.k === 'vencido') ? 'bad' : 'ok', '#certificados']
  ];
  const P = pendencias();
  el.innerHTML = `
  <div class="grid g4">${K.map(([l, v, i, c, h]) => `<a class="card kpi ${c}" href="${h}" style="text-decoration:none"><span class="ic">${ic(i)}</span><div class="v">${v}</div><div class="l">${l}</div></a>`).join('')}</div>
  <div class="grid" style="grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);margin-top:16px" id="dash-2">
    <div class="card"><div class="card-h"><h2>Pendências prioritárias</h2><span class="tag ${P.length ? 'bad' : 'ok'}">${P.length} pendência(s)</span></div>
      ${P.length ? `<div style="max-height:430px;overflow:auto">${P.slice(0, 40).map(p => `<a class="pend" href="${p.h}" style="text-decoration:none;color:inherit"><span class="pi tag ${p.cor}" style="padding:0">${ic(p.i)}</span><div class="grow"><b style="color:var(--navy-800)">${esc(p.t)}</b><div class="small muted">${esc(p.d)}</div></div></a>`).join('')}</div>` : `<div class="empty">${ic('check')} Nenhuma pendência. Tudo em dia!</div>`}
    </div>
    <div class="card"><div class="card-h"><h2>Gastos por mês</h2><span class="muted small">compras recebidas · 12 meses</span></div><div class="chart-box"><canvas id="g-gastos"></canvas></div>
      <div class="row between small muted" style="margin-top:8px" id="g-gastos-resumo"></div></div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><div class="card-h"><h2>Compras por mês</h2><span class="muted small">quantidade de compras</span></div><div class="chart-box"><canvas id="g-qtd"></canvas></div></div>
    <div class="card"><div class="card-h"><h2>Gastos por categoria</h2><span class="muted small">12 meses</span></div><div class="chart-box"><canvas id="g-cat"></canvas></div></div>
    <div class="card"><div class="card-h"><h2>Produtos mais comprados</h2><span class="muted small">quantidade recebida · 12 meses</span></div><div class="chart-box"><canvas id="g-top"></canvas></div></div>
    <div class="card"><div class="card-h"><h2>Histórico de estoque</h2><select class="inp" id="g-prod" style="width:auto;max-width:230px"><option value="">Escolha um produto…</option>${ativos.map(p => `<option value="${esc(p.id)}" ${prodHist === p.id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></div><div class="chart-box"><canvas id="g-hist"></canvas><div id="g-hist-vazio" class="empty" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">Selecione um produto para ver a evolução do saldo.</div></div></div>
  </div>`;
  if (window.innerWidth < 900) $('#dash-2').style.gridTemplateColumns = '1fr';
  desenharGraficos();
  $('#g-prod').onchange = e => { prodHist = e.target.value; graficoEstoque(); };
}

const NAVY = '#16365f', GOLD = '#c4a052', GRID = '#e9edf3', TXT = '#4a5568';
async function lib() { return (await import('./charts.js')).Chart; }
function base(extra = {}) {
  return { responsive: true, maintainAspectRatio: false, animation: { duration: 250 }, plugins: { legend: { display: false }, tooltip: { backgroundColor: '#0a1d36', padding: 10, cornerRadius: 8 } },
    scales: { x: { grid: { display: false }, ticks: { color: TXT } }, y: { beginAtZero: true, grid: { color: GRID }, border: { display: false }, ticks: { color: TXT } } }, ...extra };
}
async function desenharGraficos() {
  const Chart = await lib();
  charts.forEach(c => c.destroy()); charts = [];
  if (!$('#g-gastos')) return;
  const meses = ultimosMeses(12);
  const rec = S.compras.filter(c => c.status === 'recebida' || (c.itens || []).some(i => i.qtdRecebida > 0));
  const porMes = Object.fromEntries(meses.map(m => [m, 0])), qtdMes = Object.fromEntries(meses.map(m => [m, 0]));
  const cat = {}, top = {};
  rec.forEach(c => {
    const k = mesChave(dataCompra(c)); if (!(k in porMes)) return;
    porMes[k] += Number(c.valorComprado) || 0; qtdMes[k] += 1;
    (c.itens || []).forEach(i => { const v = (Number(i.valorUnitComprado) || 0) * (Number(i.qtdRecebida) || Number(i.qtd) || 0); const ct = i.categoria || 'Outros materiais'; cat[ct] = (cat[ct] || 0) + v; top[i.produtoNome] = (top[i.produtoNome] || 0) + (Number(i.qtdRecebida) || 0); });
  });
  const brlTick = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  const tipBrl = { callbacks: { label: c => ' ' + brl(c.parsed.y ?? c.parsed.x) } };
  const total = Object.values(porMes).reduce((a, b) => a + b, 0);
  let acum = 0;
  charts.push(new Chart($('#g-gastos'), { type: 'line', data: { labels: meses.map(mesRotulo), datasets: [{ label: 'Gasto no mês', data: meses.map(m => porMes[m]), borderColor: NAVY, backgroundColor: 'rgba(22,54,95,.08)', fill: true, tension: .3, borderWidth: 2, pointRadius: 4, pointBackgroundColor: NAVY, pointHoverRadius: 6 }] },
    options: base({ interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: { ...tipBrl, backgroundColor: '#0a1d36' } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid: { color: GRID }, ticks: { callback: brlTick, color: TXT } } } }) }));
  $('#g-gastos-resumo').innerHTML = `<span>Total 12 meses: <b style="color:var(--navy-800)">${brl(total)}</b></span><span>Média mensal: <b style="color:var(--navy-800)">${brl(total / 12)}</b></span><span>Mês atual: <b style="color:var(--navy-800)">${brl(porMes[meses[11]])}</b></span>`;
  charts.push(new Chart($('#g-qtd'), { type: 'bar', data: { labels: meses.map(mesRotulo), datasets: [{ label: 'Compras', data: meses.map(m => qtdMes[m]), backgroundColor: NAVY, borderRadius: 4, maxBarThickness: 28 }] }, options: base({ scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid: { color: GRID }, ticks: { precision: 0 } } } }) }));
  const cats = Object.entries(cat).sort((a, b) => b[1] - a[1]);
  charts.push(new Chart($('#g-cat'), { type: 'bar', data: { labels: cats.map(c => c[0]), datasets: [{ label: 'Gasto', data: cats.map(c => c[1]), backgroundColor: GOLD, borderRadius: 4, maxBarThickness: 22 }] }, options: base({ indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + brl(c.parsed.x) } } }, scales: { x: { beginAtZero: true, grid: { color: GRID }, ticks: { callback: brlTick } }, y: { grid: { display: false } } } }) }));
  const tops = Object.entries(top).filter(t => t[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
  charts.push(new Chart($('#g-top'), { type: 'bar', data: { labels: tops.map(t => t[0]), datasets: [{ label: 'Quantidade recebida', data: tops.map(t => t[1]), backgroundColor: NAVY, borderRadius: 4, maxBarThickness: 22 }] }, options: base({ indexAxis: 'y', scales: { x: { beginAtZero: true, grid: { color: GRID } }, y: { grid: { display: false } } } }) }));
  graficoEstoque();
}
let gHist = null;
async function graficoEstoque() {
  const Chart = await lib();
  if (gHist) { gHist.destroy(); charts = charts.filter(c => c !== gHist); gHist = null; }
  const vazio = $('#g-hist-vazio'); if (!vazio) return;
  if (!prodHist) { vazio.style.display = 'flex'; return; }
  const movs = (await B.listar('movimentacoes', { where: [['produtoId', '==', prodHist]] })).sort((a, b) => comoData(a.em) - comoData(b.em));
  if (!$('#g-hist')) return;
  const p = S.produtos.find(x => x.id === prodHist);
  vazio.style.display = movs.length ? 'none' : 'flex'; if (!movs.length) { vazio.textContent = 'Sem movimentações registradas.'; return; }
  gHist = new Chart($('#g-hist'), { type: 'line', data: { labels: movs.map(m => data(m.em)), datasets: [
    { label: 'Saldo', data: movs.map(m => m.saldoNovo), borderColor: NAVY, borderWidth: 2, stepped: true, pointRadius: 3, pointBackgroundColor: NAVY },
    { label: 'Estoque mínimo', data: movs.map(() => Number(p && p.estoqueMinimo) || 0), borderColor: '#b42318', borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 }
  ] }, options: base({ interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: true, position: 'bottom', labels: { boxWidth: 14, color: TXT } } } }) });
  charts.push(gHist);
}
