/**
 * /api/monitoria/ordens - As ordens de serviço da CdM (Monitoria).
 *
 * GET: todas as ordens com as contagens por estado; com ?id= devolve
 *      a ordem com o histórico completo e o estado do MCSQ.
 *
 * POST: acções de escrita, sempre com permissão verificada no servidor:
 * - "criar": nova ordem (o cabeçalho do MCSQ) + a linha inicial do
 *   histórico + o MCSQ em rascunho; se o nº de obra já veio à
 *   entrada, a ordem nasce logo em com_obra (com as 2 linhas);
 * - "editar": grava os campos do cabeçalho (ordem fechada não mexe);
 * - "transitar": muda o estado - valida o caminho na lib, exige o nº
 *   de obra a entrar em com_obra, sela a data de fecho a sair para
 *   devolvida_fechar, marca o MCSQ como entregue quando o MCSQ sai
 *   para a CdM e grava a transição com autor e lado;
 * - "apagar": remove a ordem inteira (só com a marca de apagar).
 */

import { NextResponse, NextRequest } from "next/server";
import { del, insert, queryTudo, update } from "@/lib/supabase";
import { autorizadoEmAlguma, autorizadoMonitoria, eErro, erroBase } from "@/lib/guarda-api";
import { dataHojeISO } from "@/lib/rh";
import {
  ESTADOS,
  contarPorEstado,
  ladoDaTransicao,
  maquinaDuplicada,
  normalizaMaquina,
  num,
  problemaOrdem,
  problemaTransicao,
  podeTransitar,
  type EstadoOrdem,
  type Mcsq,
  type Ordem,
  type TransicaoEstado
} from "@/lib/monitoria";

const PAGINAS_MONITORIA = ["monitoria", "monitoria.ordens"];

/** Texto do corpo: trim + limite, vazio vira null. */
function texto(v: unknown, limite = 500): string | null {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, limite) : null;
}

export async function GET(req: NextRequest) {
  const auth = await autorizadoEmAlguma(PAGINAS_MONITORIA);
  if (eErro(auth)) return auth;

  const idQ = Number(new URL(req.url).searchParams.get("id"));
  try {
    if (Number.isInteger(idQ) && idQ > 0) {
      const ordens = await queryTudo<Ordem>("monitoria_ordens", `select=*&id=eq.${idQ}`);
      const ordem = ordens[0];
      if (!ordem) {
        return NextResponse.json({ ok: false, erro: "Ordem não encontrada." }, { status: 404 });
      }
      const [historico, mcsq] = await Promise.all([
        queryTudo<TransicaoEstado>(
          "monitoria_ordem_estados",
          `select=*&ordem_id=eq.${idQ}&order=criado_em.asc`
        ),
        queryTudo<Mcsq>("monitoria_mcsq", `select=*&ordem_id=eq.${idQ}`)
      ]);
      return NextResponse.json({ ok: true, ordem, historico, mcsq: mcsq[0] || null });
    }

    const ordens = await queryTudo<Ordem>("monitoria_ordens", "select=*&order=estado_desde.desc");
    return NextResponse.json({ ok: true, ordens, contagens: contarPorEstado(ordens) });
  } catch (e) {
    return erroBase(e, "monitoria ordens GET");
  }
}

type Corpo = {
  action?: string;
  id?: number;
  para?: string;
  nota?: string | null;
  n_obra_cdm?: string | null;
  n_maquina?: string;
  equipamento?: string | null;
  tipo_os?: string;
  turno?: string;
  data_abertura?: string;
  descricao?: string | null;
  tempo_diag_horas?: number | string | null;
  tempo_reparo_horas?: number | string | null;
  observacoes?: string | null;
};

