/**
 * /api/monitoria/mcsq - O formulário MCSQ de receção, fiel ao papel
 * da Cornelder (modelo "Service Annual Spreader").
 *
 * GET ?ordem_id=N: tudo o que a folha precisa numa só chamada - a
 * ordem (cabeçalho), o MCSQ, as linhas da descrição (com rúbrica),
 * o diário de pessoal, o diário de materiais, a tabela das avarias,
 * o histórico da ordem e as SUGESTÕES aprendidas das ordens
 * anteriores (o sistema aprende; nada se puxa, excepto a rubrica).
 *
 * POST: acções de escrita atrás do guard por página ("mexer"):
 * - desc_add / desc_edit / desc_del: as linhas da descrição (1-5);
 * - pessoal_add / pessoal_edit / pessoal_del: o diário do pessoal (1-5);
 * - material_add / material_edit / material_del: o diário de
 *   materiais (1-8, com Data, Cod., Descrição e Qty);
 * - avaria_add / avaria_edit / avaria_del: a tabela das avarias.
 *
 * A RÚBRICA nunca chega do navegador: o servidor põe a do utilizador
 * com sessão (a excepção combinada). Ordem fechada pela CdM = MCSQ
 * selado: só leitura.
 */

import { NextResponse, NextRequest } from "next/server";
import { del, insert, query, queryTudo, update } from "@/lib/supabase";
import { autorizadoEmAlguma, autorizadoMonitoria, eErro, erroBase } from "@/lib/guarda-api";
import type { Equipamento } from "@/lib/oficina";
import {
  MAX_DESC_MCSQ,
  MAX_MATERIAIS_MCSQ,
  MAX_PESSOAL_MCSQ,
  normalizaMaquina,
  problemaAprovacaoMcsq,
  problemaAvariaLinha,
  problemaDescricaoLinha,
  problemaMaterialLinha,
  problemaPessoalLinha,
  problemaReentregaMcsq,
  type AprovacaoMcsq,
  type AvariaMcsq,
  type DecisaoAprovacao,
  type DescricaoMcsq,
  type MaterialMcsq,
  type Mcsq,
  type Ordem,
  type PessoalCdM,
  type PessoalMcsq,
  type TransicaoEstado
} from "@/lib/monitoria";

const PAGINAS_MONITORIA = ["monitoria", "monitoria.ordens", "monitoria.cdm"];

/** Texto do corpo: trim + limite, vazio vira null. */
function texto(v: unknown, limite = 500): string | null {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, limite) : null;
}

type Corpo = {
  action?: string;
  ordem_id?: number;
  id?: number;
  descricao?: string;
  nome?: string;
  caracha?: string;
  empresa?: string;
  data?: string;
  codigo?: string;
  quantidade?: number | string;
  motivo?: string;
  causa?: string;
  solucao?: string;
  consequencia?: string;
  /* a decisão da CdM (fase 3) */
  nota?: string;
};

