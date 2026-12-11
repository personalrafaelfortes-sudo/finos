/* FinOS — efeitos visuais, boot, paleta de comandos e atalhos. Não mexe nos dados: só chama as funções do site. */
"use strict";
const FX = (() => {
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ligado = localStorage.getItem("finos.fx") !== "off" && !reduz;

  // ---------------------------------------------------------------- chuva de dígitos no fundo
  const cv = document.getElementById("matriz"), cx = cv.getContext("2d");
  const CH = "0123456789R$%+−×÷₿€¥{}<>/#".split("");
  let cols = [], tam = 16, ultimo = 0;
  function medir() {
    cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
    cx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    cols = Array.from({ length: Math.ceil(innerWidth / tam) }, () => Math.random() * -innerHeight / tam);
  }
  function quadro(t) {
    requestAnimationFrame(quadro);
    if (!ligado || document.hidden || t - ultimo < 55) return;
    ultimo = t;
    cx.fillStyle = "rgba(5, 7, 13, .14)"; cx.fillRect(0, 0, innerWidth, innerHeight);
    cx.font = `${tam - 3}px JetBrains Mono, monospace`;
    cols.forEach((y, i) => {
      const x = i * tam, py = y * tam;
      cx.fillStyle = Math.random() > .975 ? "rgba(230, 255, 255, .9)" : i % 7 === 0 ? "rgba(169, 112, 255, .45)" : "rgba(0, 240, 255, .32)";
      if (py > 0) cx.fillText(CH[(Math.random() * CH.length) | 0], x, py);
      cols[i] = py > innerHeight && Math.random() > .975 ? 0 : y + 1;
    });
  }
  addEventListener("resize", medir); medir(); requestAnimationFrame(quadro);

  function aplicar() {
    document.body.classList.toggle("sem-fx", !ligado);
    document.getElementById("btnFx")?.classList.toggle("off", !ligado);
    if (!ligado) cx.clearRect(0, 0, innerWidth, innerHeight);
  }
  function alternar() { ligado = !ligado; localStorage.setItem("finos.fx", ligado ? "on" : "off"); aplicar(); return ligado; }

  // ---------------------------------------------------------------- glitch em títulos
  function glitch(el) { if (!el || !ligado) return; el.classList.remove("on"); void el.offsetWidth; el.classList.add("on"); setTimeout(() => el.classList.remove("on"), 950); }

  // ---------------------------------------------------------------- contadores (número sobe até o valor)
  function contar(raiz = document) {
    raiz.querySelectorAll("[data-cu]").forEach((el) => {
      const alvo = +el.dataset.cu, dec = +el.dataset.dec || 0;
      if (!ligado || !alvo) { el.textContent = brl(alvo, dec); return; }
      const ini = performance.now(), dur = 1100;
      const passo = (t) => {
        const p = Math.min(1, (t - ini) / dur), e = 1 - Math.pow(1 - p, 4);
        el.textContent = brl(Math.round(alvo * e), dec);
        if (p < 1) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    });
  }

  // ---------------------------------------------------------------- digitação (respostas da IA)
  function digitar(el, html, pronto) {
    if (!ligado) { el.innerHTML = html; return pronto && pronto(); }
    const pedacos = html.match(/<[^>]+>|&[a-z#0-9]+;|[\s\S]/gi) || [];
    let i = 0, buf = "";
    el.classList.add("digitando");
    const vai = () => {
      for (let n = 0; n < 3 && i < pedacos.length; n++) { buf += pedacos[i++]; while (i < pedacos.length && pedacos[i][0] === "<") buf += pedacos[i++]; }
      el.innerHTML = buf;
      el.parentElement && (el.parentElement.scrollTop = el.parentElement.scrollHeight);
      if (i < pedacos.length) setTimeout(vai, 12); else { el.classList.remove("digitando"); pronto && pronto(); }
    };
    vai();
  }

  // ---------------------------------------------------------------- inclinação 3D dos cartões
  document.addEventListener("mousemove", (e) => {
    if (!ligado || innerWidth < 860) return;
    const c = e.target.closest?.(".cartao"); document.querySelectorAll(".cartao.incl").forEach((x) => x !== c && ((x.style.transform = ""), x.classList.remove("incl")));
    if (!c || c.closest(".folha")) return;
    const r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
    const forca = r.width > 700 ? 1.2 : 3;
    c.classList.add("incl"); c.style.transform = `perspective(1000px) rotateX(${(-py * forca).toFixed(2)}deg) rotateY(${(px * forca).toFixed(2)}deg)`;
  });

  // ---------------------------------------------------------------- relógio
  setInterval(() => { const r = document.getElementById("relogio"); if (r) r.textContent = new Date().toLocaleTimeString("pt-BR"); }, 1000);

  // ---------------------------------------------------------------- boot
  function boot(pronto) {
    const el = document.getElementById("boot");
    if (!ligado || sessionStorage.getItem("finos.boot")) return pronto();
    const lin2 = NUVEM.ativo ? `sincronizando nuvem · ${esc(NUVEM.email)} .. <span class=ok>OK</span>` : "modo local (sem nuvem) .................. <span class=ok>OK</span>";
    sessionStorage.setItem("finos.boot", "1");
    el.hidden = false;
    const log = document.getElementById("bootLog"), barra = document.getElementById("bootBarra");
    const n = S.lanc.length, f = S.fixos.filter((x) => x.ativo).length;
    const L = [
      "<span class=ac>[ BIOS ]</span> FinOS v2.0 · kernel financeiro",
      lin2,
      `carregando ${n} lançamentos · ${f} fixos ...... <span class=ok>OK</span>`,
      "calculando competência de cartões ........ <span class=ok>OK</span>",
      "projetando reserva e meta ................ <span class=ok>OK</span>",
      "iniciando consultor IA (modo offline) .... <span class=ok>OK</span>",
      "acesso: só a sua conta lê estes dados .... <span class=ok>✓</span>",
      "",
      `<span class=ac>&gt; ACESSO CONCEDIDO${S.perfil.nome ? " · bem-vindo, " + esc(S.perfil.nome) : ""}</span>`,
    ];
    let i = 0, fim = false;
    const sair = () => { if (fim) return; fim = true; el.classList.add("saindo"); setTimeout(() => { el.hidden = true; }, 500); pronto(); };
    const linha = () => {
      if (fim) return;
      if (i >= L.length) return setTimeout(sair, 450);
      log.innerHTML += L[i++] + "\n"; barra.style.width = Math.round((i / L.length) * 100) + "%";
      setTimeout(linha, 120 + Math.random() * 110);
    };
    el.onclick = sair; addEventListener("keydown", sair, { once: true });
    linha();
  }

  // ---------------------------------------------------------------- paleta de comandos + lançamento rápido
  const pal = document.getElementById("paleta"), pin = document.getElementById("paletaIn");
  let sel = 0, opsVis = [];
  const COMANDOS = () => [
    ["Navegar", "◈", "Ir para Resumo", "1", () => irTela("inicio")],
    ["Navegar", "↓", "Ir para Despesas", "2", () => irTela("despesas")],
    ["Navegar", "↑", "Ir para Receitas", "3", () => irTela("receitas")],
    ["Navegar", "▣", "Ir para Reserva", "4", () => irTela("reserva")],
    ["Navegar", "✦", "Ir para Consultor IA", "5", () => irTela("ia")],
    ["Lançar", "−", "Nova despesa", "N", () => folhaNovo("despesa")],
    ["Lançar", "+", "Nova receita", "", () => folhaNovo("receita")],
    ["Lançar", "▲", "Guardar na reserva", "", () => folhaNovo("aporte")],
    ["Lançar", "▼", "Resgatar da reserva", "", () => folhaNovo("resgate")],
    ["Mês", "‹", "Mês anterior", "←", () => mudarMes(-1)],
    ["Mês", "›", "Próximo mês", "→", () => mudarMes(1)],
    ["Mês", "●", "Voltar para o mês atual", "H", () => mudarMes(0)],
    ["Sistema", "⚙", "Ajustes", "", () => folhaAjustes()],
    ["Sistema", "🔁", "Fixos do mês", "", () => folhaFixos()],
    ["Sistema", "🎯", "Limites por categoria", "", () => folhaLimites()],
    ["Sistema", "💳", "Cartões", "", () => folhaCartoes()],
    ["Sistema", "🏦", "Meta da reserva", "", () => folhaMeta()],
    ["Sistema", "⬇", "Salvar backup (.json)", "", () => acao("exportar")],
    ["Sistema", "⬆", "Restaurar / importar backup", "", () => { folhaAjustes(); setTimeout(() => acao("importar"), 50); }],
    ["Sistema", "✧", "Ligar / desligar efeitos", "F", () => toast(alternar() ? "Efeitos ligados" : "Efeitos desligados")],
    ["Sistema", "?", "Ver atalhos de teclado", "?", () => atalhos()],
    ...IA.SUGESTOES.map((q) => ["Perguntar à IA", "✦", q, "", () => { irTela("ia"); perguntar(q); }]),
  ];
  // "-45,90 ifood" = despesa · "+3000 salário" = receita · "g 500" = guardar · "r 200" = resgatar
  function rapido(txt) {
    const m = txt.trim().match(/^([+\-−gr])\s*([\d.,]+\s*(?:mil|k)?)\s*(.*)$/i);
    if (!m) return null;
    const sinal = m[1].toLowerCase(), valor = lerValor(m[2]); if (!valor) return null;
    const tipo = { "+": "receita", "-": "despesa", "−": "despesa", g: "aporte", r: "resgate" }[sinal];
    let desc = m[3].trim();
    const cats = tipo === "receita" ? S.config.categorias.receita : tipo === "despesa" ? S.config.categorias.despesa : ["Reserva"];
    const nrm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    let cat = cats.find((c) => nrm(desc).split(/\s+/).some((p) => p.length > 3 && nrm(c).includes(p))) || (tipo === "receita" ? (cats.includes("Outras receitas") ? "Outras receitas" : cats[cats.length - 1]) : tipo === "despesa" ? (cats.includes("Outros") ? "Outros" : cats[cats.length - 1]) : "Reserva");
    if (!desc) desc = tipo === "aporte" ? "Reserva" : tipo === "resgate" ? "Resgate da reserva" : cat;
    const forma = tipo === "resgate" ? S.config.reserva : S.config.conta;
    return { tipo, valor, desc: desc[0].toUpperCase() + desc.slice(1), cat, forma };
  }
  function desenharPaleta() {
    const q = pin.value.trim(), r = rapido(q), nrm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const prev = document.getElementById("paletaPrev");
    prev.innerHTML = r ? `<b>↵ ${{ despesa: "lançar despesa", receita: "lançar receita", aporte: "guardar na reserva", resgate: "resgatar da reserva" }[r.tipo]}</b> · ${brl(r.valor)} · ${esc(r.desc)} · ${esc(r.cat)} · ${esc(r.forma)} · hoje` : "";
    opsVis = r ? [] : COMANDOS().filter((c) => !q || nrm(c[2] + " " + c[0]).includes(nrm(q)));
    sel = Math.min(sel, Math.max(0, opsVis.length - 1));
    let g = "", h = "";
    opsVis.forEach((c, i) => { if (c[0] !== g) { g = c[0]; h += `<div class="grupoTit">${g}</div>`; } h += `<div class="op ${i === sel ? "on" : ""}" data-i="${i}"><span class="i">${c[1]}</span>${esc(c[2])}${c[3] ? `<kbd>${c[3]}</kbd>` : ""}</div>`; });
    document.getElementById("paletaLista").innerHTML = r ? '<div class="vazio">Enter para lançar · para mais detalhes use N</div>' : h || '<div class="vazio">nenhum comando · tente "-45,90 ifood"</div>';
    document.querySelector("#paletaLista .op.on")?.scrollIntoView({ block: "nearest" });
  }
  function abrirPaleta(txt = "") { pal.hidden = false; pin.value = txt; sel = 0; desenharPaleta(); setTimeout(() => pin.focus(), 20); }
  function fecharPaleta() { pal.hidden = true; pin.blur(); }
  function executar() {
    const r = rapido(pin.value);
    if (r) {
      fecharPaleta();
      const n = lancar({ ...r, data: U.hoje() });
      registrar(`lançado (rápido): ${r.tipo} ${r.desc} ${brl(r.valor)}`);
      if (n[0].comp !== V.comp && V.tela !== "reserva") V.comp = n[0].comp;
      return feito(`${r.desc} · ${brl(r.valor)} · ${r.cat}`);
    }
    const c = opsVis[sel]; if (!c) return;
    fecharPaleta(); c[4]();
  }
  pin.addEventListener("input", () => { sel = 0; desenharPaleta(); });
  pin.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { sel = Math.min(opsVis.length - 1, sel + 1); desenharPaleta(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { sel = Math.max(0, sel - 1); desenharPaleta(); e.preventDefault(); }
    else if (e.key === "Enter") { e.preventDefault(); executar(); }
    else if (e.key === "Escape") fecharPaleta();
  });
  pal.addEventListener("click", (e) => { const o = e.target.closest(".op"); if (o) { sel = +o.dataset.i; return executar(); } if (e.target === pal) fecharPaleta(); });

  function atalhos() {
    abrir(`${topoFolha("Atalhos de teclado", "")}<div class="grupo">${[["Ctrl K ou /", "Paleta de comandos e lançamento rápido"], ["1 a 5", "Trocar de tela"], ["N", "Novo lançamento"], ["← →", "Mês anterior / próximo"], ["H", "Voltar para o mês atual"], ["F", "Ligar / desligar efeitos"], ["Esc", "Fechar janelas"]]
      .map(([k, d]) => `<div class="linha"><span style="width:110px">${k.split(" ").map((x) => (x === "ou" ? " ou " : `<kbd>${x}</kbd>`)).join("")}</span><em style="color:var(--tinta-2)">${d}</em></div>`).join("")}</div>
      <h3>Lançamento rápido na paleta</h3><div class="grupo">${[["-45,90 ifood", "despesa de R$ 45,90"], ["+3000 salário", "receita de R$ 3.000"], ["g 500", "guardar R$ 500 na reserva"], ["r 200", "resgatar R$ 200"]]
      .map(([k, d]) => `<div class="linha"><span style="width:130px;font-family:var(--mono);color:var(--acento)">${k}</span><em style="color:var(--tinta-2)">${d}</em></div>`).join("")}</div>
      <p class="nota">A categoria é escolhida pela palavra (ex.: "mercado" → Supermercado); se não achar, vai para Outros. Paga na ${esc(S.config.conta)}. Para cartão ou parcelas use <b>N</b>.</p>`);
  }

  // ---------------------------------------------------------------- teclado global
  document.addEventListener("keydown", (e) => {
    const digitando = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "");
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); return pal.hidden ? abrirPaleta() : fecharPaleta(); }
    if (digitando || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!pal.hidden || !document.getElementById("folha").hidden || !document.getElementById("boot").hidden) return;
    const k = e.key;
    if (k === "/") { e.preventDefault(); return abrirPaleta(); }
    if ("12345".includes(k) && k.length === 1) return irTela(TELAS[+k - 1][0]);
    if (k === "n" || k === "N") { e.preventDefault(); return folhaNovo("despesa"); }
    if (k === "ArrowLeft") return mudarMes(-1);
    if (k === "ArrowRight") return mudarMes(1);
    if (k === "h" || k === "H") return mudarMes(0);
    if (k === "f" || k === "F") return toast(alternar() ? "Efeitos ligados" : "Efeitos desligados");
    if (k === "?") return atalhos();
  });

  aplicar();
  return { glitch, contar, digitar, boot, alternar, abrirPaleta, fecharPaleta, atalhos, get ligado() { return ligado; } };
})();
