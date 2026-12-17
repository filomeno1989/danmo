/**
 * /api/monitoria/link - O link público de transparência para a CdM
 * (fase 4). Tudo atrás de "mexer" na página monitoria.painel.
 *
 * POST, acções:
 * - "criar": desactiva o link activo e cria um NOVO (token novo mata
 *   o antigo: quem ainda tinha o link velho fica sem acesso, e é
 *   assim que se "muda a fechadura" quando um link circular demais).
 * - "desactivar": desactiva o link activo (ninguém abre até se criar
 *   outro). O token da base (gen_random_uuid) é o segredo do URL.
 */

import { NextResponse } from "next/server";
import { insert, update } from "@/lib/supabase";
import { autorizadoMonitoria, eErro, erroBase } from "@/lib/guarda-api";

type LinkCriado = {
  id: number;
  token: string;
  ativo: boolean;
  criado_em: string;
};

export async function POST(req: Request) {
  const corpo = (await req.json().catch(() => ({}))) as { action?: string };
  const accao = String(corpo.action || "");
  if (!["criar", "desactivar"].includes(accao)) {
    return NextResponse.json({ ok: false, erro: "Acção desconhecida." }, { status: 400 });
  }

  const sessao = await autorizadoMonitoria("monitoria.painel", "mexer");
  if (eErro(sessao)) return sessao;

  try {
    /* Passo 1 das duas acções: o que estiver activo deixa de estar. */
    await update("monitoria_painel_links", "ativo=eq.true", {
      ativo: false,
      atualizado_em: new Date().toISOString()
    });

    if (accao === "criar") {
      /* O token nasce na BASE (default gen_random_uuid): o servidor
         nunca o inventa nem o deixa chegar vazio. */
      const criadas = await insert<LinkCriado>("monitoria_painel_links", {
        ativo: true,
        criado_por: sessao.utilizador.nome
      });
      const link = criadas[0];
      if (!link?.token) {
        return NextResponse.json(
          { ok: false, erro: "O link não se criou na base. Confere se o SQL da fase 4 correu." },
          { status: 500 }
        );
      }
      return NextResponse.json({
        ok: true,
        link: {
          ativo: true,
          token: link.token,
          criado_em: link.criado_em,
          criado_por: sessao.utilizador.nome
        }
      });
    }

    /* accao === "desactivar": fica tudo morto até se criar outro. */
    return NextResponse.json({
      ok: true,
      link: { ativo: false, token: null, criado_em: null, criado_por: null }
    });
  } catch (e) {
    return erroBase(e, `monitoria link POST ${accao}`);
  }
}
