/* Consultor Financeiro (app) — núcleo: dados no próprio aparelho (localStorage) e as mesmas regras
   do consultor do PC: competência de cartão, parcelas, fixos, reserva como conta, meta. Valores em centavos. */
"use strict";
const CHAVE = "finos.cache.v1";   // separado do app do iPhone (mesmo domínio)
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MESES_C = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

// ------------------------------------------------------------------ datas (texto AAAA-MM-DD, sem fuso)
const U = {
  pad: (n) => String(n).padStart(2, "0"),
  hoje() { const d = new Date(); return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`; },
  partes: (s) => [+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)],
  diasNoMes: (a, m) => new Date(a, m, 0).getDate(),
  diaSeguro(a, m, d) { return `${a}-${U.pad(m)}-${U.pad(Math.min(d, U.diasNoMes(a, m)))}`; },
  comp: (s) => s.slice(0, 7),
  compAdd(c, n) { const t = +c.slice(0, 4) * 12 + (+c.slice(5, 7) - 1) + n; return `${Math.floor(t / 12)}-${U.pad((t % 12) + 1)}`; },
  addMeses(s, n) { const [a, m, d] = U.partes(s); const t = a * 12 + (m - 1) + n; return U.diaSeguro(Math.floor(t / 12), (t % 12) + 1, d); },
  addDias(s, n) { const [a, m, d] = U.partes(s); const x = new Date(a, m - 1, d + n); return `${x.getFullYear()}-${U.pad(x.getMonth() + 1)}-${U.pad(x.getDate())}`; },
  difDias(a, b) { const [x, y, z] = U.partes(a), [p, q, r] = U.partes(b); return Math.round((new Date(p, q - 1, r) - new Date(x, y - 1, z)) / 864e5); },
  ultimoDia(c) { return U.diaSeguro(+c.slice(0, 4), +c.slice(5, 7), 31); },
  compNome(c, curto) { const a = +c.slice(0, 4), m = +c.slice(5, 7); return curto ? `${MESES_C[m - 1]}/${String(a).slice(2)}` : `${MESES[m - 1]} de ${a}`; },
  dm(s) { return `${s.slice(8, 10)}/${s.slice(5, 7)}`; },
  diaSemana(s) { const [a, m, d] = U.partes(s); return ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][new Date(a, m - 1, d).getDay()]; },
  id: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
};

// ------------------------------------------------------------------ dinheiro
const brl = (c, dec = 2) => (c < 0 ? "−" : "") + "R$ " + (Math.abs(c) / 100).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const brl0 = (c) => brl(c, 0);
function lerValor(txt) {                       // "45,90" "1.200" "1.200,50" "2 mil" "60k" → centavos
  let s = String(txt || "").toLowerCase().replace(/r\$|\s/g, "");
  let mult = 1;
  if (/mil$/.test(s)) { mult = 1000; s = s.replace(/mil$/, ""); } else if (/k$/.test(s)) { mult = 1000; s = s.slice(0, -1); }
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const v = parseFloat(s);
  return isFinite(v) && v > 0 ? Math.round(v * mult * 100) : 0;
}
function dividir(total, n) { const b = Math.floor(total / n); return [b + (total - b * n), ...Array(n - 1).fill(b)]; }

// ------------------------------------------------------------------ estado
function padrao() {
  return {
    versao: 1, criado: U.hoje(),
    perfil: { nome: "" },
    config: {
      conta: "Conta/Pix", reserva: "Reserva",
      cartoes: [],
      categorias: {
        despesa: ["Alimentação", "Supermercado", "Transporte", "Casa", "Saúde", "Compras", "Vestuário", "Lazer", "Viagem", "Assinatura", "Serviços", "Educação", "Outros"],
        receita: ["Salário", "Vale combustível", "Venda", "Pix", "Outras receitas"],
      },
      limites: {},
      meta: { nome: "Reserva de emergência", valor: 1000000, prazo: `${new Date().getFullYear() + 1}-12-31` },
      reserva_inicial: 0,
      horizonte: 12,
    },
    lanc: [], fixos: [], log: [],
  };
}
let S = carregar();
function carregar() {
  try { const s = JSON.parse(localStorage.getItem(CHAVE)); if (s && s.versao) return Object.assign(padrao(), s); } catch (e) { /* começa do zero */ }
  return padrao();
}
function salvar() { localStorage.setItem(CHAVE, JSON.stringify(S)); }
function registrar(msg) { S.log.unshift([new Date().toISOString().slice(0, 16), msg]); S.log = S.log.slice(0, 200); }

const formas = () => [S.config.conta, ...S.config.cartoes.map((c) => c.nome), S.config.reserva];
const cartao = (f) => S.config.cartoes.find((c) => c.nome === f);

// competência e vencimento — mesma regra do PC: compra ANTES do fechamento entra na fatura do mês
function faturaDe(data, fecha, vence) {
  let fech = data.slice(0, 7) + "-01";
  if (+data.slice(8, 10) >= fecha) fech = U.addMeses(fech, 1);
  const vm = vence > fecha ? fech : U.addMeses(fech, 1);
  const venc = U.diaSeguro(+vm.slice(0, 4), +vm.slice(5, 7), vence);
  return [U.comp(venc), venc];
}
function competencia(forma, data) { const c = cartao(forma); return c ? faturaDe(data, c.fecha, c.vence) : [U.comp(data), data]; }

// ------------------------------------------------------------------ lançar / alterar
function lancar({ tipo, desc, cat, forma, valor, data, parcelas = 1, status = null, fixo = null }) {
  if (!(valor > 0)) throw new Error("Informe um valor maior que zero.");
  const c = cartao(forma), hoje = U.hoje(), grupo = U.id();
  parcelas = Math.max(1, parcelas | 0);
  const [comp0, venc0] = competencia(forma, data);
  const novos = dividir(valor, parcelas).map((v, i) => {
    const comp = U.compAdd(comp0, i);
    const venc = c ? U.diaSeguro(+comp.slice(0, 4), +comp.slice(5, 7), c.vence) : U.addMeses(venc0, i);
    return {
      id: U.id(), data: i === 0 || c ? data : venc, desc, cat, tipo, forma, comp, venc,
      pn: i + 1, pt: parcelas, grupo, fixo, valor: v,
      status: status || (!c && venc <= hoje ? "pago" : "previsto"),
    };
  });
  S.lanc.push(...novos);
  return novos;
}
const grupo = (g) => S.lanc.filter((l) => l.grupo === g).sort((a, b) => a.pn - b.pn);
function apagarGrupo(g) { const n = S.lanc.length; S.lanc = S.lanc.filter((l) => l.grupo !== g); return n - S.lanc.length; }
function apagarUm(id) { S.lanc = S.lanc.filter((l) => l.id !== id); }
function autoPagar(ate = U.hoje()) {
  let n = 0;
  for (const l of S.lanc) if (l.status === "previsto" && l.venc <= ate && !(l.tipo === "receita" && l.venc === ate)) { l.status = "pago"; n++; }
  return n;
}

// ------------------------------------------------------------------ fixos (lançamentos mensais)
function materializarFixos() {
  const ate = U.compAdd(U.comp(U.hoje()), S.config.horizonte || 12);
  let n = 0;
  for (const f of S.fixos.filter((x) => x.ativo)) {
    const do_fixo = S.lanc.filter((l) => l.fixo === f.id).sort((a, b) => (a.data < b.data ? 1 : -1));
    let prox = do_fixo.length ? U.addMeses(do_fixo[0].data, 1) : f.inicio;
    const valor = do_fixo.length ? do_fixo[0].valor : f.valor;
    prox = U.diaSeguro(+prox.slice(0, 4), +prox.slice(5, 7), f.dia);
    for (let guarda = 0; guarda < 400; guarda++) {
      const [c] = competencia(f.forma, prox);
      if (c > ate || (f.fim && prox > f.fim)) break;
      lancar({ tipo: f.tipo, desc: f.desc, cat: f.cat, forma: f.forma, valor, data: prox, status: "previsto", fixo: f.id });
      n++;
      prox = U.addMeses(prox.slice(0, 8) + "01", 1); prox = U.diaSeguro(+prox.slice(0, 4), +prox.slice(5, 7), f.dia);
    }
  }
  return n;
}
function novoFixo({ tipo, desc, cat, forma, valor, dia, inicio, fim }) {
  const hoje = U.hoje();
  if (!inicio) {
    inicio = U.diaSeguro(+hoje.slice(0, 4), +hoje.slice(5, 7), dia);
    if (inicio < hoje) { const p = U.addMeses(hoje.slice(0, 8) + "01", 1); inicio = U.diaSeguro(+p.slice(0, 4), +p.slice(5, 7), dia); }
  }
  const f = { id: U.id(), tipo, desc, cat, forma, valor, dia, inicio, fim: fim || null, ativo: true };
  S.fixos.push(f);
  materializarFixos();
  return f;
}
function fixoValor(f, valor) {
  f.valor = valor;
  const hoje = U.hoje();
  S.lanc.filter((l) => l.fixo === f.id && l.status === "previsto" && l.venc >= hoje).forEach((l) => (l.valor = valor));
}
function fixoEncerrar(f) {
  const hoje = U.hoje();
  const n = S.lanc.filter((l) => l.fixo === f.id && l.status === "previsto" && l.venc > hoje).length;
  S.lanc = S.lanc.filter((l) => !(l.fixo === f.id && l.status === "previsto" && l.venc > hoje));
  f.ativo = false;
  return n;
}

// ------------------------------------------------------------------ consultas
const doMes = (comp) => S.lanc.filter((l) => l.comp === comp);
function totais(comp) {
  const t = { receitas: 0, despesas: 0, da_reserva: 0, aportes: 0, resgates: 0, recebido: 0, pago: 0, pago_conta: 0, guardado: 0 };
  for (const l of doMes(comp)) {
    const ok = l.status === "pago";
    if (l.tipo === "receita") { t.receitas += l.valor; if (ok) t.recebido += l.valor; }
    else if (l.tipo === "despesa") { t.despesas += l.valor; if (ok) t.pago += l.valor; if (l.forma === S.config.reserva) t.da_reserva += l.valor; else if (ok) t.pago_conta += l.valor; }
    else if (l.tipo === "aporte") { t.aportes += l.valor; if (ok) t.guardado += l.valor; }
    else if (l.tipo === "resgate") { t.resgates += l.valor; if (ok) t.guardado -= l.valor; }
  }
  t.reserva = t.aportes - t.resgates;
  t.despesas_conta = t.despesas - t.da_reserva;
  t.antes_reserva = t.receitas - t.despesas_conta;
  t.saldo = t.antes_reserva - t.reserva;
  return t;
}
function saldoReserva(ate = U.hoje(), previsto = false) {
  let s = S.config.reserva_inicial || 0;
  for (const l of S.lanc) {
    if (l.venc > ate || (!previsto && l.status !== "pago")) continue;
    if (l.tipo === "aporte") s += l.valor;
    else if (l.tipo === "resgate") s -= l.valor;
    else if (l.tipo === "despesa" && l.forma === S.config.reserva) s -= l.valor;
  }
  return s;
}
function serieReserva(meses) {
  const c0 = U.comp(U.hoje());
  return Array.from({ length: meses }, (_, i) => { const c = U.compAdd(c0, i); return [c, saldoReserva(U.ultimoDia(c), true)]; });
}
function meta(extraMes = 0) {
  const m = S.config.meta, hoje = U.hoje(), c0 = U.comp(hoje), prazoC = U.comp(m.prazo);
  const nPrazo = Math.max(1, (+prazoC.slice(0, 4) * 12 + +prazoC.slice(5, 7)) - (+c0.slice(0, 4) * 12 + +c0.slice(5, 7)) + 1);
  const serie = serieReserva(Math.max(nPrazo, 13) + 12).map(([c, v], i) => [c, v + extraMes * i]);
  const feito = saldoReserva(hoje);
  const projetado = (serie.find(([c]) => c === prazoC) || serie[serie.length - 1])[1];
  const chega = (serie.find(([, v]) => v >= m.valor) || [null])[0];
  const faltaMeses = Math.max(1, nPrazo);
  return { ...m, feito, projetado, chega, serie: serie.slice(0, Math.max(nPrazo, 13)), noPrazo: !!chega && chega <= prazoC,
    pct: Math.min(1, Math.max(0, feito / m.valor)), necessarioMes: Math.max(0, Math.ceil((m.valor - feito) / faltaMeses)) };
}
function porCategoria(comp, tipo = "despesa") {
  const r = {};
  for (const l of doMes(comp)) if (l.tipo === tipo) r[l.cat] = (r[l.cat] || 0) + l.valor;
  return Object.entries(r).sort((a, b) => b[1] - a[1]);
}
function faturas(comp) {                  // despesas de cartão agrupadas por cartão no mês
  return S.config.cartoes.map((c) => {
    const itens = doMes(comp).filter((l) => l.tipo === "despesa" && l.forma === c.nome);
    return { cartao: c.nome, venc: U.diaSeguro(+comp.slice(0, 4), +comp.slice(5, 7), c.vence), itens,
      total: itens.reduce((a, l) => a + l.valor, 0), paga: itens.length > 0 && itens.every((l) => l.status === "pago") };
  }).filter((f) => f.itens.length);
}
function contasDoMes(comp) {             // a pagar: faturas + contas na conta (exceto as pagas com a reserva)
  const conta = doMes(comp).filter((l) => l.tipo === "despesa" && !cartao(l.forma) && l.forma !== S.config.reserva)
    .map((l) => ({ chave: "l:" + l.id, desc: l.desc + (l.pt > 1 ? ` (${l.pn}/${l.pt})` : ""), venc: l.venc, valor: l.valor, forma: l.forma, paga: l.status === "pago", ids: [l.id] }));
  const fat = faturas(comp).map((f) => ({ chave: "f:" + f.cartao + comp, desc: "Fatura " + f.cartao, venc: f.venc, valor: f.total, forma: f.cartao, paga: f.paga, ids: f.itens.map((l) => l.id), fatura: true }));
  return [...conta, ...fat].sort((a, b) => (a.venc < b.venc ? -1 : 1));
}
function marcar(ids, status) { S.lanc.filter((l) => ids.includes(l.id)).forEach((l) => (l.status = status)); }
function podeGastar() {
  const hoje = U.hoje(), c = U.comp(hoje), t = totais(c);
  const dias = U.difDias(hoje, U.ultimoDia(c)) + 1;
  return { saldo: t.saldo, dias, porDia: Math.max(0, Math.floor(t.saldo / dias)) };
}
function semana(fim = U.hoje()) {
  const ini = U.addDias(fim, -6);
  const gastos = (a, b) => S.lanc.filter((l) => l.tipo === "despesa" && l.pn === 1 && l.data >= a && l.data <= b && !l.fixo).reduce((s, l) => s + l.valor, 0);
  const total = gastos(ini, fim);
  const primeira = S.lanc.reduce((m, l) => (l.data < m ? l.data : m), "9999");
  const ant = [1, 2, 3, 4].filter((k) => U.addDias(ini, -7 * k) >= primeira).map((k) => gastos(U.addDias(ini, -7 * k), U.addDias(fim, -7 * k)));
  return { ini, fim, total, media: ant.length >= 2 ? Math.round(ant.reduce((a, b) => a + b, 0) / ant.length) : 0, semanas: ant.length };
}
function avisos() {
  const hoje = U.hoje(), c = U.comp(hoje), a = [];
  for (const k of contasDoMes(c)) if (!k.paga && k.venc <= U.addDias(hoje, 2) && k.venc >= hoje)
    a.push({ ico: "🧾", tit: k.venc === hoje ? `${k.desc} vence hoje` : `${k.desc} vence ${U.dm(k.venc)}`, sub: brl(k.valor), acao: "pagar", ids: k.ids });
  for (const l of doMes(c)) if (l.tipo === "receita" && l.status === "previsto" && l.venc <= hoje)
    a.push({ ico: "💵", tit: `${l.desc} cai ${l.venc === hoje ? "hoje" : "em " + U.dm(l.venc)}`, sub: "Toque em Caiu quando entrar · " + brl(l.valor), acao: "receber", ids: [l.id] });
  for (const [cat, g] of porCategoria(c)) {
    const lim = S.config.limites[cat];
    if (lim && g > lim) a.push({ ico: "⚠️", tit: `${cat} passou do limite`, sub: `${brl0(g)} de ${brl0(lim)}` });
    else if (lim && g >= lim * 0.8) a.push({ ico: "🟡", tit: `${cat} em ${Math.round((g / lim) * 100)}% do limite`, sub: `${brl0(g)} de ${brl0(lim)}` });
  }
  for (let i = 0; i < 3; i++) { const cc = U.compAdd(c, i), t = totais(cc); if (t.saldo < 0) a.push({ ico: "🔻", tit: `${U.compNome(cc, true)} fecha no vermelho`, sub: brl(t.saldo), comp: cc }); }
  const s = semana();
  if (s.media > 0 && s.total > s.media * 1.2) a.push({ ico: "📈", tit: "Semana acima da média", sub: `${brl0(s.total)} contra ${brl0(s.media)} das últimas 4` });
  return a;
}

// ------------------------------------------------------------------ backup
function exportar() { return JSON.stringify({ formato: "consultor-financeiro-app", exportado: new Date().toISOString(), ...S }, null, 1); }
function importar(txt) {
  const d = JSON.parse(txt);
  if (!d || !Array.isArray(d.lanc) || !d.config) throw new Error("Arquivo não reconhecido.");
  const novo = Object.assign(padrao(), d);
  delete novo.formato; delete novo.exportado;
  S = novo; salvar();
  return S.lanc.length;
}
function iniciarDia() { const n = materializarFixos() + autoPagar(); if (n) salvar(); }