export async function GET(req: NextRequest) {
  const auth = await autorizadoEmAlguma(PAGINAS_MONITORIA);
  if (eErro(auth)) return auth;

  const ordemId = Number(new URL(req.url).searchParams.get("ordem_id"));
  if (!Number.isInteger(ordemId) || ordemId <= 0) {
    return NextResponse.json({ ok: false, erro: "Ordem em falta." }, { status: 400 });
  }

  try {
    const ordens = await queryTudo<Ordem>("monitoria_ordens", `select=*&id=eq.${ordemId}`);
    const ordem = ordens[0];
    if (!ordem) {
      return NextResponse.json({ ok: false, erro: "Ordem não encontrada." }, { status: 404 });
    }

    const [mcsqLista, historico, equipamentos] = await Promise.all([
      queryTudo<Mcsq>("monitoria_mcsq", `select=*&ordem_id=eq.${ordemId}`),
      queryTudo<TransicaoEstado>(
        "monitoria_ordem_estados",
        `select=*&ordem_id=eq.${ordemId}&order=criado_em.asc`
      ),
      query<Equipamento>("equipment", "select=*&active=eq.true&order=code.asc")
    ]);
    const mcsq = mcsqLista[0] || null;

    /* As sugestões vêm de TODAS as ordens (o sistema aprende com o
       histórico), mesmo antes de esta ordem ter linhas. */
    const [mats, pessoaRows, descricoes, pessoal, materiais, avarias, aprovacoes, cdmPessoal] = await Promise.all([
      queryTudo<Pick<MaterialMcsq, "descricao" | "codigo">>(
        "monitoria_mcsq_materiais",
        "select=descricao,codigo&order=id.desc"
      ),
      queryTudo<Pick<PessoalMcsq, "nome" | "caracha" | "empresa">>(
        "monitoria_mcsq_pessoal",
        "select=nome,caracha,empresa&order=id.desc"
      ),
      mcsq
        ? queryTudo<DescricaoMcsq>(
            "monitoria_mcsq_descricoes",
            `select=*&mcsq_id=eq.${mcsq.id}&order=linha.asc,id.asc`
          )
        : Promise.resolve([] as DescricaoMcsq[]),
      mcsq
        ? queryTudo<PessoalMcsq>(
            "monitoria_mcsq_pessoal",
            `select=*&mcsq_id=eq.${mcsq.id}&order=linha.asc,id.asc`
          )
        : Promise.resolve([] as PessoalMcsq[]),
      mcsq
        ? queryTudo<MaterialMcsq>(
            "monitoria_mcsq_materiais",
            `select=*&mcsq_id=eq.${mcsq.id}&order=linha.asc,id.asc`
          )
        : Promise.resolve([] as MaterialMcsq[]),
      mcsq
        ? queryTudo<AvariaMcsq>(
            "monitoria_mcsq_avarias",
            `select=*&mcsq_id=eq.${mcsq.id}&order=id.asc`
          )
        : Promise.resolve([] as AvariaMcsq[]),
      /* A timeline das decisões da CdM (fase 3): entregas, aprovações
         e rejeições, imutável. */
      queryTudo<AprovacaoMcsq>(
        "monitoria_mcsq_aprovacoes",
        `select=*&ordem_id=eq.${ordemId}&order=criado_em.desc,id.desc`
      ),
      /* O cadastre do pessoal da CdM (fase 3b): entra nas sugestões do
         diário de pessoal com a empresa "Cornelder". */
      queryTudo<PessoalCdM>("cdm_pessoal", "select=*&active=eq.true&order=nome.asc")
    ]);

    const descUnicas: string[] = [];
    for (const m of mats) {
      const d = String(m.descricao || "").trim();
      if (d && !descUnicas.includes(d)) descUnicas.push(d);
    }
    const codigosUnicos: string[] = [];
    for (const m of mats) {
      const c = String(m.codigo || "").trim();
      if (c && !codigosUnicos.includes(c)) codigosUnicos.push(c);
    }
    const vistos = new Set<string>();
    const pessoalConhecido: { nome: string; caracha: string; empresa: string }[] = [];
    for (const p of pessoaRows) {
      const chave = normalizaMaquina(p.nome);
      if (!chave || vistos.has(chave)) continue;
      vistos.add(chave);
      pessoalConhecido.push({
        nome: String(p.nome || "").trim(),
        caracha: String(p.caracha || "").trim(),
        empresa: String(p.empresa || "").trim()
      });
    }
    /* O pessoal da CdM entra depois do aprendizado local: escolher o
       nome traz a caracha e a empresa "Cornelder" postas sozinhas. */
    for (const c of cdmPessoal) {
      const chave = normalizaMaquina(c.nome);
      if (!chave || vistos.has(chave)) continue;
      vistos.add(chave);
      pessoalConhecido.push({
        nome: String(c.nome || "").trim(),
        caracha: String(c.caracha || "").trim(),
        empresa: "Cornelder"
      });
    }

    return NextResponse.json({
      ok: true,
      ordem,
      mcsq,
      descricoes,
      pessoal,
      materiais,
      avarias,
      historico,
      aprovacoes,
      equipamentos,
      sugestoes: {
        materiaisDescricao: descUnicas.slice(0, 60),
        materiaisCodigo: codigosUnicos.slice(0, 60),
        pessoal: pessoalConhecido.slice(0, 60)
      }
    });
  } catch (e) {
    return erroBase(e, "monitoria mcsq GET");
  }
}

/* ------------------------------------------------------------------
 * Escrita: resolve a ordem, respeita o selo da ordem fechada e
 * garante que existe o MCSQ (nasce com a ordem; aqui é rede de
 * segurança para registos antigos).
 * ------------------------------------------------------------------ */

async function mcsqDaOrdem(ordemId: number): Promise<Mcsq> {
  const lista = await queryTudo<Mcsq>("monitoria_mcsq", `select=*&ordem_id=eq.${ordemId}`);
  if (lista[0]) return lista[0];
  const criado = await insert<Mcsq>("monitoria_mcsq", { ordem_id: ordemId, estado: "rascunho" });
  if (!criado[0]) throw new Error("Não foi possível abrir o MCSQ desta ordem.");
  return criado[0];
}

