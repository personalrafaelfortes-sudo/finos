/* FinOS — nuvem (Supabase): login por e-mail e senha e sincronização entre aparelhos.
   O aparelho guarda uma cópia local (funciona sem internet) e envia as mudanças assim que puder.
   Se dois aparelhos mexerem ao mesmo tempo, as mudanças são juntadas (lançamento por lançamento). */
"use strict";
const NUVEM = (() => {
  const CFG = window.FINOS_CFG || {};
  const ok = !!(CFG.url && CFG.chave && window.supabase);
  const cli = ok ? window.supabase.createClient(CFG.url, CFG.chave, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "finos.sessao" } }) : null;
  const K = { base: "finos.base", versao: "finos.versao", pend: "finos.pendente" };
  const disp = (/iPhone|iPad/.test(navigator.userAgent) ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android" : "PC") + " · navegador";
  let usuario = null, estado = ok ? "desconectado" : "local", quando = null, timer = null, enviando = false, salvarLocal = null;

  const ler = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
  const grava = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const copia = (o) => JSON.parse(JSON.stringify(o));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // ---------------------------------------------------------------- junção de 3 vias (base = última versão sincronizada)
  function juntaLista(base = [], loc = [], rem = []) {
    const B = new Map(base.map((x) => [x.id, x])), L = new Map(loc.map((x) => [x.id, x])), R = new Map(rem.map((x) => [x.id, x]));
    for (const [id, x] of L) { if (!B.has(id) || !igual(B.get(id), x)) R.set(id, x); }   // novo ou alterado aqui
    for (const id of B.keys()) if (!L.has(id)) R.delete(id);                               // apagado aqui
    return [...R.values()];
  }
  function juntar(base, loc, rem) {
    if (!base) return loc;
    const r = copia(rem);
    r.lanc = juntaLista(base.lanc, loc.lanc, rem.lanc);
    r.fixos = juntaLista(base.fixos, loc.fixos, rem.fixos);
    for (const k of ["config", "perfil"]) if (!igual(base[k], loc[k])) r[k] = loc[k];
    r.log = [...(loc.log || []).filter((l) => !(base.log || []).some((b) => igual(b, l))), ...(rem.log || [])].slice(0, 200);
    return r;
  }

  // ---------------------------------------------------------------- servidor
  async function baixar() {
    const { data, error } = await cli.from("finos_estado").select("dados, versao, atualizado").maybeSingle();
    if (error) throw error;
    return data;
  }
  function aplicar(dados, versao) {
    S = Object.assign(padrao(), dados); delete S.formato; delete S.exportado;
    salvarLocal(); grava(K.base, S); grava(K.versao, versao); localStorage.removeItem(K.pend);
  }
  async function enviar() {
    if (!usuario || enviando) return;
    enviando = true; estado = "salvando"; atualiza();
    try {
      for (let tentativa = 0; tentativa < 4; tentativa++) {
        const versao = ler(K.versao, 0), snap = copia(S);
        const { data, error } = await cli.rpc("finos_salvar", { p_dados: snap, p_versao: versao, p_disp: disp });
        if (!error) {
          grava(K.base, snap); grava(K.versao, data);
          if (igual(snap, S)) localStorage.removeItem(K.pend);
          estado = "ok"; quando = new Date(); break;
        }
        if (!/CONFLITO/.test(error.message || "")) throw error;
        const rem = await baixar();                         // outro aparelho gravou antes: junta e tenta de novo
        S = Object.assign(padrao(), juntar(ler(K.base, null), S, rem.dados));
        salvarLocal(); grava(K.base, rem.dados); grava(K.versao, rem.versao);
        typeof render === "function" && render();
      }
    } catch (e) {
      estado = navigator.onLine ? "erro" : "offline";
      console.warn("[FinOS nuvem]", e);
    } finally {
      enviando = false; atualiza();
      if (localStorage.getItem(K.pend) && estado === "ok") agenda(300);
    }
  }
  function agenda(ms = 1200) { clearTimeout(timer); timer = setTimeout(enviar, ms); }

  async function puxar(redesenha = true) {
    if (!usuario) return;
    try {
      const rem = await baixar();
      if (!rem) { estado = "ok"; if (S.lanc.length || S.fixos.length) { grava(K.pend, 1); await enviar(); } return atualiza(); }
      if (localStorage.getItem(K.pend)) { await enviar(); return; }          // tenho mudanças: envio (junta se preciso)
      if (rem.versao !== ler(K.versao, 0) || !igual(rem.dados, ler(K.base, null))) { aplicar(rem.dados, rem.versao); iniciarDia(); if (redesenha && typeof render === "function") render(); }
      estado = "ok"; quando = new Date();
    } catch (e) { estado = navigator.onLine ? "erro" : "offline"; console.warn("[FinOS nuvem]", e); }
    atualiza();
  }

  // ---------------------------------------------------------------- tela de login
  function telaLogin() {
    return new Promise((pronto) => {
      const el = document.getElementById("login"); el.hidden = false;
      const msg = el.querySelector("#loginMsg"), form = el.querySelector("#formLogin");
      const email = el.querySelector("#loginEmail"), senha = el.querySelector("#loginSenha");
      email.value = localStorage.getItem("finos.email") || "";
      const diz = (t, erro) => { msg.textContent = t; msg.className = erro ? "erro" : ""; };
      form.onsubmit = async (e) => {
        e.preventDefault(); const em = email.value.trim().toLowerCase(); if (!em || !senha.value) return;
        diz("verificando…");
        const { data, error } = await cli.auth.signInWithPassword({ email: em, password: senha.value });
        if (error) {
          senha.value = "";
          return diz(/invalid login|credentials/i.test(error.message) ? "E-mail ou senha incorretos." :
                     /rate|too many/i.test(error.message) ? "Muitas tentativas. Espere alguns minutos." :
                     "Não consegui entrar: " + error.message, true);
        }
        localStorage.setItem("finos.email", em); senha.value = "";
        usuario = data.user; el.hidden = true; pronto();
      };
      setTimeout(() => (email.value ? senha : email).focus(), 50);
    });
  }

  // ---------------------------------------------------------------- início
  async function iniciar() {
    salvarLocal = salvar;                                   // a função original grava só no aparelho
    if (!ok) return;
    salvar = function () { salvarLocal(); if (usuario) { grava(K.pend, 1); agenda(); } };
    const { data } = await cli.auth.getSession();
    usuario = data.session?.user || null;
    if (!usuario) {
      await telaLogin();
      if (ler("finos.dono", null) !== usuario.id) {         // outra pessoa usava este navegador: não mistura dados
        S = padrao(); salvarLocal(); [K.base, K.versao, K.pend].forEach((k) => localStorage.removeItem(k));
      }
    }
    grava("finos.dono", usuario.id);
    await Promise.race([puxar(false), new Promise((r) => setTimeout(r, 5000))]);
    cli.auth.onAuthStateChange((ev, s) => { if (ev === "SIGNED_OUT") { usuario = null; } else if (s) usuario = s.user; });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) puxar(); });
    addEventListener("online", () => (localStorage.getItem(K.pend) ? enviar() : puxar()));
    setInterval(() => { if (!document.hidden) puxar(); }, 60000);
  }
  async function sair() {
    if (localStorage.getItem(K.pend)) await enviar();
    if (localStorage.getItem(K.pend) && !confirm("Há mudanças que ainda não subiram para a nuvem. Sair mesmo assim? Elas se perdem.")) return;
    await cli.auth.signOut();
    localStorage.removeItem(CHAVE); [K.base, K.versao, K.pend, "finos.dono"].forEach((k) => localStorage.removeItem(k));
    location.reload();
  }

  // ---------------------------------------------------------------- status na barra lateral
  function texto() {
    if (!ok) return "modo local · só neste aparelho";
    const h = quando ? quando.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";
    return { ok: `nuvem ✓ sincronizado ${h}`, salvando: "nuvem · salvando…", offline: "offline · salvo no aparelho", erro: "nuvem · erro, tento de novo", desconectado: "nuvem · sem login" }[estado] || estado;
  }
  function atualiza() {
    const t = document.getElementById("statusTxt"); if (t) t.textContent = texto();
    const led = document.querySelector(".status .led"); if (led) led.className = "led " + (estado === "ok" ? "" : estado === "salvando" ? "amarelo" : "vermelho");
  }

  return { iniciar, sair, puxar, enviar, texto, atualiza, get ativo() { return ok; }, get email() { return usuario?.email || ""; } };
})();
