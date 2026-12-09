/**
 * /api/dt/diario - Diário de Bordo de Viaturas (as linhas da folha).
 *
 * GET ?ano=AAAA[&mes=M][&viatura_id=N]: viaturas + viagens do período
 *      (mês para a folha, ano para revisões), já com a viatura
 *      embutida, ordenadas pela data e hora de saída.
 *
 * POST: acções de escrita, sempre com permissão verificada no servidor:
 * - "criar": nova viagem (as colunas do papel);
 * - "editar": grava os campos de uma viagem;
 * - "apagar": remove a linha.
 *
 * O odómetro que anda para trás é validado AQUI: sem confirmação
 * explícita (aceita_odometro), a escrita volta com 409 e o pedido de
 * confirmação - o papel tem erros destes, o sistema não pode deixar
 * crescerem em silêncio.
 */

import { NextResponse, NextRequest } from "next/server";
import { delFiltro, insert, queryTudo, update } from "@/lib/supabase";
import { autorizadoEmAlguma, autorizadoDT, eErro, erroBase } from "@/lib/guarda-api";
import {
  anoValido,
  mesValido,
  problemaViagem,
  type ViagemComViatura,
  type Viatura
} from "@/lib/dt";

export async function GET(req: NextRequest) {
  const auth = await autorizadoEmAlguma(["dt", "dt.diario", "dt.viaturas"]);
  if (eErro(auth)) return auth;

  const params = new URL(req.url).searchParams;
  const ano = anoValido(params.get("ano"));
  const mesQ = params.get("mes");
  const mes = mesQ ? mesValido(mesQ) : null;
  const viaturaQ = Number(params.get("viatura_id"));
  const viaturaId = Number.isInteger(viaturaQ) && viaturaQ > 0 ? viaturaQ : null;

  /* Janela do período: o mês escolhido, ou o ano inteiro. */
  const de = mes ? `${ano}-${String(mes).padStart(2, "0")}-01` : `${ano}-01-01`;
  const ate = mes
    ? `${ano}-${String(mes).padStart(2, "0")}-31`
    : `${ano}-12-31`;

  try {
    const filtroViatura = viaturaId ? `&viatura_id=eq.${viaturaId}` : "";
    const [viaturas, viagens] = await Promise.all([
      queryTudo<Viatura>("dt_viaturas", "select=*&order=matricula.asc"),
      queryTudo<ViagemComViatura>(
        "dt_diario",
        `select=*,viatura:dt_viaturas(marca_modelo,matricula,condutor_habitual)&data=gte.${de}&data=lte.${ate}${filtroViatura}&order=data.asc,criado_em.asc`
      )
    ]);
    return NextResponse.json({ ok: true, ano, mes, viaturas, viagens });
  } catch (e) {
    return erroBase(e, "dt diario GET");
  }
}

type CorpoViagem = {
  action?: string;
  id?: number;
  viatura_id?: number | string;
  data?: string;
  hora_saida?: string | null;
  km_saida?: number | string | null;
  objetivo?: string | null;
  local_saida?: string | null;
  hora_chegada?: string | null;
  local_chegada?: string | null;
  km_chegada?: number | string | null;
  litros?: number | string | null;
  valor_abastecimento?: number | string | null;
  condutor?: string | null;
  aceita_odometro?: boolean;
};

/** Campos de texto com trim e limite (o papel não tinha limite, a base tem). */
function campos(corpo: CorpoViagem) {
  const texto = (v: unknown, max: number) => {
    const s = String(v ?? "").trim();
    return s ? s.slice(0, max) : null;
  };
  const numero = (v: unknown) => {
    if (String(v ?? "").trim() === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return {
    data: String(corpo.data || "").trim(),
    hora_saida: texto(corpo.hora_saida, 5),
    km_saida: numero(corpo.km_saida),
    objetivo: texto(corpo.objetivo, 300),
    local_saida: texto(corpo.local_saida, 120),
    hora_chegada: texto(corpo.hora_chegada, 5),
    local_chegada: texto(corpo.local_chegada, 120),
    km_chegada: numero(corpo.km_chegada),
    litros: numero(corpo.litros),
    valor_abastecimento: numero(corpo.valor_abastecimento),
    condutor: texto(corpo.condutor, 120)
  };
}

export async function POST(req: NextRequest) {
  const corpo = (await req.json().catch(() => ({}))) as CorpoViagem;
  const accao = String(corpo.action || "");

  if (!["criar", "editar", "apagar"].includes(accao)) {
    return NextResponse.json({ ok: false, erro: "Acção desconhecida." }, { status: 400 });
  }
  const sessao = await autorizadoDT("dt.diario", "mexer");
  if (eErro(sessao)) return sessao;
  const autor = sessao.utilizador?.nome || "Departamento Técnico";

  try {
    if (accao === "apagar") {
      const id = Number(corpo.id);
      if (!id) {
        return NextResponse.json({ ok: false, erro: "Viagem em falta." }, { status: 400 });
      }
      await delFiltro("dt_diario", `id=eq.${id}`);
      return NextResponse.json({ ok: true });
    }

    const camposNovos = campos(corpo);
    const problemas = problemaViagem({
      data: camposNovos.data,
      viatura_id: corpo.viatura_id,
      hora_saida: camposNovos.hora_saida,
      hora_chegada: camposNovos.hora_chegada,
      km_saida: camposNovos.km_saida,
      km_chegada: camposNovos.km_chegada,
      litros: camposNovos.litros,
      valor_abastecimento: camposNovos.valor_abastecimento
    });
    /* O odómetro para trás pode ser erro de escrita do papel: sai só
       com confirmação explícita, e o resto dos problemas é bloqueante. */
    const bloqueantes = problemas.filter((p) => !p.startsWith("O odómetro"));
    if (bloqueantes.length) {
      return NextResponse.json({ ok: false, erro: bloqueantes.join(" ") }, { status: 400 });
    }
    const odometroAoContrario = problemas.some((p) => p.startsWith("O odómetro"));
    if (odometroAoContrario && corpo.aceita_odometro !== true) {
      return NextResponse.json(
        {
          ok: false,
          precisaConfirmacao: true,
          erro:
            "O odómetro andou para trás nesta viagem (chegada < saída). Gravar na mesma? Confirmar se é erro de escrita que queres manter."
        },
        { status: 409 }
      );
    }
    const viaturaId = Number(corpo.viatura_id);
    if (!viaturaId) {
      return NextResponse.json({ ok: false, erro: "Escolhe a viatura." }, { status: 400 });
    }

    if (accao === "criar") {
      const criadas = await insert<ViagemComViatura>("dt_diario", {
        ...camposNovos,
        viatura_id: viaturaId,
        criado_por: autor
      });
      return NextResponse.json({ ok: true, viagem: criadas[0] || null });
    }

    /* editar: a viatura também pode mudar (lançamento na viatura errada). */
    const id = Number(corpo.id);
    if (!id) {
      return NextResponse.json({ ok: false, erro: "Viagem em falta." }, { status: 400 });
    }
    const editadas = await update<ViagemComViatura>("dt_diario", `id=eq.${id}`, {
      ...camposNovos,
      viatura_id: viaturaId,
      atualizado_em: new Date().toISOString()
    });
    return NextResponse.json({ ok: true, viagem: editadas[0] || null });
  } catch (e) {
    return erroBase(e, `dt diario POST ${accao}`);
  }
}