async function ordemViva(ordemId: number): Promise<Ordem | null> {
  const ordens = await queryTudo<Ordem>("monitoria_ordens", `select=*&id=eq.${ordemId}`);
  return ordens[0] || null;
}

/** O dono da linha (via mcsq_id) para editar/apagar sem confiança no cliente. */
async function ordemDaLinha(
  mcsqId: number
): Promise<{ ordem: Ordem | null; mcsq: Mcsq | null }> {
  const lista = await queryTudo<Mcsq>("monitoria_mcsq", `select=*&id=eq.${mcsqId}`);
  const mcsq = lista[0] || null;
  if (!mcsq) return { ordem: null, mcsq: null };
  return { ordem: await ordemViva(mcsq.ordem_id), mcsq };
}

/* ------------------------------------------------------------------
 * Fase 3 - as decisões da CdM sobre o MCSQ e a re-entrega nossa.
 *
 * aprovada / rejeitada: só quem tem "mexer" na página Aprovações CdM
 * (monitoria.cdm). entregar: a Danmo volta a entregar o MCSQ corrigido
 * depois de uma rejeição. Cada decisão fica na timeline imutável
 * (monitoria_mcsq_aprovacoes): quem decidiu, quando e a nota.
 * ------------------------------------------------------------------ */
async function decidirOuEntregar(corpo: Corpo, accao: string): Promise<NextResponse> {
  const ordemId = Number(corpo.ordem_id);
  if (!Number.isInteger(ordemId) || ordemId <= 0) {
    return NextResponse.json({ ok: false, erro: "Ordem em falta." }, { status: 400 });
  }
  const eDecisao = accao === "aprovada" || accao === "rejeitada";
  const sessao = await autorizadoMonitoria(
    eDecisao ? "monitoria.cdm" : "monitoria.ordens",
    "mexer"
  );
  if (eErro(sessao)) return sessao;
  const autor = sessao.utilizador.nome;
  const nota = texto(corpo.nota, 500);

  try {
    const ordem = await ordemViva(ordemId);
    if (!ordem) {
      return NextResponse.json({ ok: false, erro: "Ordem não encontrada." }, { status: 404 });
    }
    if (ordem.estado === "fechada") {
      return NextResponse.json(
        { ok: false, erro: "A ordem está fechada pela CdM: o MCSQ ficou selado (só leitura)." },
        { status: 400 }
      );
    }
    const mcsq = await mcsqDaOrdem(ordem.id);
    const problemas = eDecisao
      ? problemaAprovacaoMcsq(mcsq.estado, accao as "aprovada" | "rejeitada", nota)
      : problemaReentregaMcsq(mcsq.estado, ordem.estado);
    if (problemas.length) {
      return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
    }
    const novoEstado: Mcsq["estado"] = eDecisao ? accao : "entregue";
    await update<Mcsq>("monitoria_mcsq", `id=eq.${mcsq.id}`, {
      estado: novoEstado,
      atualizado_em: new Date().toISOString()
    });
    await insert<AprovacaoMcsq>("monitoria_mcsq_aprovacoes", {
      ordem_id: ordem.id,
      mcsq_id: mcsq.id,
      decisao: (eDecisao ? accao : "entregue") as DecisaoAprovacao,
      nota,
      autor,
      /* O cargo da CONTA que decidiu (a base da cadeia por ordem). */
      cargo: sessao.utilizador.cargo || null
    });
    return NextResponse.json({
      ok: true,
      mensagem:
        accao === "aprovada"
          ? "MCSQ aprovado: a obra já pode começar assim que a CdM der o nº de obra."
          : accao === "rejeitada"
            ? "MCSQ rejeitado: a nota fica no documento e a Danmo volta a entregar depois de corrigir."
            : "MCSQ entregue de novo à CdM: à espera da decisão."
    });
  } catch (e) {
    return erroBase(e, `monitoria mcsq ${accao}`);
  }
}



