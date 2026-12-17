/**
 * /api/monitoria/ordens - As ordens de serviço da CdM (Monitoria).
 *
 * GET: todas as ordens com as contagens por estado e a lista de
 *      máquinas da frota (o mesmo filtro da oficina, para o
 *      preenchimento puxar a máquina em vez de escrever à mão);
 *      com ?id= devolve a ordem com o histórico completo e o MCSQ.
 *
 * POST: acções de escrita, sempre com permissão verificada no servidor:
 * - "criar": nova ordem (o cabeçalho do MCSQ) + a linha inicial do
 *   histórico + o MCSQ em rascunho; aceita também o PREENCHIMENTO
 *   COMPLETO (linhas da descrição, pessoal, materiais e avarias, com
 *   a rúbrica do criador) e a SEGUNDA ABERTURA: com oficina=
 *   "preencher" ou "aberta" cria a OS la na oficina (ordens_servico,
 *   estado "Aberta (DTEC)" com os logs do costume) e liga-a à ordem
 *   pela coluna os_oficina_id; se o nº de obra já existe na oficina,
 *   a OS nasce sem nº e o aviso vem na resposta;
 * - "editar": grava os campos do cabeçalho (ordem fechada não mexe);
 * - "transitar": muda o estado - valida o caminho na lib, exige o nº
 *   de obra a entrar em com_obra, sela a data de fecho a sair para
 *   devolvida_fechar, marca o MCSQ como entregue quando o MCSQ sai
 *   para a CdM e grava a transição com autor e lado;
 * - "apagar": remove a ordem inteira (só com a marca de apagar).
 */

import { NextResponse, NextRequest } from "next/server";
import { del, insert, query, queryTudo, update } from "@/lib/supabase";
import { autorizadoEmAlguma, autorizadoMonitoria, eErro, erroBase } from "@/lib/guarda-api";
import { dataHojeISO } from "@/lib/rh";
import type { ColaboradorLinha, Equipamento, OrdemServico } from "@/lib/oficina";
import {
  ESTADOS,
  MAX_DESC_MCSQ,
  MAX_MATERIAIS_MCSQ,
  MAX_PESSOAL_MCSQ,
  contarPorEstado,
  ladoDaTransicao,
  maquinaDuplicada,
  normalizaMaquina,
  num,
  problemaAvariaLinha,
  problemaMaterialLinha,
  problemaOrdem,
  problemaPessoalLinha,
  problemaTransicao,
  podeTransitar,
  type AprovacaoMcsq,
  type AvariaMcsq,
  type DescricaoMcsq,
  type EstadoOrdem,
  type MaterialMcsq,
  type Mcsq,
  type Ordem,
  type PessoalMcsq,
  type TransicaoEstado
} from "@/lib/monitoria";

const PAGINAS_MONITORIA = ["monitoria", "monitoria.ordens", "monitoria.cdm"];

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
      const [historico, mcsq, equipamentos] = await Promise.all([
        queryTudo<TransicaoEstado>(
          "monitoria_ordem_estados",
          `select=*&ordem_id=eq.${idQ}&order=criado_em.asc`
        ),
        queryTudo<Mcsq>("monitoria_mcsq", `select=*&ordem_id=eq.${idQ}`),
        query<Equipamento>("equipment", "select=*&active=eq.true&order=code.asc")
      ]);
      return NextResponse.json({ ok: true, ordem, historico, mcsq: mcsq[0] || null, equipamentos });
    }

    const [ordens, equipamentos, colaboradores, pessoaRows, mcsqRows] = await Promise.all([
      queryTudo<Ordem>("monitoria_ordens", "select=*&order=estado_desde.desc"),
      query<Equipamento>("equipment", "select=*&active=eq.true&order=code.asc"),
      query<ColaboradorLinha>(
        "collaborators",
        "select=id,name,code,setor&active=eq.true&order=name.asc"
      ),
      queryTudo<Pick<PessoalMcsq, "nome" | "caracha" | "empresa">>(
        "monitoria_mcsq_pessoal",
        "select=nome,caracha,empresa&order=id.desc"
      ),
      queryTudo<Pick<Mcsq, "ordem_id" | "estado">>("monitoria_mcsq", "select=ordem_id,estado")
    ]);
    /* O que o sistema já aprendeu nos MCSQ anteriores (o mesmo cálculo
       do MCSQ): nomes únicos com a caracha e a empresa mais recentes. */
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
    return NextResponse.json({
      ok: true,
      ordens,
      contagens: contarPorEstado(ordens),
      equipamentos,
      colaboradores,
      mcsqEstados: mcsqRows,
      sugestoes: { pessoal: pessoalConhecido.slice(0, 60) }
    });
  } catch (e) {
    return erroBase(e, "monitoria ordens GET");
  }
}