export async function POST(req: NextRequest) {
  const corpo = (await req.json().catch(() => ({}))) as Corpo;
  const accao = String(corpo.action || "");

  if (!["criar", "editar", "transitar", "apagar"].includes(accao)) {
    return NextResponse.json({ ok: false, erro: "Acção desconhecida." }, { status: 400 });
  }

  /* Apagar tem a sua própria marca na matriz; o resto é "mexer". */
  const sessao = await autorizadoMonitoria(
    "monitoria.ordens",
    accao === "apagar" ? "apagar" : "mexer"
  );
  if (eErro(sessao)) return sessao;
  const autor = sessao.utilizador.nome;

  try {
    if (accao === "criar") {
      const nMaquina = normalizaMaquina(String(corpo.n_maquina || ""));
      const tipoOs = String(corpo.tipo_os || "");
      const turno = String(corpo.turno || "");
      const dataAbertura = String(corpo.data_abertura || "").slice(0, 10);
      const tempoDiag = num(corpo.tempo_diag_horas);
      const tempoReparo = num(corpo.tempo_reparo_horas);

      const problemas = problemaOrdem({
        n_maquina: nMaquina,
        tipo_os: tipoOs,
        turno,
        data_abertura: dataAbertura,
        tempo_diag_horas: tempoDiag
      });
      if (problemas.length) {
        return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
      }

      const todas = await queryTudo<Ordem>("monitoria_ordens", "select=id,estado,n_maquina");
      if (maquinaDuplicada(todas, nMaquina)) {
        return NextResponse.json(
          { ok: false, erro: `A máquina ${nMaquina} já tem uma ordem aberta connosco.` },
          { status: 409 }
        );
      }

      const nObra = texto(corpo.n_obra_cdm, 60);
      const temObra = Boolean(nObra);
      const estadoInicial: EstadoOrdem = temObra ? "com_obra" : "recebida";
      const agora = new Date().toISOString();

      const criadas = await insert<Ordem>("monitoria_ordens", {
        n_maquina: nMaquina,
        equipamento: texto(corpo.equipamento, 120),
        tipo_os: tipoOs,
        turno,
        data_abertura: dataAbertura,
        descricao: texto(corpo.descricao),
        tempo_diag_horas: tempoDiag,
        tempo_reparo_horas: tempoReparo,
        n_obra_cdm: nObra,
        data_obra_cdm: temObra ? dataHojeISO() : null,
        estado: estadoInicial,
        estado_desde: agora,
        observacoes: texto(corpo.observacoes),
        criado_por: autor
      });
      const ordem = criadas[0];
      if (!ordem) {
        return NextResponse.json({ ok: false, erro: "Não foi possível gravar a ordem." }, { status: 500 });
      }

      /* O histórico nasce com a ordem: a linha da entrada e, quando o
         nº de obra já veio, a linha da atribuição da CdM por cima. */
      const linhas: Record<string, unknown>[] = [
        {
          ordem_id: ordem.id,
          estado: "recebida",
          estado_anterior: null,
          nota: temObra ? "A máquina entrou com o nº de obra já atribuído." : null,
          autor,
          lado: "danmo"
        }
      ];
      if (temObra) {
        linhas.push({
          ordem_id: ordem.id,
          estado: "com_obra",
          estado_anterior: "recebida",
          nota: "Nº de obra fornecido à entrada.",
          autor,
          lado: "cdm"
        });
      }
      await insert("monitoria_ordem_estados", linhas);
      await insert<Mcsq>("monitoria_mcsq", { ordem_id: ordem.id, estado: "rascunho" });

      return NextResponse.json({ ok: true, ordem });
    }

    const id = Number(corpo.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ ok: false, erro: "Ordem em falta." }, { status: 400 });
    }

    if (accao === "apagar") {
      await del("monitoria_ordens", id);
      return NextResponse.json({ ok: true });
    }

    if (accao === "editar") {
      const achadas = await queryTudo<Ordem>("monitoria_ordens", `select=*&id=eq.${id}`);
      const ordem = achadas[0];
      if (!ordem) {
        return NextResponse.json({ ok: false, erro: "Ordem não encontrada." }, { status: 404 });
      }
      if (ordem.estado === "fechada") {
        return NextResponse.json(
          { ok: false, erro: "A ordem está fechada pela CdM: já não se edita." },
          { status: 400 }
        );
      }

      const nMaquina = normalizaMaquina(String(corpo.n_maquina || ""));
      const tipoOs = String(corpo.tipo_os || "");
      const turno = String(corpo.turno || "");
      const dataAbertura = String(corpo.data_abertura || "").slice(0, 10);
      const problemas = problemaOrdem({
        n_maquina: nMaquina,
        tipo_os: tipoOs,
        turno,
        data_abertura: dataAbertura,
        data_fecho: ordem.data_fecho,
        tempo_diag_horas: num(corpo.tempo_diag_horas)
      });
      if (problemas.length) {
        return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
      }

      const todas = await queryTudo<Ordem>("monitoria_ordens", "select=id,estado,n_maquina");
      if (maquinaDuplicada(todas, nMaquina, id)) {
        return NextResponse.json(
          { ok: false, erro: `A máquina ${nMaquina} já tem uma ordem aberta connosco.` },
          { status: 409 }
        );
      }

      const editadas = await update<Ordem>("monitoria_ordens", `id=eq.${id}`, {
        n_maquina: nMaquina,
        equipamento: texto(corpo.equipamento, 120),
        tipo_os: tipoOs,
        turno,
        data_abertura: dataAbertura,
        descricao: texto(corpo.descricao),
        tempo_diag_horas: num(corpo.tempo_diag_horas),
        tempo_reparo_horas: num(corpo.tempo_reparo_horas),
        n_obra_cdm: texto(corpo.n_obra_cdm, 60),
        observacoes: texto(corpo.observacoes),
        atualizado_em: new Date().toISOString()
      });
      return NextResponse.json({ ok: true, ordem: editadas[0] || null });
    }

    /* accao === "transitar": o coração do cronómetro. */
    const para = String(corpo.para || "") as EstadoOrdem;
    if (!ESTADOS.some((e) => e.id === para)) {
      return NextResponse.json({ ok: false, erro: "Estado desconhecido." }, { status: 400 });
    }
    const achadas = await queryTudo<Ordem>("monitoria_ordens", `select=*&id=eq.${id}`);
    const ordem = achadas[0];
    if (!ordem) {
      return NextResponse.json({ ok: false, erro: "Ordem não encontrada." }, { status: 404 });
    }
    if (ordem.estado === para) {
      return NextResponse.json({ ok: false, erro: "A ordem já está nesse estado." }, { status: 400 });
    }
    if (!podeTransitar(ordem.estado, para)) {
      return NextResponse.json(
        {
          ok: false,
          erro: `Não se pode ir de "${ordem.estado}" para "${para}": o ciclo da obra não permite esse salto.`
        },
        { status: 400 }
      );
    }

    const nObra = String(corpo.n_obra_cdm ?? ordem.n_obra_cdm ?? "");
    const problemas = problemaTransicao(para, nObra);
    if (problemas.length) {
      return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
    }

    const lado = ladoDaTransicao(ordem.estado, para);
    const agora = new Date().toISOString();
    const dados: Record<string, unknown> = {
      estado: para,
      estado_desde: agora,
      atualizado_em: agora
    };
    if (para === "com_obra" && !ordem.n_obra_cdm) {
      dados.n_obra_cdm = nObra.trim().slice(0, 60);
      dados.data_obra_cdm = dataHojeISO();
    }
    if (para === "devolvida_fechar" && !ordem.data_fecho) {
      /* A data de fecho é a de devolver a obra à CdM (a nossa parte). */
      dados.data_fecho = dataHojeISO();
    }

    const editadas = await update<Ordem>("monitoria_ordens", `id=eq.${id}`, dados);
    await insert<TransicaoEstado>("monitoria_ordem_estados", {
      ordem_id: id,
      estado: para,
      estado_anterior: ordem.estado,
      nota: texto(corpo.nota),
      autor,
      lado
    });

    /* Quando o MCSQ sai para a CdM (recebida -> aguarda_obra), o
       estado do formulário acompanha: rascunho passou a entregue. */
    if (ordem.estado === "recebida" && para === "aguarda_obra") {
      await update<Mcsq>("monitoria_mcsq", `ordem_id=eq.${id}`, {
        estado: "entregue",
        atualizado_em: agora
      });
    }

    return NextResponse.json({ ok: true, ordem: editadas[0] || null });
  } catch (e) {
    return erroBase(e, `monitoria ordens POST ${accao}`);
  }
}