export async function POST(req: NextRequest) {
  const corpo = (await req.json().catch(() => ({}))) as Corpo;
  const accao = String(corpo.action || "");

  /* As decisões da CdM e a re-entrega (fase 3) correm à parte: têm os
     seus próprios guards (monitoria.cdm decide; monitoria.ordens
     re-entrega). */
  if (accao === "aprovada" || accao === "rejeitada" || accao === "entregar") {
    return await decidirOuEntregar(corpo, accao);
  }

  const ACCOES = [
    "desc_add", "desc_edit", "desc_del",
    "pessoal_add", "pessoal_edit", "pessoal_del",
    "material_add", "material_edit", "material_del",
    "avaria_add", "avaria_edit", "avaria_del"
  ];
  if (!ACCOES.includes(accao)) {
    return NextResponse.json({ ok: false, erro: "Acção desconhecida." }, { status: 400 });
  }

  const sessao = await autorizadoMonitoria("monitoria.ordens", "mexer");
  if (eErro(sessao)) return sessao;
  const rubrica = sessao.utilizador.nome;

  try {
    const familia = accao.split("_")[0] as "desc" | "pessoal" | "material" | "avaria";
    const editarOuApagar = accao.endsWith("_edit") || accao.endsWith("_del");
    const id = Number(corpo.id);

    if (editarOuApagar && (!Number.isInteger(id) || id <= 0)) {
      return NextResponse.json({ ok: false, erro: "Linha em falta." }, { status: 400 });
    }

    /* Descobrir a ordem dona: pelo ordem_id (adds) ou pela linha. */
    let ordemId = Number(corpo.ordem_id);
    if (editarOuApagar) {
      const TABELA =
        familia === "desc"
          ? "monitoria_mcsq_descricoes"
          : familia === "pessoal"
            ? "monitoria_mcsq_pessoal"
            : familia === "material"
              ? "monitoria_mcsq_materiais"
              : "monitoria_mcsq_avarias";
      const linhas = await queryTudo<{ mcsq_id: number }>(
        TABELA,
        `select=mcsq_id&id=eq.${id}`
      );
      if (!linhas[0]) {
        return NextResponse.json({ ok: false, erro: "Linha não encontrada." }, { status: 404 });
      }
      const dono = await ordemDaLinha(linhas[0].mcsq_id);
      ordemId = dono.mcsq?.ordem_id || 0;
    }
    const ordem = await ordemViva(ordemId);
    if (!ordem) {
      return NextResponse.json({ ok: false, erro: "Ordem não encontrada." }, { status: 404 });
    }
    if (ordem.estado === "fechada") {
      return NextResponse.json(
        { ok: false, erro: "A ordem está fechada pela CdM: o MCSQ ficou selado (só leitura)." },
        { status: 400 }
      );
    }
    const mcsq = await mcsqDaOrdem(ordem.id);

    /* ------- descrição (1-5, cada linha com a sua rúbrica) ------- */
    if (familia === "desc") {
      if (accao === "desc_add") {
        const problemas = problemaDescricaoLinha({ descricao: corpo.descricao });
        if (problemas.length) {
          return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
        }
        const existentes = await queryTudo<DescricaoMcsq>(
          "monitoria_mcsq_descricoes",
          `select=id&mcsq_id=eq.${mcsq.id}`
        );
        if (existentes.length >= MAX_DESC_MCSQ) {
          return NextResponse.json(
            { ok: false, erro: `O papel tem ${MAX_DESC_MCSQ} linhas de descrição: apaga uma para escrever outra.` },
            { status: 400 }
          );
        }
        const criadas = await insert<DescricaoMcsq>("monitoria_mcsq_descricoes", {
          mcsq_id: mcsq.id,
          linha: existentes.length + 1,
          descricao: String(corpo.descricao).trim().slice(0, 500),
          rubrica
        });
        return NextResponse.json({ ok: true, linha: criadas[0] || null });
      }
      if (accao === "desc_edit") {
        const problemas = problemaDescricaoLinha({ descricao: corpo.descricao });
        if (problemas.length) {
          return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
        }
        await update<DescricaoMcsq>("monitoria_mcsq_descricoes", `id=eq.${id}`, {
          descricao: String(corpo.descricao).trim().slice(0, 500),
          rubrica
        });
        return NextResponse.json({ ok: true });
      }
      await del("monitoria_mcsq_descricoes", id);
      return NextResponse.json({ ok: true });
    }

    /* ------- pessoal (1-5: Nome, Caracha, Empresa) --------------- */
    if (familia === "pessoal") {
      const dadosLinha = {
        nome: texto(corpo.nome, 120),
        caracha: texto(corpo.caracha, 60),
        empresa: texto(corpo.empresa, 120)
      };
      if (accao === "pessoal_add") {
        const problemas = problemaPessoalLinha({ nome: dadosLinha.nome });
        if (problemas.length) {
          return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
        }
        const existentes = await queryTudo<PessoalMcsq>(
          "monitoria_mcsq_pessoal",
          `select=id&mcsq_id=eq.${mcsq.id}`
        );
        if (existentes.length >= MAX_PESSOAL_MCSQ) {
          return NextResponse.json(
            { ok: false, erro: `O papel tem ${MAX_PESSOAL_MCSQ} linhas de pessoal: apaga uma para escrever outra.` },
            { status: 400 }
          );
        }
        const criadas = await insert<PessoalMcsq>("monitoria_mcsq_pessoal", {
          mcsq_id: mcsq.id,
          linha: existentes.length + 1,
          nome: String(dadosLinha.nome),
          caracha: dadosLinha.caracha,
          empresa: dadosLinha.empresa || "Danmo"
        });
        return NextResponse.json({ ok: true, linha: criadas[0] || null });
      }
      if (accao === "pessoal_edit") {
        const problemas = problemaPessoalLinha({ nome: dadosLinha.nome });
        if (problemas.length) {
          return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
        }
        await update<PessoalMcsq>("monitoria_mcsq_pessoal", `id=eq.${id}`, {
          nome: String(dadosLinha.nome),
          caracha: dadosLinha.caracha,
          empresa: dadosLinha.empresa || "Danmo"
        });
        return NextResponse.json({ ok: true });
      }
      await del("monitoria_mcsq_pessoal", id);
      return NextResponse.json({ ok: true });
    }

    /* ------- materiais (1-8: Data, Cod., Descrição, Qty, Rúbrica) --- */
    if (familia === "material") {
      const dadosLinha = {
        data: texto(corpo.data, 10),
        codigo: texto(corpo.codigo, 60),
        descricao: texto(corpo.descricao, 300),
        quantidade: corpo.quantidade === "" || corpo.quantidade == null ? null : Number(corpo.quantidade)
      };
      if (accao === "material_add") {
        const problemas = problemaMaterialLinha({
          descricao: dadosLinha.descricao,
          data: dadosLinha.data,
          quantidade: dadosLinha.quantidade
        });
        if (problemas.length) {
          return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
        }
        const existentes = await queryTudo<MaterialMcsq>(
          "monitoria_mcsq_materiais",
          `select=id&mcsq_id=eq.${mcsq.id}`
        );
        if (existentes.length >= MAX_MATERIAIS_MCSQ) {
          return NextResponse.json(
            { ok: false, erro: `O papel tem ${MAX_MATERIAIS_MCSQ} linhas de materiais: apaga uma para escrever outra.` },
            { status: 400 }
          );
        }
        const criadas = await insert<MaterialMcsq>("monitoria_mcsq_materiais", {
          mcsq_id: mcsq.id,
          linha: existentes.length + 1,
          data: dadosLinha.data,
          codigo: dadosLinha.codigo,
          descricao: String(dadosLinha.descricao),
          quantidade: dadosLinha.quantidade,
          rubrica
        });
        return NextResponse.json({ ok: true, linha: criadas[0] || null });
      }
      if (accao === "material_edit") {
        const problemas = problemaMaterialLinha({
          descricao: dadosLinha.descricao,
          data: dadosLinha.data,
          quantidade: dadosLinha.quantidade
        });
        if (problemas.length) {
          return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
        }
        await update<MaterialMcsq>("monitoria_mcsq_materiais", `id=eq.${id}`, {
          data: dadosLinha.data,
          codigo: dadosLinha.codigo,
          descricao: String(dadosLinha.descricao),
          quantidade: dadosLinha.quantidade,
          rubrica
        });
        return NextResponse.json({ ok: true });
      }
      await del("monitoria_mcsq_materiais", id);
      return NextResponse.json({ ok: true });
    }

    /* ------- avarias (Motivo, Causa, Solução, Consequência) ------ */
    const dadosAvaria = {
      motivo: texto(corpo.motivo, 500),
      causa: texto(corpo.causa, 500),
      solucao: texto(corpo.solucao, 500),
      consequencia: texto(corpo.consequencia, 500)
    };
    if (accao === "avaria_add") {
      const problemas = problemaAvariaLinha({ motivo: dadosAvaria.motivo });
      if (problemas.length) {
        return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
      }
      const criadas = await insert<AvariaMcsq>("monitoria_mcsq_avarias", {
        mcsq_id: mcsq.id,
        linha: 0,
        motivo: String(dadosAvaria.motivo),
        causa: dadosAvaria.causa,
        solucao: dadosAvaria.solucao,
        consequencia: dadosAvaria.consequencia
      });
      return NextResponse.json({ ok: true, linha: criadas[0] || null });
    }
    if (accao === "avaria_edit") {
      const problemas = problemaAvariaLinha({ motivo: dadosAvaria.motivo });
      if (problemas.length) {
        return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
      }
      await update<AvariaMcsq>("monitoria_mcsq_avarias", `id=eq.${id}`, dadosAvaria);
      return NextResponse.json({ ok: true });
    }
    await del("monitoria_mcsq_avarias", id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBase(e, `monitoria mcsq POST ${String(corpo.action)}`);
  }
}
