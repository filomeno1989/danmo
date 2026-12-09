/**
 * /api/dt/painel - Os números do Diário de Bordo para a direcção.
 *
 * GET ?ano=AAAA: tudo agregado NO SERVIDOR (o navegador só desenha):
 * - porMes: série dos 12 meses (viagens, km, litros, custo);
 * - porViatura: linhas por viatura do ano, a mais rodada no topo;
 * - totais: o ano inteiro (km, litros, custo, abastecimentos);
 * - custoLitro: preço médio do combustível do ano.
 *
 * As viagens sem odómetro válido (erro de escrita do papel) entram na
 * contagem de viagens mas não incham os km - e são contadas à parte
 * (odometroInvalido) para o DT corrigir.
 */

import { NextResponse, NextRequest } from "next/server";
import { queryTudo } from "@/lib/supabase";
import { autorizadoEmAlguma, eErro, erroBase } from "@/lib/guarda-api";
import {
  anoValido,
  custoLitroMedio,
  odometroRetrocede,
  serieMensal,
  statsMes,
  statsPorViatura,
  type ViagemComViatura,
  type Viatura
} from "@/lib/dt";

export async function GET(req: NextRequest) {
  const auth = await autorizadoEmAlguma(["dt", "dt.diario", "dt.viaturas"]);
  if (eErro(auth)) return auth;

  const ano = anoValido(new URL(req.url).searchParams.get("ano"));
  try {
    const [viaturas, viagens] = await Promise.all([
      queryTudo<Viatura>("dt_viaturas", "select=*&order=matricula.asc"),
      queryTudo<ViagemComViatura>(
        "dt_diario",
        `select=*,viatura:dt_viaturas(marca_modelo,matricula)&data=gte.${ano}-01-01&data=lte.${ano}-12-31&order=data.asc`
      )
    ]);
    return NextResponse.json({
      ok: true,
      ano,
      porMes: serieMensal(viagens, ano),
      porViatura: statsPorViatura(viagens, viaturas),
      totais: statsMes(viagens),
      custoLitro: custoLitroMedio(viagens),
      odometroInvalido: viagens.filter((v) => odometroRetrocede(v)).length
    });
  } catch (e) {
    return erroBase(e, "dt painel GET");
  }
}
