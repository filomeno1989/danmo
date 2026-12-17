/**
 * /api/monitoria/painel - Os números do Painel de Transparência + o
 * estado do link público (fase 4).
 *
 * GET: sessão + "ver" na página monitoria.painel; ?ano= (por defeito,
 * o ano actual). Tudo se agrega no SERVIDOR com as funções puras da
 * lib (as mesmas do link público): contagens, quem tem a bola, os
 * tempos, as paradas, as máquinas e os 12 meses. Devolve também o
 * link público activo, sem criar nada.
 */

import { NextResponse, NextRequest } from "next/server";
import { query, queryTudo } from "@/lib/supabase";
import { autorizadoMonitoria, eErro, erroBase } from "@/lib/guarda-api";
import { agregarPainel } from "@/lib/monitoria-painel";
import type { Ordem, TransicaoEstado } from "@/lib/monitoria";

type LinkLinha = {
  id: number;
  token: string;
  ativo: boolean;
  criado_por: string | null;
  criado_em: string;
  atualizado_em: string;
};

export async function GET(req: NextRequest) {
  const sessao = await autorizadoMonitoria("monitoria.painel", "ver");
  if (eErro(sessao)) return sessao;

  const anoQ = Number(new URL(req.url).searchParams.get("ano"));
  const ano =
    Number.isInteger(anoQ) && anoQ > 2000 && anoQ < 2100
      ? anoQ
      : new Date().getFullYear();

  try {
    const [ordens, historico, links] = await Promise.all([
      queryTudo<Ordem>("monitoria_ordens", "select=*&order=criado_em.asc"),
      queryTudo<Pick<TransicaoEstado, "ordem_id" | "estado" | "criado_em">>(
        "monitoria_ordem_estados",
        "select=ordem_id,estado,criado_em&order=criado_em.asc"
      ),
      query<LinkLinha>(
        "monitoria_painel_links",
        "select=*&ativo=eq.true&order=id.desc&limit=1"
      )
    ]);

    const resumo = agregarPainel(ordens, historico, ano);
    const link = links[0]
      ? {
          ativo: true,
          token: links[0].token,
          criado_em: links[0].criado_em,
          criado_por: links[0].criado_por
        }
      : { ativo: false, token: null, criado_em: null, criado_por: null };

    return NextResponse.json({ ok: true, ano, resumo, link });
  } catch (e) {
    return erroBase(e, "monitoria painel GET");
  }
}
