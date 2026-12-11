/* FinOS (site do Consultor Financeiro) — telas. Mesmo motor e mesmos dados do app; tudo fica salvo neste navegador. */
"use strict";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ICON = {
  inicio: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  despesas: '<path d="M12 4v16M6 14l6 6 6-6"/>',
  receitas: '<path d="M12 20V4M6 10l6-6 6 6"/>',
  reserva: '<path d="M4 9h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 9l2-5h12l2 5M10 13h4"/>',
  ia: '<path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4zM18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
};
const TELAS = [["inicio", "Resumo"], ["despesas", "Despesas"], ["receitas", "Receitas"], ["reserva", "Reserva"], ["ia", "Consultor IA"]];
const EMOJI = { "Alimentação": "🍔", "Supermercado": "🛒", "Mercado": "🛒", "Transporte": "⛽", "Combustível": "⛽", "Casa": "🏠", "Saúde": "💊",
  "Compras": "🛍️", "Vestuário": "👕", "Lazer": "🎉", "Viagem": "✈️", "Assinatura": "📺", "Serviços": "🔧", "Educação": "📚", "Outros": "📦",
  "Salário": "💼", "Vale combustível": "⛽", "Venda": "🏷️", "Pix": "⚡", "Outras receitas": "💵", "Reserva": "🏦", "Dízimo/Ofertas": "⛪" };
const emo = (l) => (l.tipo === "aporte" || l.tipo === "resgate" ? "🏦" : EMOJI[l.cat] || (l.tipo === "receita" ? "💵" : "💳"));

const V = { tela: "inicio", comp: U.comp(U.hoje()), fDesp: "todas", fRec: "todas", sim: 0, chat: [] };
try { V.chat = JSON.parse(sessionStorage.getItem("consultor.chat") || "[]"); } catch (e) { V.chat = []; }

// ------------------------------------------------------------------ util de tela
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.toggle("erro", /^(Não|Digite|Diga|Escolha|Valor inválido|Deixe|Permissão)/.test(msg)); t.hidden = true; void t.offsetWidth; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600); }
function feito(msg) { salvar(); render(); if (msg) toast(msg); }
function abrir(html) { $("#folha").innerHTML = '<div class="alca"></div>' + html; $("#folha").hidden = $("#veu").hidden = false; $("#folha").scrollTop = 0; }
function fechar() { $("#folha").hidden = $("#veu").hidden = true; $("#folha").innerHTML = ""; }
const topoFolha = (tit, salvar = "Salvar") => `<div class="folha-topo"><button class="link" data-acao="fechar">Cancelar</button><b>${tit}</b>${salvar ? `<button class="link forte" data-acao="salvar">${salvar}</button>` : "<span style='width:60px'></span>"}</div>`;
const chips = (nome, opcoes, sel) => `<div class="chips" data-chips="${nome}">${opcoes.map((o) => `<b class="chip ${o === sel ? "on" : ""}" data-v="${esc(o)}">${EMOJI[o] ? EMOJI[o] + " " : ""}${esc(o)}</b>`).join("")}</div>`;
const valorChip = (nome) => { const e = document.querySelector(`[data-chips="${nome}"] .chip.on`); return e ? e.dataset.v : null; };

// ------------------------------------------------------------------ navegação
function nav() {
  const b = (id, nome, curto) => `<button class="${id === V.tela ? "on" : ""}" data-tela="${id}"><svg viewBox="0 0 24 24">${ICON[id]}</svg><span>${curto ? nome.replace("Consultor ", "") : nome}</span><span class="tecla">${TELAS.findIndex((t) => t[0] === id) + 1}</span></button>`;
  $("#navLado").innerHTML = TELAS.map(([i, n]) => b(i, n)).join("");
  $("#navAbas").innerHTML = TELAS.map(([i, n]) => b(i, n, true)).join("");
  const h = U.hoje();
  $("#topoSub").textContent = `${U.diaSemana(h)[0].toUpperCase() + U.diaSemana(h).slice(1)}, ${+h.slice(8, 10)} de ${MESES[+h.slice(5, 7) - 1]}`;
  const tit = TELAS.find((t) => t[0] === V.tela)[1];
  if ($("#topoTit").textContent !== tit) { $("#topoTit").textContent = tit; $("#topoTit").dataset.t = tit; FX.glitch($("#topoTit")); }
  $("#trilha").textContent = { inicio: "resumo", despesas: "despesas", receitas: "receitas", reserva: "reserva", ia: "consultor-ia" }[V.tela] + (V.tela === "reserva" || V.tela === "ia" ? "" : "/" + V.comp);
  NUVEM.atualiza();
  $("#nomePerfil").textContent = "Finanças · " + (S.perfil.nome || "");
  const n = avisos().length;
  $("#pontoAviso").hidden = !n;
  if ("setAppBadge" in navigator) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}
const mesNav = () => `<div class="mesnav"><button data-acao="mes" data-n="-1">‹</button><b>${U.compNome(V.comp)[0].toUpperCase() + U.compNome(V.comp).slice(1)}</b><button data-acao="mes" data-n="1">›</button>${V.comp !== U.comp(U.hoje()) ? '<button data-acao="mes" data-n="0">Hoje</button>' : ""}</div>`;

