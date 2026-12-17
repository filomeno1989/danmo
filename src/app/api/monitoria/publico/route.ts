/**
 * /api/monitoria/publico - O link público da CdM (fase 4).
 *
 * GET ?token=...: SEM sessão. Quem tem o link vê os MESMOS números do
 * painel interno (a mesma agregação da lib), mas só o que se mostra:
 * nada de ids de ordem, descrições, observações, histórico ou botões
 * de decisão. É a leitura "em tempo real" que as duas gerências
 * combinaram: o link não abre ordem nenhuma, só o quadro e os
 * números.
 *
 * O token tem de existir e estar ACTIVO na tabela
 * monitoria_painel_links. Limite simples por token (best-effort em
 * serverless, como o rate-limit do login): 40 leituras por minuto
 * chegam e sobram para uma página que se refresca a cada 60 s.
 */

import { NextResponse, NextRequest } from "next/server";
import { query, queryTudo } from "@/lib/supabase";
import { erroBase } from "@/lib/guarda-api";
import { agregarPainel } from "@/lib/monitoria-painel";
import type { OrdemPainel } from "@/lib/monitoria-painel";
import type { TransicaoEstado } from "@/lib/monitoria";

const leituras = new Map<string, { n: number; minuto: number }>();

function demaisLeituras(token: string): boolean {
  const minuto = Math.floor(Date.now() / 60000);
  const reg = leituras.get(token);
  if (!reg || reg.minuto !== minuto) {
    leituras.set(token, { n: 1, minuto });
    return false;
  }
  reg.n += 1;
  return reg.n > 40;
}

export async function GET(req: NextRequest) {
  const token = String(new URL(req.url).searchParams.get("token") || "").trim();
  if (!token) {
    return NextResponse.json(
      { ok: false, erro: "Este link não trouxe o código de acesso." },
      { status: 400 }
    );
  }
  if (demaisLeituras(token)) {
    return NextResponse.json(
      { ok: false, erro: "Muitas leituras seguidas: espera um pouco e volta a abrir." },
      { status: 429 }
    );
  }

  try {
    const links = await query<{ id: number }>(
      "monitoria_painel_links",
      `select=id&token=eq.${encodeURIComponent(token)}&ativo=eq.true&limit=1`
    );
    if (!links.length) {
      return NextResponse.json(
        { ok: false, erro: "Este link já não está activo. Pede um link novo à Danmo." },
        { status: 403 }
      );
    }

    const ano = new Date().getFullYear();
    const [ordens, historico] = await Promise.all([
      queryTudo<OrdemPainel>(
        "monitoria_ordens",
        "select=n_maquina,equipamento,data_abertura,data_fecho,estado&order=data_abertura.asc"
      ),
      queryTudo<Pick<TransicaoEstado, "ordem_id" | "estado" | "criado_em">>(
        "monitoria_ordem_estados",
        "select=ordem_id,estado,criado_em&order=criado_em.asc"
      )
    ]);

    return NextResponse.json({
      ok: true,
      ano,
      gerado_em: new Date().toISOString(),
      resumo: agregarPainel(ordens, historico, ano)
    });
  } catch (e) {
    return erroBase(e, "monitoria publico GET");
  }
}
