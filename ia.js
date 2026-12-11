/* Consultor IA (local): entende a pergunta por palavras-chave e responde com os números do aparelho.
   Não usa internet nem serviço pago. */
"use strict";
const IA = (() => {
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const b = (t) => `<b>${t}</b>`;

  function mesDoTexto(t) {
    const c = U.comp(U.hoje());
    if (/proximo mes|mes que vem/.test(t)) return U.compAdd(c, 1);
    if (/mes passado/.test(t)) return U.compAdd(c, -1);
    const i = MESES.findIndex((m) => new RegExp("\\b" + norm(m) + "\\b").test(t));
    if (i < 0) return c;
    let a = +c.slice(0, 4); const ano = t.match(/20\d\d/);
    if (ano) a = +ano[0]; else if (i + 1 < +c.slice(5, 7) - 1) a++;
    return `${a}-${U.pad(i + 1)}`;
  }

  function fecharMes(c) {
    const t = totais(c), nome = U.compNome(c);
    let r = `${nome[0].toUpperCase() + nome.slice(1)}: entram ${b(brl0(t.receitas))}, saem ${b(brl0(t.despesas_conta))} e vão para a reserva ${b(brl0(t.reserva))}.\n`;
    if (t.saldo >= 0) return r + `Fecha ${b("no azul")}, com ${b(brl0(t.saldo))} sobrando.` + (t.saldo > 30000 && c === U.comp(U.hoje()) ? `\n\nSe sobrar mesmo, dá para guardar mais ${b(brl0(Math.floor(t.saldo / 2 / 1000) * 1000))} na reserva.` : "");
    r += `Fecha em ${b(brl0(t.saldo))}.\n\nO que dá para fazer:`;
    const res = saldoReserva(U.ultimoDia(c), true);
    if (t.reserva > 0) r += `\n• Guardar menos este mês: o aporte previsto é ${brl0(t.reserva)}.`;
    if (res > -t.saldo) r += `\n• Resgatar ${b(brl0(-t.saldo))} da reserva (ela fica com ${brl0(res + t.saldo)}).`;
    const estouros = porCategoria(c).filter(([k, g]) => S.config.limites[k] && g > S.config.limites[k]);
    if (estouros.length) r += `\n• Segurar ${estouros.map(([k]) => k).join(", ")}, que já passou do limite.`;
    const maiores = porCategoria(c).slice(0, 2).map(([k, g]) => `${k} (${brl0(g)})`).join(" e ");
    if (maiores) r += `\n• Maiores gastos do mês: ${maiores}.`;
    return r;
  }

  function ondeGasto(c) {
    const cats = porCategoria(c);
    if (!cats.length) return "Ainda não há despesas neste mês.";
    const media = {}, validos = [1, 2, 3].map((i) => U.compAdd(c, -i)).filter((m) => doMes(m).filter((l) => l.tipo === "despesa").length >= 5);
    for (const m of validos) for (const [k, g] of porCategoria(m)) media[k] = (media[k] || 0) + g / validos.length;
    if (validos.length < 2) for (const k in media) delete media[k];
    const tot = cats.reduce((a, [, g]) => a + g, 0), res = totais(c).da_reserva;
    let r = `Despesas de ${U.compNome(c)}: ${b(brl0(tot))}` + (res ? ` (${brl0(res)} pagos com a reserva)` : "") + ".\n";
    cats.slice(0, 6).forEach(([k, g]) => {
      const m = media[k], dif = m ? Math.round(((g - m) / m) * 100) : null;
      r += `\n• ${k}: ${b(brl0(g))} (${Math.round((g / tot) * 100)}%)` + (dif !== null && Math.abs(dif) >= 15 ? ` — ${dif > 0 ? "▲" : "▼"} ${Math.abs(dif)}% vs média` : "");
    });
    return r;
  }

  function reservaTxt(extra = 0) {
    const m = meta(extra);
    let r = `Reserva hoje: ${b(brl0(m.feito))} de ${brl0(m.valor)} (${Math.round(m.pct * 100)}%).\n`;
    r += `No fim do prazo (${U.dm(m.prazo)}/${m.prazo.slice(2, 4)}) a projeção é ${b(brl0(m.projetado))}.\n`;
    r += m.chega ? `Bate a meta em ${b(U.compNome(m.chega, true))}${m.noPrazo ? " — dentro do prazo ✅" : " — depois do prazo ⚠️"}.` : `No ritmo atual ${b("não bate a meta")}. Precisaria guardar uns ${brl0(m.necessarioMes)} por mês.`;
    return r;
  }

  function simular(t) {
    const v = lerValor((t.match(/(\d[\d.,]*\s*(mil|k)?)/) || [])[1]);
    if (!v) return "Diga um valor, ex.: " + b("simular guardar 300") + ".";
    const a = meta(0), n = meta(v);
    return `Guardando ${b("+" + brl0(v) + "/mês")}:\n• Meta em ${b(n.chega ? U.compNome(n.chega, true) : "—")}` +
      (a.chega ? ` (hoje: ${U.compNome(a.chega, true)})` : "") + `\n• No prazo a reserva teria ${b(brl0(n.projetado))}.\n• Mas o mês fica ${brl0(v)} mais apertado: confira em "dá para fechar no azul?".`;
  }

  function lista(itens, vazio) { return itens.length ? itens.join("\n") : vazio; }

  function responder(pergunta) {
    const t = norm(pergunta), c = mesDoTexto(t);
    if (/simul|guardar \d|guardasse|se eu guardar/.test(t)) return simular(t);
    if (/por dia|posso gastar|quanto (eu )?posso|da pra gastar|dá pra gastar/.test(t)) {
      const p = podeGastar(), sal = S.lanc.find((l) => l.tipo === "receita" && l.status === "previsto" && /salar/i.test(norm(l.desc)) && l.venc >= U.hoje());
      return p.saldo <= 0 ? `Este mês já está ${b(brl0(p.saldo))}. O ideal é não gastar no cartão até ${sal ? "o salário de " + U.dm(sal.venc) : "virar o mês"}.\n\n` + fecharMes(U.comp(U.hoje()))
        : `Sobram ${b(brl0(p.saldo))} no mês, para ${p.dias} dias: ${b(brl0(p.porDia) + " por dia")}.` + (sal ? `\nPróximo salário: ${U.dm(sal.venc)} (${brl0(sal.valor)}).` : "");
    }
    if (/azul|vermelho|negativ|fechar|fecha|sobra|balanc|resultado|saldo do mes/.test(t)) return fecharMes(c);
    if (/meta|reserva|guardado|poupanca|quando bato/.test(t)) return reservaTxt();
    if (/onde|mais gast|categoria|gastando/.test(t)) return ondeGasto(c);
    if (/semana/.test(t)) {
      const s = semana(), d = s.media ? Math.round(((s.total - s.media) / s.media) * 100) : 0;
      return `De ${U.dm(s.ini)} a ${U.dm(s.fim)} você gastou ${b(brl0(s.total))} no dia a dia (sem contas fixas).` + (s.media ? `\nMédia das ${s.semanas} semanas anteriores: ${brl0(s.media)} (${d >= 0 ? "▲" : "▼"} ${Math.abs(d)}%).` : "");
    }
    if (/pagar|vence|conta|fatura|boleto/.test(t)) {
      const k = contasDoMes(c).filter((x) => !x.paga);
      return `A pagar em ${U.compNome(c)}: ${b(brl0(k.reduce((a, x) => a + x.valor, 0)))}\n` + lista(k.map((x) => `• ${U.dm(x.venc)} · ${x.desc} — ${brl(x.valor)}`), "Nada pendente 🎉");
    }
    if (/receb|salario|entra|receita/.test(t)) {
      const k = doMes(c).filter((l) => l.tipo === "receita");
      const f = k.filter((l) => l.status !== "pago");
      return `Receitas de ${U.compNome(c)}: ${b(brl0(k.reduce((a, l) => a + l.valor, 0)))} · falta entrar ${b(brl0(f.reduce((a, l) => a + l.valor, 0)))}\n` + lista(f.map((l) => `• ${U.dm(l.venc)} · ${l.desc} — ${brl(l.valor)}`), "Tudo já entrou ✅");
    }
    if (/maior|caro/.test(t)) {
      const k = doMes(c).filter((l) => l.tipo === "despesa").sort((x, y) => y.valor - x.valor).slice(0, 5);
      return `Maiores despesas de ${U.compNome(c)}:\n` + lista(k.map((l) => `• ${l.desc} — ${b(brl(l.valor))} (${l.cat})`), "Sem despesas.");
    }
    if (/parcel/.test(t)) {
      const hoje = U.hoje(), fut = S.lanc.filter((l) => l.pt > 1 && l.status === "previsto" && l.venc >= hoje);
      const g = {}; fut.forEach((l) => { g[l.grupo] = g[l.grupo] || { d: l.desc, n: 0, v: 0 }; g[l.grupo].n++; g[l.grupo].v += l.valor; });
      return `Parcelas a vencer: ${b(brl0(fut.reduce((a, l) => a + l.valor, 0)))}\n` + lista(Object.values(g).sort((x, y) => y.v - x.v).slice(0, 8).map((x) => `• ${x.d}: ${x.n}x — ${brl0(x.v)}`), "Nenhuma 🎉");
    }
    if (/econom|cortar|dica|ajuda|melhorar|reduzir/.test(t)) {
      const dicas = [], cats = porCategoria(c);
      cats.filter(([k, g]) => S.config.limites[k] && g > S.config.limites[k]).forEach(([k, g]) => dicas.push(`• ${k} passou ${brl0(g - S.config.limites[k])} do limite.`));
      const ass = S.fixos.filter((f) => f.ativo && f.tipo === "despesa" && /assinatura/i.test(f.cat));
      if (ass.length) dicas.push(`• Assinaturas: ${ass.length} ativas, ${brl0(ass.reduce((a, f) => a + f.valor, 0))}/mês. Vale revisar.`);
      const peq = doMes(c).filter((l) => l.tipo === "despesa" && l.valor <= 3000 && !l.fixo);
      if (peq.length >= 8) dicas.push(`• ${peq.length} gastos pequenos (até R$ 30) somam ${brl0(peq.reduce((a, l) => a + l.valor, 0))}.`);
      const semLim = cats.filter(([k]) => !S.config.limites[k]).slice(0, 2);
      if (semLim.length) dicas.push(`• Sem limite definido: ${semLim.map(([k, g]) => `${k} (${brl0(g)})`).join(", ")}. Defina em Ajustes → Limites.`);
      return dicas.length ? "Onde dá para apertar:\n" + dicas.join("\n") : "Está tudo dentro dos limites. 👏 " + reservaTxt();
    }
    return "Posso responder sobre:\n• quanto posso gastar por dia\n• dá para fechar o mês no azul?\n• onde estou gastando mais\n• quando bato a meta da reserva\n• simular guardar 300\n• contas a pagar / a receber\n• parcelas, maiores despesas, semana";
  }
  const SUGESTOES = ["Quanto posso gastar por dia?", "Dá para fechar o mês no azul?", "Onde estou gastando mais?", "Quando bato a meta da reserva?", "Simular guardar 300", "O que falta pagar?", "Dicas para economizar"];
  return { responder, SUGESTOES };
})();