// ------------------------------------------------------------------ gráficos (SVG próprio, sem biblioteca)
let W = 640; const H = 220, M = { e: 46, d: 10, t: 12, b: 26 };
const cu = (c, dec = 0) => `<span data-cu="${c}" data-dec="${dec}">${brl(c, dec)}</span>`;   // número com contador animado
const kfmt = (v) => (Math.abs(v) >= 100000 ? (v / 100000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil" : Math.round(v / 100));
function teto(v) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1)))); return Math.ceil(v / p) * p; }
function eixoY(max, passos = 4) {
  let s = "";
  for (let i = 0; i <= passos; i++) {
    const v = (max / passos) * i, y = H - M.b - (v / max) * (H - M.t - M.b);
    s += `<line class="grd" x1="${M.e}" x2="${W - M.d}" y1="${y}" y2="${y}"/><text x="${M.e - 8}" y="${y + 4}" text-anchor="end">${kfmt(v)}</text>`;
  }
  return s;
}
function grafBarras() {
  const atual = U.comp(U.hoje());
  const meses = Array.from({ length: 8 }, (_, i) => { const c = U.compAdd(V.comp, i - 5), t = totais(c); return { c, r: t.receitas, d: t.despesas_conta, prev: c > atual }; });
  const max = teto(Math.max(...meses.map((m) => Math.max(m.r, m.d)), 100000));
  const n = meses.length, larg = (W - M.e - M.d) / n, bw = Math.min(16, larg / 3.2), y = (v) => H - M.b - (v / max) * (H - M.t - M.b);
  let s = eixoY(max);
  meses.forEach((m, i) => {
    const cx = M.e + larg * i + larg / 2;
    const barra = (v, x, cor) => { if (!v) return ""; const h = H - M.b - y(v), r = Math.min(4, h);
      return `<path class="bar" style="animation-delay:${(i * 0.06).toFixed(2)}s" d="M${x} ${H - M.b}V${y(v) + r}q0 -${r} ${r} -${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${H - M.b}z" fill="var(${cor})"/>`; };
    s += `<g class="col">` + barra(m.r, cx - bw - 1, m.prev ? "--s1-claro" : "--s1") + barra(m.d, cx + 1, m.prev ? "--s2-claro" : "--s2") + `</g>`;
    s += `<text x="${cx}" y="${H - 8}" text-anchor="middle" ${m.c === V.comp ? 'style="fill:var(--tinta);font-weight:700"' : ""}>${MESES_C[+m.c.slice(5, 7) - 1]}</text>`;
    s += `<rect x="${cx - larg / 2}" y="${M.t}" width="${larg}" height="${H - M.t - M.b}" fill="transparent" data-comp="${m.c}" data-dica="${U.compNome(m.c, true)}${m.prev ? " (previsto)" : ""}|Receitas: ${brl0(m.r)}|Despesas: ${brl0(m.d)}|Sobra antes da reserva: ${brl0(m.r - m.d)}"/>`;
  });
  return `<svg class="graf" viewBox="0 0 ${W} ${H}">${s}</svg>`;
}
function grafReserva(extra = 0) {
  const m = meta(extra), serie = m.serie, n = serie.length;
  const max = teto(Math.max(m.valor * 1.1, ...serie.map(([, v]) => v), 100000));
  const x = (i) => M.e + ((W - M.e - M.d) / Math.max(1, n - 1)) * i, y = (v) => H - M.b - (Math.max(0, v) / max) * (H - M.t - M.b);
  const pts = serie.map(([, v], i) => `${x(i)} ${y(v)}`);
  let s = eixoY(max);
  s += `<defs><linearGradient id="gRes" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00f0ff" stop-opacity=".35"/><stop offset="1" stop-color="#00f0ff" stop-opacity="0"/></linearGradient></defs>`;
  s += `<path d="M${pts.join("L")}L${x(n - 1)} ${H - M.b}L${x(0)} ${H - M.b}z" fill="url(#gRes)"/>`;
  s += `<line x1="${M.e}" x2="${W - M.d}" y1="${y(m.valor)}" y2="${y(m.valor)}" stroke="var(--mudo)" stroke-width="1.5" stroke-dasharray="5 5"/>`;
  s += `<text x="${W - M.d}" y="${y(m.valor) - 6}" text-anchor="end">meta ${brl0(m.valor)}</text>`;
  s += `<path class="linha-res" d="M${pts.join("L")}" stroke="var(--s1)" stroke-width="2.5" fill="none"/>`;
  s += `<circle class="pulso" cx="${x(0)}" cy="${y(serie[0][1])}" r="5" fill="var(--s1)"/><circle cx="${x(0)}" cy="${y(serie[0][1])}" r="5" fill="var(--s1)" stroke="#05070d" stroke-width="2"/>`;
  const passo = Math.max(1, Math.ceil(n / 5));
  serie.forEach(([c, v], i) => {
    if (i % passo === 0 || i === n - 1) s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${U.compNome(c, true)}</text>`;
    s += `<rect x="${x(i) - 10}" y="${M.t}" width="20" height="${H - M.t - M.b}" fill="transparent" data-dica="${U.compNome(c, true)}|Saldo previsto: ${brl0(v)}"/>`;
  });
  return `<svg class="graf" viewBox="0 0 ${W} ${H}">${s}</svg>`;
}
function dicas() {
  let el = document.querySelector(".dica");
  if (!el) { el = document.createElement("div"); el.className = "dica"; el.hidden = true; document.body.append(el); }
  document.querySelectorAll("[data-dica]").forEach((a) => {
    const mostra = (e) => { const [t, ...l] = a.dataset.dica.split("|"); el.innerHTML = `<b>${t}</b>${l.join("<br>")}`; el.hidden = false;
      const px = e.touches ? e.touches[0].clientX : e.clientX, py = e.touches ? e.touches[0].clientY : e.clientY;
      el.style.left = Math.max(8, Math.min(px + 14, innerWidth - el.offsetWidth - 8)) + "px"; el.style.top = Math.max(8, py - el.offsetHeight - 14) + "px"; };
    a.onmousemove = mostra; a.ontouchstart = mostra; a.onmouseleave = () => (el.hidden = true);
  });
}

// ------------------------------------------------------------------ pedaços reutilizados
function itemLanc(l, extra = "", naReserva = false) {
  const sinal = naReserva ? (l.tipo === "aporte" ? "+" : "−") : l.tipo === "receita" || l.tipo === "resgate" ? "+" : "−";
  const sub = [l.cat, l.forma, l.pt > 1 ? `${l.pn}/${l.pt}` : "", l.fixo ? "fixo" : ""].filter(Boolean).join(" · ");
  return `<div class="item toque" data-acao="editar" data-id="${l.id}"><div class="ico">${emo(l)}</div>
    <div class="txt"><b>${esc(l.desc)}</b><small>${esc(sub)}</small></div>
    <div class="val num ${sinal === "+" ? "pos" : ""}">${sinal}${brl(l.valor)}<small>${U.dm(l.data)}${l.status === "previsto" ? " · previsto" : l.tipo === "receita" ? " · recebido ✓" : ""}</small></div>${extra}</div>`;
}
function cartaoContas(comp, titulo = "Contas do mês") {
  const k = contasDoMes(comp), hoje = U.hoje(), falta = k.filter((x) => !x.paga).reduce((a, x) => a + x.valor, 0);
  return `<div class="cartao"><h2>${titulo} <small>falta ${brl0(falta)}</small></h2><div class="lista">${k.length ? k.map((x) =>
    `<div class="item"><div class="ico">${x.fatura ? "💳" : x.forma === "Reserva" ? "🏦" : "⚡"}</div><div class="txt"><b>${esc(x.desc)}</b><small>${U.dm(x.venc)} · ${esc(x.forma)}</small></div>
     <div class="val num">${brl(x.valor)}</div>${x.paga ? '<span class="pilula ok">Paga</span>' : `<button class="botao ${x.venc < hoje ? "" : "claro"}" data-acao="pagar" data-ids="${x.ids.join(",")}" data-desc="${esc(x.desc)}" data-valor="${x.valor}">Pagar</button>`}</div>`).join("")
    : '<div class="vazio">Nenhuma conta neste mês.</div>'}</div></div>`;
}

// ------------------------------------------------------------------ telas
const T = {};
T.inicio = () => {
  const t = totais(V.comp), pct = (a, b) => (b ? Math.round((a / b) * 100) : 0), m = meta(0), av = avisos();
  return `${mesNav()}<div class="grade">
    <div class="cartao heroi c12"><i class="borda"></i><i class="grade-bg"></i>
      <div class="rot">&gt; Sobra do mês</div>
      <div class="grande num ${t.saldo < 0 ? "neg" : ""}">${cu(t.saldo)}</div>
      <div class="expl">${t.saldo < 0 ? "▼ Fecha no vermelho se nada mudar — " : ""}entra ${brl0(t.receitas)}, sai ${brl0(t.despesas_conta)} e vai para a reserva ${brl0(t.reserva)}.</div>
      <div class="trio">
        <div data-acao="ir" data-tela="receitas"><span>Receitas</span><b class="num">${cu(t.receitas)}</b><div class="barra"><i style="width:${pct(t.recebido, t.receitas)}%"></i></div><i>${brl0(t.recebido)} recebido · falta ${brl0(t.receitas - t.recebido)}</i></div>
        <div data-acao="ir" data-tela="despesas"><span>Despesas</span><b class="num">${cu(t.despesas_conta)}</b><div class="barra"><i style="width:${pct(t.pago_conta, t.despesas_conta)}%"></i></div><i>${brl0(t.pago_conta)} pago · falta ${brl0(t.despesas_conta - t.pago_conta)}</i></div>
        <div data-acao="ir" data-tela="reserva"><span>Reserva</span><b class="num">${cu(t.reserva)}</b><div class="barra"><i style="width:${pct(t.guardado, t.reserva)}%"></i></div><i>${brl0(t.guardado)} guardado</i></div>
      </div>
    </div>
    <div class="cartao c7"><h2>Receitas x despesas <small>clique num mês para abrir</small></h2>
      <div class="legenda"><span><i style="background:var(--s1)"></i>Receitas</span><span><i style="background:var(--s2)"></i>Despesas</span><span><i style="background:var(--s1-claro)"></i>Previsto</span></div>
      ${grafBarras()}</div>
    <div class="cartao c5"><h2>Projeção da reserva <small>até ${U.compNome(U.comp(m.prazo), true)}</small></h2>
      <div class="legenda"><span><i style="background:var(--s1)"></i>Saldo previsto</span><span><i class="tra"></i>Meta</span></div>
      ${grafReserva()}<p class="sub">${m.chega ? `Bate a meta em <b>${U.compNome(m.chega, true)}</b>${m.noPrazo ? ", dentro do prazo." : ", depois do prazo."}` : "No ritmo atual não bate a meta."}</p></div>
    <div class="c7">${cartaoContas(V.comp, "Contas a pagar")}</div>
    <div class="cartao c5"><h2>Avisos <small>${av.length || ""}</small></h2><div class="lista">${av.length ? av.slice(0, 6).map(itemAviso).join("") : '<div class="vazio">Tudo em dia ✅</div>'}</div></div>
  </div>`;
};
const itemAviso = (a) => `<div class="item ${a.acao || a.comp ? "toque" : ""}" ${a.acao ? `data-acao="${a.acao}" data-ids="${a.ids.join(",")}"` : a.comp ? `data-acao="abrirmes" data-comp="${a.comp}"` : ""}><div class="ico">${a.ico}</div><div class="txt"><b>${esc(a.tit)}</b><small>${esc(a.sub)}</small></div>${a.acao || a.comp ? '<span style="color:var(--mudo)">›</span>' : ""}</div>`;

T.despesas = () => {
  const lista = doMes(V.comp).filter((l) => l.tipo === "despesa" && (V.fDesp === "todas" || (V.fDesp === "apagar" ? l.status === "previsto" : !!cartao(l.forma))))
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  const dias = {}; lista.forEach((l) => (dias[l.data] = dias[l.data] || []).push(l));
  const cats = porCategoria(V.comp), lim = S.config.limites, tot = totais(V.comp);
  const todas = [...new Set([...cats.map(([k]) => k), ...Object.keys(lim)])];
  return `${mesNav()}<div class="grade">
    <div class="cartao c5"><h2>Por categoria <small>gasto x limite</small></h2>
      ${todas.length ? todas.map((k) => { const g = (cats.find((c) => c[0] === k) || [0, 0])[1], l = lim[k] || 0;
        return `<div class="cat toque" data-acao="limite" data-cat="${esc(k)}"><div class="ico">${EMOJI[k] || "📦"}</div><div><b>${esc(k)}</b><br><small>${l ? `limite ${brl0(l)}` : "sem limite · toque para definir"}</small></div>
        <div class="val num"><b>${brl0(g)}</b></div><div class="barra"><i class="${l && g > l ? "estourou" : ""}" style="width:${l ? Math.min(100, Math.round((g / l) * 100)) : 100}%;${l ? "" : "opacity:.25"}"></i></div></div>`; }).join("")
      : '<div class="vazio">Sem despesas neste mês.</div>'}
    </div>
    <div class="cartao c7"><h2>Lançamentos <small>${brl0(tot.despesas)} no mês</small></h2>
      <div class="seg" data-seg="fDesp">${[["todas", "Todas"], ["apagar", "A pagar"], ["cartoes", "Cartões"]].map(([v, n]) => `<button class="${V.fDesp === v ? "on" : ""}" data-v="${v}">${n}</button>`).join("")}</div>
      ${Object.keys(dias).length ? Object.entries(dias).map(([d, ls]) => `<div class="dia">${d === U.hoje() ? "Hoje" : d === U.addDias(U.hoje(), -1) ? "Ontem" : U.diaSemana(d) + ", " + U.dm(d)}</div>${ls.map((l) => itemLanc(l)).join("")}`).join("")
        : '<div class="vazio">Nada aqui. Toque em + para lançar.</div>'}
    </div>
    <div class="c12">${cartaoContas(V.comp)}</div>
  </div>`;
};

T.receitas = () => {
  const todas = doMes(V.comp).filter((l) => l.tipo === "receita").sort((a, b) => (a.venc < b.venc ? -1 : 1));
  const lista = todas.filter((l) => V.fRec === "todas" || (V.fRec === "areceber" ? l.status !== "pago" : l.status === "pago"));
  const falta = todas.filter((l) => l.status !== "pago").reduce((a, l) => a + l.valor, 0), ok = todas.reduce((a, l) => a + l.valor, 0) - falta;
  return `${mesNav()}<div class="grade">
    <div class="cartao heroi c12"><i class="borda"></i><i class="grade-bg"></i><div class="rot">&gt; A receber em ${U.compNome(V.comp)}</div><div class="grande num">${cu(falta, 2)}</div>
      <div class="expl">${brl0(ok)} já entrou de ${brl0(ok + falta)} previstos.</div></div>
    <div class="cartao c12"><h2>Receitas do mês</h2>
      <div class="seg" data-seg="fRec">${[["todas", "Todas"], ["areceber", "A receber"], ["recebidas", "Recebidas"]].map(([v, n]) => `<button class="${V.fRec === v ? "on" : ""}" data-v="${v}">${n}</button>`).join("")}</div>
      <div class="lista">${lista.length ? lista.map((l) => itemLanc(l, l.status === "pago" ? "" : `<button class="botao" data-acao="receber" data-ids="${l.id}">Caiu ✓</button>`)).join("") : '<div class="vazio">Nenhuma receita aqui.</div>'}</div>
      <button class="botao-grande claro" data-acao="novo" data-tipo="receita">+ Lançar receita</button></div>
  </div>`;
};

T.reserva = () => {
  const m = meta(0), r = 54, c = 2 * Math.PI * r, hoje = U.hoje();
  const fixosR = S.fixos.filter((f) => f.ativo && (f.tipo === "aporte" || f.tipo === "resgate"));
  const movs = S.lanc.filter((l) => (l.tipo === "aporte" || l.tipo === "resgate" || (l.tipo === "despesa" && l.forma === S.config.reserva)) && l.venc <= hoje)
    .sort((a, b) => (a.venc < b.venc ? 1 : -1)).slice(0, 8);
  return `<div class="grade">
    <div class="cartao c5"><h2>${esc(m.nome)} <small>até ${U.dm(m.prazo)}/${m.prazo.slice(2, 4)}</small></h2>
      <div class="anel" style="margin-top:14px">
        <svg viewBox="0 0 140 140"><circle class="giro" cx="70" cy="70" r="66" stroke="var(--acento-2)" stroke-width="1" stroke-dasharray="2 6" fill="none" opacity=".7"/>
        <circle cx="70" cy="70" r="${r}" stroke="var(--grade)" stroke-width="12" fill="none"/>
        <circle class="arco" cx="70" cy="70" r="${r}" stroke="var(--acento)" stroke-width="12" stroke-linecap="round" fill="none" stroke-dasharray="${c * m.pct} ${c}" transform="rotate(-90 70 70)"/>
        <text x="70" y="77" text-anchor="middle" font-size="22" font-weight="700" fill="var(--tinta)" stroke="none">${Math.round(m.pct * 100)}%</text></svg>
        <div><small class="sub">Saldo hoje</small><div class="grande num">${cu(m.feito)}</div><p class="sub">meta ${brl0(m.valor)} · ${m.chega ? `chega em <b>${U.compNome(m.chega, true)}</b>` : "não chega no ritmo atual"}</p></div>
      </div>
      <div style="display:flex;gap:8px;margin-top:14px"><button class="botao" data-acao="novo" data-tipo="aporte">Guardar</button><button class="botao claro" data-acao="novo" data-tipo="resgate">Resgatar</button><button class="botao claro" data-acao="meta">Meta</button></div>
      <div class="dia">Plano fixo</div>
      ${fixosR.length ? fixosR.map((f) => `<div class="item toque" data-acao="fixo" data-id="${f.id}"><div class="ico">🏦</div><div class="txt"><b>${esc(f.desc)}</b><small>todo dia ${f.dia}${f.fim ? " até " + U.compNome(U.comp(f.fim), true) : ""}</small></div><div class="val num">${f.tipo === "resgate" ? "−" : ""}${brl0(f.valor)}</div></div>`).join("") : '<div class="vazio">Sem aporte fixo. Use Ajustes → Fixos.</div>'}
      <div class="dia">Últimos movimentos</div>
      ${movs.length ? movs.map((l) => itemLanc(l, "", true)).join("") : '<div class="vazio">Ainda sem movimentos.</div>'}
    </div>
    <div class="cartao c7"><h2>Evolução e projeção</h2>
      <div class="legenda"><span><i style="background:var(--s1)"></i>Saldo previsto</span><span><i class="tra"></i>Meta</span></div>
      <div id="grafRes">${grafReserva(V.sim * 100)}</div>
      <div class="dia">Simular: guardar a mais por mês</div>
      <input type="range" class="faixa" min="0" max="2000" step="50" value="${V.sim}" id="sim">
      <p class="sub" id="simTxt">${simTxt()}</p>
    </div>
  </div>`;
};
function simTxt() {
  if (!V.sim) return "Arraste para ver quando você chega na meta guardando mais.";
  const a = meta(0), n = meta(V.sim * 100);
  return `Guardando <b>+${brl0(V.sim * 100)}/mês</b>: meta em <b>${n.chega ? U.compNome(n.chega, true) : "—"}</b>${a.chega ? ` (hoje: ${U.compNome(a.chega, true)})` : ""} · no prazo: <b>${brl0(n.projetado)}</b>.`;
}

T.ia = () => `<div class="grade"><div class="cartao c12">
  <h2>Consultor IA <small>roda local · usa só os seus números</small></h2>
  <div class="chat" id="chat" style="margin-top:14px">${V.chat.length ? V.chat.map(([q, t]) => `<div class="bolha ${q}">${q === "eu" ? esc(t) : t}</div>`).join("")
    : `<div class="bolha ia">Oi${S.perfil.nome ? ", " + esc(S.perfil.nome) : ""}! Pergunte sobre o seu dinheiro ou toque numa sugestão.</div>`}</div>
  <div class="sugs">${IA.SUGESTOES.map((s) => `<button data-acao="perguntar" data-q="${esc(s)}">${s}</button>`).join("")}</div>
  <form class="entrada" id="formIA"><input id="pergunta" placeholder="Pergunte sobre seu dinheiro…" autocomplete="off"><button><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></form>
  ${V.chat.length ? '<button class="link" style="margin-top:10px;font-size:14px" data-acao="limparchat">Limpar conversa</button>' : ""}
</div></div>`;

let ultimaVista = "";
function render(forcarAnima = false) {
  W = innerWidth < 860 ? 380 : 640;
  nav();
  const vista = V.tela + V.comp, anima = forcarAnima || vista !== ultimaVista; ultimaVista = vista;
  $("#tela").classList.remove("anima"); $("#tela").innerHTML = T[V.tela]();
  if (anima) { void $("#tela").offsetWidth; $("#tela").classList.add("anima"); FX.contar($("#tela")); }
  else $("#tela").querySelectorAll("[data-cu]").forEach((e) => (e.textContent = brl(+e.dataset.cu, +e.dataset.dec || 0)));
  dicas();
  const sim = $("#sim");
  if (sim) sim.oninput = () => { V.sim = +sim.value; $("#grafRes").innerHTML = grafReserva(V.sim * 100); $("#simTxt").innerHTML = simTxt(); dicas(); };
  const f = $("#formIA");
  if (f) f.onsubmit = (e) => { e.preventDefault(); perguntar($("#pergunta").value); };
  const chat = $("#chat"); if (chat) chat.lastElementChild?.scrollIntoView({ block: "nearest" });
}
function perguntar(q) {
  q = (q || "").trim(); if (!q) return;
  const resp = IA.responder(q).replace(/\n/g, "<br>");
  V.chat.push(["eu", q], ["ia", resp]);
  V.chat = V.chat.slice(-30); sessionStorage.setItem("consultor.chat", JSON.stringify(V.chat));
  render(); setTimeout(() => $("#pergunta")?.focus(), 50);
  const ult = document.querySelector("#chat .bolha.ia:last-child"); if (ult) FX.digitar(ult, resp);
}

// ------------------------------------------------------------------ folhas (lançar, editar, ajustes)
const TIPOS = [["despesa", "Despesa"], ["receita", "Receita"], ["aporte", "Guardar"], ["resgate", "Resgatar"]];
function folhaNovo(tipo = "despesa") {
  const cats = tipo === "receita" ? S.config.categorias.receita : S.config.categorias.despesa;
  const hoje = U.hoje();
  abrir(`${topoFolha("Novo lançamento")}
    <div class="seg" data-seg="tipoNovo">${TIPOS.map(([v, n]) => `<button class="${v === tipo ? "on" : ""}" data-v="${v}">${n}</button>`).join("")}</div>
    <div class="valor-grande"><small>R$</small><input id="fValor" inputmode="decimal" placeholder="0,00" autocomplete="off"></div>
    <div class="grupo">
      <label class="linha"><span>${tipo === "receita" ? "De onde" : tipo === "despesa" ? "Onde foi" : "Descrição"}</span><input id="fDesc" placeholder="${tipo === "despesa" ? "ex.: Posto Shell" : tipo === "receita" ? "ex.: Salário" : tipo === "aporte" ? "Reserva" : "Resgate"}" value="${tipo === "aporte" ? "Reserva" : tipo === "resgate" ? "Resgate da reserva" : ""}"></label>
      ${tipo === "despesa" || tipo === "receita" ? `<div class="linha coluna"><span>Categoria</span>${chips("cat", cats, tipo === "receita" ? "Salário" : null)}</div>` : ""}
      ${tipo === "despesa" ? `<div class="linha coluna"><span>Pagou com</span>${chips("forma", formas(), S.config.conta)}</div>` : ""}
      <label class="linha"><span>Data</span><input type="date" id="fData" value="${hoje}"></label>
      ${tipo === "despesa" ? `<div class="linha" id="linhaParc"><span>Parcelas</span><div class="passo"><button data-acao="parc" data-n="-1">−</button><b id="fParc">1x</b><button data-acao="parc" data-n="1">+</button></div></div>` : ""}
      <div class="linha"><span>Todo mês</span><small class="mini">vira um fixo (salário, aluguel…)</small><i class="chave" data-chave="fFixo"></i></div>
    </div>
    <p class="nota" id="fNota"></p>`);
  $("#folha").dataset.modo = "novo"; $("#folha").dataset.tipo = tipo;
  notaNovo();
  setTimeout(() => $("#fValor").focus(), 150);
}
function notaNovo() {
  const n = $("#fNota"); if (!n) return;
  const forma = valorChip("forma"), data = $("#fData").value || U.hoje(), c = cartao(forma);
  const parc = parseInt($("#fParc")?.textContent) || 1;
  $("#linhaParc") && ($("#linhaParc").style.display = c ? "" : "none");
  if (c) { const [comp] = competencia(forma, data); n.innerHTML = `Cai na fatura ${esc(c.nome)} de <b>${U.compNome(comp)}</b> (fecha dia ${c.fecha}, vence dia ${c.vence})${parc > 1 ? ` · ${parc} parcelas até ${U.compNome(U.compAdd(comp, parc - 1), true)}` : ""}.`; }
  else if (forma === S.config.reserva) n.innerHTML = "Sai da <b>reserva</b> e conta na categoria.";
  else n.textContent = "";
}
function salvarNovo() {
  const tipo = $("#folha").dataset.tipo, valor = lerValor($("#fValor").value);
  if (!valor) return toast("Digite o valor.");
  const desc = ($("#fDesc").value || "").trim() || (tipo === "aporte" ? "Reserva" : tipo === "resgate" ? "Resgate da reserva" : "");
  if (!desc) return toast(tipo === "receita" ? "Diga de onde veio." : "Diga onde foi.");
  const cat = tipo === "aporte" || tipo === "resgate" ? "Reserva" : valorChip("cat");
  if (!cat) return toast("Escolha a categoria.");
  const forma = tipo === "despesa" ? valorChip("forma") : tipo === "resgate" ? S.config.reserva : S.config.conta;
  const data = $("#fData").value || U.hoje(), parc = parseInt($("#fParc")?.textContent) || 1;
  const fixo = document.querySelector('[data-chave="fFixo"]').classList.contains("on");
  if (fixo) {
    const f = novoFixo({ tipo, desc, cat, forma, valor, dia: +data.slice(8, 10), inicio: data });
    registrar(`fixo novo: ${desc} ${brl(valor)}`);
    fechar(); return feito(`Fixo criado: ${desc} — ${brl(valor)} todo dia ${f.dia}.`);
  }
  const dup = S.lanc.find((l) => l.valor === valor && l.pn === 1 && Math.abs(U.difDias(l.data, data)) <= 3 && l.desc.toLowerCase() === desc.toLowerCase());
  if (dup && !confirm(`Já existe "${dup.desc}" de ${brl(valor)} em ${U.dm(dup.data)}. Lançar mesmo assim?`)) return;
  const n = lancar({ tipo, desc, cat, forma, valor, data, parcelas: parc });
  registrar(`lançado: ${tipo} ${desc} ${brl(valor)}`);
  if (n[0].comp !== V.comp && V.tela !== "reserva") V.comp = n[0].comp;
  fechar();
  feito(`${{ despesa: "Despesa lançada", receita: "Receita lançada", aporte: "Guardado na reserva", resgate: "Resgatado da reserva" }[tipo]}: ${desc} — ${brl(valor)}${parc > 1 ? ` em ${parc}x` : ""}.`);
}

function folhaEditar(id) {
  const l = S.lanc.find((x) => x.id === id); if (!l) return;
  const g = grupo(l.grupo), cats = l.tipo === "receita" ? S.config.categorias.receita : S.config.categorias.despesa;
  abrir(`${topoFolha("Editar")}
    <div class="valor-grande"><small>R$</small><input id="eValor" inputmode="decimal" value="${(l.valor / 100).toFixed(2).replace(".", ",")}"></div>
    <div class="grupo">
      <label class="linha"><span>Descrição</span><input id="eDesc" value="${esc(l.desc)}"></label>
      ${l.tipo === "despesa" || l.tipo === "receita" ? `<div class="linha coluna"><span>Categoria</span>${chips("ecat", [...new Set([...cats, l.cat])], l.cat)}</div>` : ""}
      <div class="linha"><span>Pago com</span><em style="color:var(--tinta-2)">${esc(l.forma)}</em></div>
      ${g.length === 1 ? `<label class="linha"><span>Data</span><input type="date" id="eData" value="${l.data}"></label>` : `<div class="linha"><span>Parcela</span><em style="color:var(--tinta-2)">${l.pn}/${l.pt} · ${U.compNome(l.comp, true)}</em></div>`}
      <div class="linha"><span>${l.tipo === "receita" ? "Recebido" : l.tipo === "despesa" ? "Pago" : "Feito"}</span><i class="chave ${l.status === "pago" ? "on" : ""}" data-chave="eStatus"></i></div>
    </div>
    ${g.length > 1 ? `<p class="nota">Valor: muda só esta parcela. Descrição e categoria: todas as ${g.length}.</p>` : ""}
    ${l.fixo ? `<p class="nota">Faz parte de um fixo. Para mudar os próximos meses use <b>Ajustes → Fixos</b>.</p>` : ""}
    <button class="botao-grande perigo" data-acao="apagar" data-id="${l.id}">Apagar${g.length > 1 ? ` as ${g.length} parcelas` : ""}</button>
    ${g.length > 1 ? `<button class="botao-grande claro" data-acao="apagarum" data-id="${l.id}">Apagar só esta parcela</button>` : ""}`);
  $("#folha").dataset.modo = "editar"; $("#folha").dataset.id = id;
}
function salvarEditar() {
  const l = S.lanc.find((x) => x.id === $("#folha").dataset.id); if (!l) return fechar();
  const valor = lerValor($("#eValor").value); if (!valor) return toast("Valor inválido.");
  const desc = $("#eDesc").value.trim() || l.desc, cat = valorChip("ecat") || l.cat;
  grupo(l.grupo).forEach((x) => { x.desc = desc; x.cat = cat; });
  l.valor = valor;
  if ($("#eData") && $("#eData").value && $("#eData").value !== l.data) {
    const [comp, venc] = competencia(l.forma, $("#eData").value); l.data = $("#eData").value; l.comp = comp; l.venc = venc;
  }
  l.status = document.querySelector('[data-chave="eStatus"]').classList.contains("on") ? "pago" : "previsto";
  registrar(`editado: ${desc}`); fechar(); feito("Alterado ✓");
}

function folhaReceber(ids) {
  const l = S.lanc.find((x) => x.id === ids[0]); if (!l) return;
  abrir(`${topoFolha("Receita caiu?", "Confirmar")}
    <p class="nota" style="text-align:center;margin-top:14px">${esc(l.desc)} · previsto ${brl(l.valor)} em ${U.dm(l.venc)}</p>
    <div class="valor-grande"><small>R$</small><input id="rValor" inputmode="decimal" value="${(l.valor / 100).toFixed(2).replace(".", ",")}"></div>
    <div class="grupo"><label class="linha"><span>Caiu em</span><input type="date" id="rData" value="${U.hoje()}"></label></div>
    <p class="nota">Se caiu outro valor, corrija acima. Efetiva a receita prevista — não lança outra.</p>
    <button class="botao-grande claro" data-acao="adiar" data-id="${l.id}">Ainda não caiu · lembrar amanhã</button>`);
  $("#folha").dataset.modo = "receber"; $("#folha").dataset.id = l.id;
}
function salvarReceber() {
  const l = S.lanc.find((x) => x.id === $("#folha").dataset.id); if (!l) return fechar();
  const v = lerValor($("#rValor").value); if (!v) return toast("Valor inválido.");
  l.valor = v; l.status = "pago";
  const d = $("#rData").value; if (d) { l.data = d; }
  registrar(`recebido: ${l.desc} ${brl(v)}`); fechar(); feito(`${l.desc}: recebido ${brl(v)} ✓`);
}
function pagar(ids, desc, valor) {
  if (!confirm(`Marcar ${desc} (${brl(valor)}) como paga?`)) return;
  marcar(ids, "pago"); registrar(`pago: ${desc}`); feito(`${desc} paga ✓`);
}

// ---------- ajustes
function folhaAjustes() {
  abrir(`${topoFolha("Ajustes", "")}
    <h3>Seu controle</h3><div class="grupo">
      <div class="ajuste" data-acao="fixos"><b>🔁 Fixos do mês</b><span>${S.fixos.filter((f) => f.ativo).length} ›</span></div>
      <div class="ajuste" data-acao="limites"><b>🎯 Limites por categoria</b><span>${Object.keys(S.config.limites).length} ›</span></div>
      <div class="ajuste" data-acao="cartoes"><b>💳 Cartões</b><span>${S.config.cartoes.length} ›</span></div>
      <div class="ajuste" data-acao="meta"><b>🏦 Meta e reserva</b><span>${brl0(S.config.meta.valor)} ›</span></div>
      <div class="ajuste" data-acao="categorias"><b>🏷️ Categorias</b><span>›</span></div>
    </div>
    <h3>Aparelho</h3><div class="grupo">
      <div class="ajuste" data-acao="notificar"><b>🔔 Notificações</b><span>${"Notification" in window ? (Notification.permission === "granted" ? "ligadas" : "ligar ›") : "não suportado neste navegador"}</span></div>
      <label class="linha"><span>Seu nome</span><input id="aNome" value="${esc(S.perfil.nome || "")}" onchange="S.perfil.nome=this.value;salvar();nav()"></label>
    </div>
    <h3>Conta na nuvem</h3><div class="grupo">
      ${NUVEM.ativo ? `<div class="ajuste" data-acao="sincronizar"><b>☁️ ${esc(NUVEM.email || "sem login")}</b><span>${esc(NUVEM.texto())} ›</span></div>
      <div class="ajuste" data-acao="sair"><b>🚪 Sair deste aparelho</b><span>apaga a cópia local ›</span></div>` : `<div class="ajuste"><b>Modo local</b><span>nuvem não configurada</span></div>`}
    </div>
    <h3>Backup em arquivo</h3><div class="grupo">
      <div class="ajuste" data-acao="exportar"><b>⬇️ Salvar backup</b><span>arquivo .json ›</span></div>
      <div class="ajuste" data-acao="importar"><b>⬆️ Restaurar / importar do PC</b><span>›</span></div>
    </div>
    <p class="nota">${S.lanc.length} lançamentos · ${S.fixos.filter((f) => f.ativo).length} fixos ativos. Os dados ficam na sua conta e sincronizam sozinhos entre celular, PC do trabalho e casa; o seu PC guarda uma cópia na base local. Restaurar um arquivo substitui os dados da conta inteira.</p>
    <button class="botao-grande perigo" data-acao="zerar">Apagar todos os dados</button>
    <input type="file" id="arqImport" accept=".json,application/json" hidden>`);
  $("#arqImport").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const txt = await f.text(); if (!confirm(`Substituir os dados deste aparelho pelo arquivo ${f.name}?`)) return; const n = importar(txt); iniciarDia(); fechar(); feito(`Importado: ${n} lançamentos ✓`); }
    catch (err) { toast("Não consegui ler: " + err.message); }
  };
}
function folhaFixos() {
  const ativos = S.fixos.filter((f) => f.ativo).sort((a, b) => a.tipo.localeCompare(b.tipo) || a.dia - b.dia);
  const nome = { despesa: "Despesas", receita: "Receitas", aporte: "Reserva", resgate: "Resgates" };
  abrir(`${topoFolha("Fixos do mês", "")}
    ${["receita", "despesa", "aporte", "resgate"].map((t) => { const l = ativos.filter((f) => f.tipo === t); return l.length ? `<h3>${nome[t]}</h3><div class="grupo">${l.map((f) =>
      `<div class="ajuste" data-acao="fixo" data-id="${f.id}"><b>${esc(f.desc)} <small class="mini">dia ${f.dia}${f.fim ? " · até " + U.compNome(U.comp(f.fim), true) : ""}</small></b><span>${brl0(ultimoValorFixo(f))} ›</span></div>`).join("")}</div>` : ""; }).join("") || '<div class="vazio">Nenhum fixo ainda.</div>'}
    <p class="nota">Para criar: toque em + e ligue “Todo mês”.</p>`);
}
const ultimoValorFixo = (f) => { const l = S.lanc.filter((x) => x.fixo === f.id && x.venc >= U.hoje()).sort((a, b) => (a.venc < b.venc ? -1 : 1))[0]; return l ? l.valor : f.valor; };
function folhaFixo(id) {
  const f = S.fixos.find((x) => x.id === id); if (!f) return;
  abrir(`${topoFolha(esc(f.desc))}
    <div class="valor-grande"><small>R$</small><input id="xValor" inputmode="decimal" value="${(ultimoValorFixo(f) / 100).toFixed(2).replace(".", ",")}"></div>
    <div class="grupo">
      <div class="linha"><span>Quando</span><em style="color:var(--tinta-2)">todo dia ${f.dia} · ${esc(f.forma)}</em></div>
      <label class="linha"><span>Até</span><input type="month" id="xFim" value="${f.fim ? f.fim.slice(0, 7) : ""}"></label>
    </div>
    <p class="nota">O valor novo vale daqui para frente. “Até” vazio = sem data para acabar.</p>
    <button class="botao-grande perigo" data-acao="encerrarfixo" data-id="${f.id}">Encerrar fixo (tira os meses futuros)</button>`);
  $("#folha").dataset.modo = "fixo"; $("#folha").dataset.id = id;
}
function salvarFixo() {
  const f = S.fixos.find((x) => x.id === $("#folha").dataset.id); if (!f) return fechar();
  const v = lerValor($("#xValor").value); if (!v) return toast("Valor inválido.");
  if (v !== ultimoValorFixo(f)) fixoValor(f, v);
  const fim = $("#xFim").value ? U.ultimoDia($("#xFim").value) : null;
  if (fim !== f.fim) { f.fim = fim; if (fim) S.lanc = S.lanc.filter((l) => !(l.fixo === f.id && l.status === "previsto" && l.data > fim)); materializarFixos(); }
  registrar(`fixo alterado: ${f.desc}`); fechar(); feito(`${f.desc}: ${brl(v)}${fim ? " até " + U.compNome(U.comp(fim), true) : ""} ✓`);
}
function folhaLimites(foco) {
  const cats = S.config.categorias.despesa;
  abrir(`${topoFolha("Limites por mês")}
    <div class="grupo">${cats.map((k) => `<label class="linha"><span style="width:auto;flex:1">${EMOJI[k] || "📦"} ${esc(k)}</span><input data-lim="${esc(k)}" inputmode="decimal" placeholder="sem limite" value="${S.config.limites[k] ? (S.config.limites[k] / 100).toFixed(0) : ""}"></label>`).join("")}</div>
    <p class="nota">Aviso quando passar de 80% e quando estourar. Vazio = sem limite.</p>`);
  $("#folha").dataset.modo = "limites";
  if (foco) setTimeout(() => document.querySelector(`[data-lim="${CSS.escape(foco)}"]`)?.focus(), 150);
}
function salvarLimites() {
  const L = {}; document.querySelectorAll("[data-lim]").forEach((i) => { const v = lerValor(i.value); if (v) L[i.dataset.lim] = v; });
  S.config.limites = L; registrar("limites alterados"); fechar(); feito("Limites salvos ✓");
}
function folhaCartoes() {
  abrir(`${topoFolha("Cartões")}
    <div id="listaCart">${S.config.cartoes.map((c, i) => linhaCartao(c, i)).join("")}</div>
    <button class="botao-grande claro" data-acao="maiscartao">+ Adicionar cartão</button>
    <p class="nota">Compra feita ANTES do dia de fechamento entra na fatura do mês; no dia ou depois, na seguinte.</p>`);
  $("#folha").dataset.modo = "cartoes";
}
const linhaCartao = (c, i) => `<h3>Cartão ${i + 1}</h3><div class="grade-form" data-cart>
  <div class="campo" style="grid-column:span 2"><small>Nome</small><input data-k="nome" value="${esc(c.nome)}"></div>
  <div class="campo"><small>Fecha dia</small><input data-k="fecha" type="number" min="1" max="31" value="${c.fecha}"></div>
  <div class="campo"><small>Vence dia</small><input data-k="vence" type="number" min="1" max="31" value="${c.vence}"></div></div>`;
function salvarCartoes() {
  const novos = [...document.querySelectorAll("[data-cart]")].map((d) => ({ nome: d.querySelector('[data-k="nome"]').value.trim(), fecha: +d.querySelector('[data-k="fecha"]').value, vence: +d.querySelector('[data-k="vence"]').value }))
    .filter((c) => c.nome && c.fecha >= 1 && c.fecha <= 31 && c.vence >= 1 && c.vence <= 31);
  S.config.cartoes = novos; registrar("cartões alterados"); fechar(); feito("Cartões salvos ✓ (vale para as próximas compras)");
}
function folhaMeta() {
  const m = S.config.meta;
  abrir(`${topoFolha("Meta da reserva")}
    <div class="grupo">
      <label class="linha"><span>Nome</span><input id="mNome" value="${esc(m.nome)}"></label>
      <label class="linha"><span>Valor</span><input id="mValor" inputmode="decimal" value="${(m.valor / 100).toFixed(0)}"></label>
      <label class="linha"><span>Prazo</span><input type="date" id="mPrazo" value="${m.prazo}"></label>
      <label class="linha"><span>Saldo inicial</span><input id="mIni" inputmode="decimal" value="${((S.config.reserva_inicial || 0) / 100).toFixed(2).replace(".", ",")}"></label>
    </div>
    <p class="nota">Saldo inicial = quanto já havia na reserva antes do primeiro lançamento do app.</p>`);
  $("#folha").dataset.modo = "meta";
}
function salvarMeta() {
  const v = lerValor($("#mValor").value); if (!v) return toast("Valor inválido.");
  S.config.meta = { nome: $("#mNome").value.trim() || "Meta", valor: v, prazo: $("#mPrazo").value || S.config.meta.prazo };
  const ini = $("#mIni").value.trim(); S.config.reserva_inicial = ini === "" || ini === "0" ? 0 : lerValor(ini);
  registrar("meta alterada"); fechar(); feito("Meta salva ✓");
}
function folhaCategorias() {
  abrir(`${topoFolha("Categorias")}
    <h3>Despesas (uma por linha)</h3><div class="grupo" style="padding:10px"><textarea id="cDesp" rows="9" style="width:100%;background:none;border:0;color:var(--tinta);font:inherit;outline:none">${esc(S.config.categorias.despesa.join("\n"))}</textarea></div>
    <h3>Receitas</h3><div class="grupo" style="padding:10px"><textarea id="cRec" rows="5" style="width:100%;background:none;border:0;color:var(--tinta);font:inherit;outline:none">${esc(S.config.categorias.receita.join("\n"))}</textarea></div>`);
  $("#folha").dataset.modo = "categorias";
}
function salvarCategorias() {
  const l = (id) => [...new Set($(id).value.split("\n").map((s) => s.trim()).filter(Boolean))];
  const d = l("#cDesp"), r = l("#cRec"); if (!d.length || !r.length) return toast("Deixe pelo menos uma categoria.");
  S.config.categorias = { despesa: d, receita: r }; fechar(); feito("Categorias salvas ✓");
}
function folhaAvisos() {
  const a = avisos();
  abrir(`${topoFolha("Avisos", "")}<div class="grupo">${a.length ? a.map(itemAviso).join("") : '<div class="vazio">Tudo em dia ✅</div>'}</div>
    <p class="nota">Com as notificações ligadas, ao abrir o app no dia ele avisa o que vence e o que deve cair.</p>`);
}

// ------------------------------------------------------------------ notificações do telefone
async function pedirNotificacao() {
  if (!("Notification" in window)) return toast("Não suportado aqui. No iPhone: Compartilhar → Adicionar à Tela de Início e abra pelo ícone.");
  const p = await Notification.requestPermission();
  toast(p === "granted" ? "Notificações ligadas ✓" : "Permissão negada. Ajuste em Ajustes do iPhone → Notificações → Consultor.");
  if (p === "granted") notificarHoje(true);
  if ($("#folha").dataset.modo === undefined) fechar();
}
async function notificarHoje(forcar = false) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const chave = "consultor.notificado." + U.hoje();
  const ja = JSON.parse(localStorage.getItem(chave) || "[]");
  const reg = await navigator.serviceWorker?.getRegistration?.();
  for (const a of avisos()) {
    const id = a.tit; if (ja.includes(id) && !forcar) continue;
    const op = { body: a.sub, icon: "icon-192.png", badge: "icon-192.png", tag: id };
    try { reg ? await reg.showNotification(a.ico + " " + a.tit, op) : new Notification(a.ico + " " + a.tit, op); } catch (e) { /* ignora */ }
    ja.push(id);
  }
  localStorage.setItem(chave, JSON.stringify(ja));
}

// ------------------------------------------------------------------ cliques
document.addEventListener("click", (e) => {
  const seg = e.target.closest("[data-seg] button");
  if (seg) {
    const nome = seg.parentElement.dataset.seg;
    if (nome === "tipoNovo") return folhaNovo(seg.dataset.v);
    V[nome] = seg.dataset.v; return render();
  }
  const chip = e.target.closest("[data-chips] .chip");
  if (chip) { chip.parentElement.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === chip)); return notaNovo(); }
  const ch = e.target.closest("[data-chave]"); if (ch) return ch.classList.toggle("on");
  const nv = e.target.closest("[data-tela]"); if (nv && !e.target.closest("[data-acao]")) { V.tela = nv.dataset.tela; scrollTo(0, 0); return render(); }
  const bar = e.target.closest("[data-comp]"); if (bar && !bar.dataset.acao) { V.comp = bar.dataset.comp; return render(); }
  const a = e.target.closest("[data-acao]"); if (!a) return;
  const d = a.dataset, ids = d.ids ? d.ids.split(",") : [];
  switch (d.acao) {
    case "novo": return folhaNovo(d.tipo || "despesa");
    case "paleta": return FX.abrirPaleta();
    case "sincronizar": fechar(); toast("Sincronizando…"); return NUVEM.puxar().then(() => toast(NUVEM.texto()));
    case "sair": return NUVEM.sair();
    case "fx": return toast(FX.alternar() ? "Efeitos ligados" : "Efeitos desligados");
    case "fechar": return fechar();
    case "salvar": return ({ novo: salvarNovo, editar: salvarEditar, receber: salvarReceber, fixo: salvarFixo, limites: salvarLimites, cartoes: salvarCartoes, meta: salvarMeta, categorias: salvarCategorias })[$("#folha").dataset.modo]?.();
    case "mes": V.comp = +d.n === 0 ? U.comp(U.hoje()) : U.compAdd(V.comp, +d.n); return render();
    case "abrirmes": fechar(); V.comp = d.comp; V.tela = "inicio"; return render();
    case "ir": V.tela = d.tela; scrollTo(0, 0); return render();
    case "editar": return folhaEditar(d.id);
    case "receber": return folhaReceber(ids);
    case "pagar": return ids.length && d.desc ? pagar(ids, d.desc, +d.valor) : (() => { const l = S.lanc.filter((x) => ids.includes(x.id)); pagar(ids, l[0]?.desc || "conta", l.reduce((s, x) => s + x.valor, 0)); fechar(); })();
    case "adiar": { const l = S.lanc.find((x) => x.id === d.id); if (l) { const n = U.addDias(U.hoje(), 1); l.venc = n; l.data = n; [l.comp] = competencia(l.forma, n); } fechar(); return feito("Ok, lembro amanhã."); }
    case "parc": { const el = $("#fParc"); el.textContent = Math.max(1, Math.min(48, (parseInt(el.textContent) || 1) + +d.n)) + "x"; return notaNovo(); }
    case "apagar": { const l = S.lanc.find((x) => x.id === d.id); if (l && confirm(`Apagar ${l.desc}${l.pt > 1 ? ` (${l.pt} parcelas)` : ""}?`)) { apagarGrupo(l.grupo); registrar(`apagado: ${l.desc}`); fechar(); feito("Apagado."); } return; }
    case "apagarum": { const l = S.lanc.find((x) => x.id === d.id); if (l && confirm(`Apagar só a parcela ${l.pn}/${l.pt}?`)) { apagarUm(l.id); fechar(); feito("Parcela apagada."); } return; }
    case "ajustes": return folhaAjustes();
    case "avisos": return folhaAvisos();
    case "fixos": return folhaFixos();
    case "fixo": return folhaFixo(d.id);
    case "encerrarfixo": { const f = S.fixos.find((x) => x.id === d.id); if (f && confirm(`Encerrar ${f.desc}? Os meses futuros saem.`)) { const n = fixoEncerrar(f); registrar(`fixo encerrado: ${f.desc}`); fechar(); feito(`${f.desc} encerrado (${n} meses futuros removidos).`); } return; }
    case "limites": return folhaLimites();
    case "limite": return folhaLimites(d.cat);
    case "cartoes": return folhaCartoes();
    case "maiscartao": { const n = document.querySelectorAll("[data-cart]").length; $("#listaCart").insertAdjacentHTML("beforeend", linhaCartao({ nome: "", fecha: 1, vence: 10 }, n)); return; }
    case "meta": return folhaMeta();
    case "categorias": return folhaCategorias();
    case "notificar": return pedirNotificacao();
    case "exportar": {
      const blob = new Blob([exportar()], { type: "application/json" }), nome = `consultor_backup_${U.hoje()}.json`;
      const file = new File([blob], nome, { type: "application/json" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: nome }).catch(() => {});
      const u = URL.createObjectURL(blob), x = document.createElement("a"); x.href = u; x.download = nome; x.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); return;
    }
    case "importar": return $("#arqImport").click();
    case "zerar": if (confirm("Apagar TODOS os dados da sua conta (nuvem e todos os aparelhos)? Só dá para recuperar pelo histórico ou por backup.") && confirm("Tem certeza?")) { localStorage.removeItem(CHAVE); S = padrao(); salvar(); fechar(); feito("Dados apagados."); } return;
    case "perguntar": return perguntar(d.q);
    case "limparchat": V.chat = []; sessionStorage.removeItem("consultor.chat"); return render();
  }
});
$("#veu").onclick = fechar;
document.addEventListener("input", (e) => { if (e.target.id === "fData") notaNovo(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { fechar(); FX.fecharPaleta(); } if (e.key === "Enter" && e.target.id === "fValor") salvarNovo(); });
let largura = innerWidth; addEventListener("resize", () => { if ((largura < 860) !== (innerWidth < 860)) render(); largura = innerWidth; });
document.addEventListener("visibilitychange", () => { if (!document.hidden) { iniciarDia(); render(); notificarHoje(); } });

// ------------------------------------------------------------------ atalhos usados pela paleta e pelo teclado
function irTela(t) { fechar(); V.tela = t; scrollTo(0, 0); render(); }
function mudarMes(n) { V.comp = n === 0 ? U.comp(U.hoje()) : U.compAdd(V.comp, n); render(); }
function acao(nome) { const b = document.createElement("button"); b.dataset.acao = nome; b.hidden = true; document.body.append(b); b.click(); b.remove(); }

// ------------------------------------------------------------------ início
iniciarDia();
nav();
NUVEM.iniciar().catch((e) => { console.warn(e); toast("Não consegui falar com a nuvem — usando a cópia deste aparelho."); })
  .finally(() => { iniciarDia(); nav(); FX.boot(() => { render(true); notificarHoje(); }); });
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
