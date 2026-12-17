/**
 * /api/monitoria/pessoal-cdm - O cadastre do pessoal da Cornelder.
 *
 * GET: a lista inteira (a página Pessoal CdM).
 *
 * POST: acções de escrita atrás do guard por página ("mexer"/"apagar"
 * na página monitoria.pessoal):
 * - add / edit: criar e corrigir uma linha (nome e cargo obrigatórios;
 *   a caracha não se repete entre pessoas activas - é o CÓDIGO que a
 *   pessoa usa para se registar no portal);
 * - arquivar / activar: o soft da casa (sai das sugestões e do registo
 *   sem perder o histórico);
 * - apagar: só com a marca "Apagar" da matriz.
 *
 * Esta base serve o MCSQ (o diário de pessoal sugere os nomes com a
 * empresa "Cornelder" e a caracha postas sozinhas) e o LOGIN (o
 * auto-registo aceita a caracha do pessoal activo: a conta nasce com
 * o nome e o cargo da base, nível "pendente" até a administração dar
 * os acessos - ver sql/fase-monitoria-pessoal-cdm.sql).
 */

import { NextResponse, NextRequest } from "next/server";
import { del, insert, queryTudo, update } from "@/lib/supabase";
import { autorizado, autorizadoMonitoria, eErro, erroBase } from "@/lib/guarda-api";
import {
  problemaPessoalCdM,
  type PessoalCdM
} from "@/lib/monitoria";

/** Texto do corpo: trim + limite, vazio vira null. */
function texto(v: unknown, limite = 120): string | null {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, limite) : null;
}

type Corpo = {
  action?: string;
  id?: number;
  nome?: string;
  cargo?: string;
  caracha?: string;
  area?: string;
  contacto?: string;
};

/** A caracha, normalizada para comparar (caixa e espaços de fora). */
function chaveCaracha(v: string | null | undefined): string {
  return String(v || "").trim().toUpperCase();
}

export async function GET() {
  const auth = await autorizado("monitoria.pessoal", "ver");
  if (eErro(auth)) return auth;

  try {
    const pessoal = await queryTudo<PessoalCdM>("cdm_pessoal", "select=*&order=nome.asc");
    return NextResponse.json({ ok: true, pessoal });
  } catch (e) {
    return erroBase(e, "monitoria pessoal-cdm GET");
  }
}

export async function POST(req: NextRequest) {
  const corpo = (await req.json().catch(() => ({}))) as Corpo;
  const accao = String(corpo.action || "");

  const ACCOES = ["add", "edit", "arquivar", "activar", "apagar"];
  if (!ACCOES.includes(accao)) {
    return NextResponse.json({ ok: false, erro: "Acção desconhecida." }, { status: 400 });
  }

  const sessao = await autorizadoMonitoria("monitoria.pessoal", accao === "apagar" ? "apagar" : "mexer");
  if (eErro(sessao)) return sessao;

  try {
    if (accao === "add" || accao === "edit") {
      const dados = {
        nome: texto(corpo.nome) || "",
        cargo: texto(corpo.cargo) || "",
        caracha: texto(corpo.caracha),
        area: texto(corpo.area),
        contacto: texto(corpo.contacto)
      };
      const problemas = problemaPessoalCdM(dados);
      if (problemas.length) {
        return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
      }

      /* A caracha é o código de registo: não se repete entre activos. */
      const vCaracha = chaveCaracha(dados.caracha);
      if (vCaracha) {
        const activos = await queryTudo<PessoalCdM>("cdm_pessoal", "select=*&active=eq.true");
        const batida = activos.find(
          (p) => chaveCaracha(p.caracha) === vCaracha && p.id !== Number(corpo.id)
        );
        if (batida) {
          return NextResponse.json(
            {
              ok: false,
              erro: `A caracha ${dados.caracha} já está em ${batida.nome}: cada pessoa activa tem a sua.`
            },
            { status: 409 }
          );
        }
      }

      if (accao === "add") {
        await insert<PessoalCdM>("cdm_pessoal", dados);
        return NextResponse.json({ ok: true, mensagem: `${dados.nome} entrou no cadastre do pessoal da CdM.` });
      }
      const id = Number(corpo.id);
      if (!Number.isInteger(id) || id <= 0) {
        return NextResponse.json({ ok: false, erro: "Linha em falta." }, { status: 400 });
      }
      await update<PessoalCdM>("cdm_pessoal", `id=eq.${id}`, {
        ...dados,
        atualizado_em: new Date().toISOString()
      });
      return NextResponse.json({ ok: true, mensagem: "Linha corrigida." });
    }

    const id = Number(corpo.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ ok: false, erro: "Linha em falta." }, { status: 400 });
    }
    if (accao === "arquivar" || accao === "activar") {
      await update<PessoalCdM>("cdm_pessoal", `id=eq.${id}`, {
        active: accao === "activar",
        atualizado_em: new Date().toISOString()
      });
      return NextResponse.json({
        ok: true,
        mensagem: accao === "arquivar" ? "Pessoa arquivada (sai das sugestões e do registo)." : "Pessoa reactivada."
      });
    }
    await del("cdm_pessoal", `id=eq.${id}`);
    return NextResponse.json({ ok: true, mensagem: "Pessoa apagada do cadastre." });
  } catch (e) {
    return erroBase(e, `monitoria pessoal-cdm ${accao}`);
  }
}