type LinhaPessoalCorpo = { nome?: string; caracha?: string; empresa?: string };
type LinhaMaterialCorpo = {
  data?: string;
  codigo?: string;
  descricao?: string;
  quantidade?: number | string;
};
type LinhaAvariaCorpo = {
  motivo?: string;
  causa?: string;
  solucao?: string;
  consequencia?: string;
};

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
  /* o preenchimento completo do MCSQ + a OS na oficina */
  equipment_id?: number;
  oficina?: string;
  os_sector?: string;
  os_status_fisico?: string;
  descricoes?: string[];
  pessoal?: LinhaPessoalCorpo[];
  materiais?: LinhaMaterialCorpo[];
  avarias?: LinhaAvariaCorpo[];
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

      /* O preenchimento completo: as linhas do MCSQ que vieram do
         formulário grande, cada uma já com a rúbrica do criador. A
         descrição da ordem É a 1ª linha do papel (é a mesma coisa):
         se só veio o resumo, ele nasce como linha 1. */
      const avisos: string[] = [];
      const descs = (Array.isArray(corpo.descricoes) ? corpo.descricoes : [])
        .map((d) => String(d || "").trim())
        .filter(Boolean)
        .slice(0, MAX_DESC_MCSQ);
      if (!descs.length && texto(corpo.descricao)) descs.push(String(texto(corpo.descricao)));
      const mcsqLista = await queryTudo<Mcsq>(
        "monitoria_mcsq",
        `select=*&ordem_id=eq.${ordem.id}&limit=1`
      );
      const mcsqId = mcsqLista[0]?.id;
      if (mcsqId) {
        for (let i = 0; i < descs.length; i++) {
          await insert<DescricaoMcsq>("monitoria_mcsq_descricoes", {
            mcsq_id: mcsqId,
            linha: i + 1,
            descricao: descs[i].slice(0, 500),
            rubrica: autor
          });
        }

        const pessoal = (Array.isArray(corpo.pessoal) ? corpo.pessoal : []).slice(0, MAX_PESSOAL_MCSQ);
        for (let i = 0; i < pessoal.length; i++) {
          const p = pessoal[i] || {};
          const problemasPessoal = problemaPessoalLinha({ nome: p.nome });
          if (problemasPessoal.length) {
            return NextResponse.json(
              {
                ok: false,
                erro: `Linha ${i + 1} do diário de pessoal: ${problemasPessoal.join(" ")}`
              },
              { status: 400 }
            );
          }
          await insert<PessoalMcsq>("monitoria_mcsq_pessoal", {
            mcsq_id: mcsqId,
            linha: i + 1,
            nome: String(p.nome).trim().slice(0, 120),
            caracha: texto(p.caracha, 60),
            empresa: texto(p.empresa, 120) || "Danmo"
          });
        }

        const materiais = (Array.isArray(corpo.materiais) ? corpo.materiais : []).slice(0, MAX_MATERIAIS_MCSQ);
        for (let i = 0; i < materiais.length; i++) {
          const m = materiais[i] || {};
          const problemasMaterial = problemaMaterialLinha({
            descricao: m.descricao,
            data: m.data,
            quantidade: m.quantidade
          });
          if (problemasMaterial.length) {
            return NextResponse.json(
              {
                ok: false,
                erro: `Linha ${i + 1} do diário de materiais: ${problemasMaterial.join(" ")}`
              },
              { status: 400 }
            );
          }
          await insert<MaterialMcsq>("monitoria_mcsq_materiais", {
            mcsq_id: mcsqId,
            linha: i + 1,
            data: texto(m.data, 10),
            codigo: texto(m.codigo, 60),
            descricao: String(m.descricao).trim().slice(0, 300),
            quantidade: m.quantidade === "" || m.quantidade == null ? null : num(m.quantidade),
            rubrica: autor
          });
        }

        const avarias = (Array.isArray(corpo.avarias) ? corpo.avarias : [])
          .filter((a) => String(a?.motivo || "").trim())
          .slice(0, 12);
        for (const a of avarias) {
          const problemasAvaria = problemaAvariaLinha({ motivo: a.motivo });
          if (problemasAvaria.length) {
            return NextResponse.json(
              { ok: false, erro: `Na tabela das avarias: ${problemasAvaria.join(" ")}` },
              { status: 400 }
            );
          }
          await insert<AvariaMcsq>("monitoria_mcsq_avarias", {
            mcsq_id: mcsqId,
            linha: 0,
            motivo: String(a.motivo).trim().slice(0, 500),
            causa: texto(a.causa, 500),
            solucao: texto(a.solucao, 500),
            consequencia: texto(a.consequencia, 500)
          });
        }
      }

      /* A segunda abertura: a OS la na oficina, se o preenchimento
         pediu. "preencher" = o navegador segue para a ficha; "aberta"
         = fica aberta e o trabalho continua aqui. */
      let osId: number | null = null;
      const modoOficina = String(corpo.oficina || "");
      if (modoOficina === "preencher" || modoOficina === "aberta") {
        const osSector = String(corpo.os_sector || "");
        const osFisico = String(corpo.os_status_fisico || "");
        const equipmentId = Number(corpo.equipment_id);
        if (!equipmentId) {
          return NextResponse.json(
            { ok: false, erro: "Escolhe a máquina da lista para abrir a OS na oficina." },
            { status: 400 }
          );
        }
        if (!osSector) {
          return NextResponse.json(
            { ok: false, erro: "Escolhe o sector da OS na oficina." },
            { status: 400 }
          );
        }
        if (!osFisico) {
          return NextResponse.json(
            { ok: false, erro: "Escolhe o estado físico da máquina na oficina." },
            { status: 400 }
          );
        }
        const descricaoOS = texto(corpo.descricao) || descs[0] || "";
        if (!descricaoOS) {
          return NextResponse.json(
            {
              ok: false,
              erro: "Escreve a descrição da ordem (resumo ou 1ª linha): é ela que abre a OS na oficina."
            },
            { status: 400 }
          );
        }
        try {
          /* Nº de obra único na oficina; se já existir, a OS nasce sem
             nº e o aviso vem na resposta (o MCSQ nunca se perde). */
          let numeroOS: string | null = nObra;
          if (numeroOS) {
            const existe = await query<{ id: number }>(
              "ordens_servico",
              `select=id&numero_obra=eq.${encodeURIComponent(numeroOS)}&limit=1`
            );
            if (existe.length) {
              avisos.push(
                `O nº de obra ${numeroOS} já existe na oficina: a OS nasceu sem nº (confirma junto da CdM).`
              );
              numeroOS = null;
            }
          }
          const novasOS = await insert<OrdemServico>("ordens_servico", {
            numero_obra: numeroOS,
            equipment_id: equipmentId,
            sector: osSector,
            hora_equipamento: null,
            unidade_medida: "h",
            descricao_avaria: descricaoOS,
            tipo_intervencao: null,
            data_abertura: dataAbertura,
            status_fisico: osFisico,
            status_atual: "Aberta (DTEC)",
            aberto_por: [autor],
            observacoes: texto(`Aberta pelo MCSQ do Monitoria CdM (ordem #${ordem.id})`)
          });
          const os = novasOS[0];
          if (os) {
            osId = os.id;
            await insert("os_status_log", {
              os_id: os.id,
              status_anterior: null,
              status_novo: "Aberta (DTEC)",
              responsavel: autor,
              observacao: "Obra criada pelo MCSQ do Monitoria CdM"
            });
            await insert("os_status_fisico_log", {
              os_id: os.id,
              status_fisico: osFisico
            });
            await update<Ordem>("monitoria_ordens", `id=eq.${ordem.id}`, {
              os_oficina_id: os.id
            });
          }
        } catch (e) {
          avisos.push(
            `A ordem ficou gravada, mas a OS na oficina não abriu: ${(e as Error).message}. Podes abri-la à mão na oficina.`
          );
        }
      }

      return NextResponse.json({
        ok: true,
        ordem,
        os_id: osId,
        aviso: avisos.join(" ") || null
      });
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
    /* Fase 3: a obra só começa com o MCSQ APROVADO pela CdM - o
       servidor obriga com o estado real do MCSQ. */
    const mcsqAntes =
      ordem.estado === "aguarda_obra" && para === "com_obra"
        ? (await queryTudo<Mcsq>("monitoria_mcsq", `select=*&ordem_id=eq.${id}`))[0] || null
        : null;
    const problemas = problemaTransicao(ordem.estado, para, nObra, mcsqAntes?.estado || null);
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
       estado do formulário acompanha: rascunho passou a entregue - e
       a timeline das decisões da CdM começa aqui (fase 3). */
    if (ordem.estado === "recebida" && para === "aguarda_obra") {
      const mcsqLinhas = await queryTudo<Mcsq>("monitoria_mcsq", `select=*&ordem_id=eq.${id}`);
      if (mcsqLinhas[0]) {
        await update<Mcsq>("monitoria_mcsq", `ordem_id=eq.${id}`, {
          estado: "entregue",
          atualizado_em: agora
        });
        await insert<AprovacaoMcsq>("monitoria_mcsq_aprovacoes", {
          ordem_id: id,
          mcsq_id: mcsqLinhas[0].id,
          decisao: "entregue",
          nota: texto(corpo.nota),
          autor,
          cargo: sessao.utilizador.cargo || null
        });
      }
    }

    return NextResponse.json({ ok: true, ordem: editadas[0] || null });
  } catch (e) {
    return erroBase(e, `monitoria ordens POST ${accao}`);
  }
}
