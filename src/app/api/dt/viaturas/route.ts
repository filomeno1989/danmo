/**
 * /api/dt/viaturas - Viaturas ligeiras do Departamento Técnico.
 *
 * GET: todas (activas e inactivas, para a gestão e os selects do diário).
 *
 * POST: acções de escrita com permissão verificada no servidor:
 * - "criar": nova viatura (marca/modelo, matrícula, condutor habitual);
 * - "editar": grava os campos; a matrícula não pode duplicar outra;
 * - "desactivar" / "activar": a viatura sai dos selects e do painel
 *   sem perder o histórico do diário (modo auditoria).
 */

import { NextResponse, NextRequest } from "next/server";
import { insert, queryTudo, update } from "@/lib/supabase";
import { autorizadoEmAlguma, autorizadoDT, eErro, erroBase } from "@/lib/guarda-api";
import { matriculaDuplicada, problemaViatura, type Viatura } from "@/lib/dt";

const PAGINAS_DT = ["dt", "dt.diario", "dt.viaturas"];

export async function GET() {
  const auth = await autorizadoEmAlguma(PAGINAS_DT);
  if (eErro(auth)) return auth;
  try {
    const viaturas = await queryTudo<Viatura>(
      "dt_viaturas",
      "select=*&order=matricula.asc"
    );
    return NextResponse.json({ ok: true, viaturas });
  } catch (e) {
    return erroBase(e, "dt viaturas GET");
  }
}

type Corpo = {
  action?: string;
  id?: number;
  marca_modelo?: string;
  matricula?: string;
  condutor_habitual?: string | null;
};

export async function POST(req: NextRequest) {
  const corpo = (await req.json().catch(() => ({}))) as Corpo;
  const accao = String(corpo.action || "");

  if (!["criar", "editar", "desactivar", "activar"].includes(accao)) {
    return NextResponse.json({ ok: false, erro: "Acção desconhecida." }, { status: 400 });
  }
  const sessao = await autorizadoDT("dt.viaturas", "mexer");
  if (eErro(sessao)) return sessao;

  try {
    const todas = await queryTudo<Viatura>("dt_viaturas", "select=id,matricula");

    if (accao === "criar") {
      const marca = String(corpo.marca_modelo || "").trim().slice(0, 120);
      const matricula = String(corpo.matricula || "").trim().slice(0, 40);
      const problemas = problemaViatura({ marca_modelo: marca, matricula });
      if (problemas.length) {
        return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
      }
      if (matriculaDuplicada(todas, matricula)) {
        return NextResponse.json(
          { ok: false, erro: `A matrícula ${matricula} já está registada noutra viatura.` },
          { status: 409 }
        );
      }
      const criadas = await insert<Viatura>("dt_viaturas", {
        marca_modelo: marca,
        matricula,
        condutor_habitual: corpo.condutor_habitual
          ? String(corpo.condutor_habitual).trim().slice(0, 120)
          : null
      });
      return NextResponse.json({ ok: true, viatura: criadas[0] || null });
    }

    const id = Number(corpo.id);
    if (!id) {
      return NextResponse.json({ ok: false, erro: "Viatura em falta." }, { status: 400 });
    }

    if (accao === "editar") {
      const marca = String(corpo.marca_modelo || "").trim().slice(0, 120);
      const matricula = String(corpo.matricula || "").trim().slice(0, 40);
      const problemas = problemaViatura({ marca_modelo: marca, matricula });
      if (problemas.length) {
        return NextResponse.json({ ok: false, erro: problemas.join(" ") }, { status: 400 });
      }
      if (matriculaDuplicada(todas, matricula, id)) {
        return NextResponse.json(
          { ok: false, erro: `A matrícula ${matricula} já está registada noutra viatura.` },
          { status: 409 }
        );
      }
      const editadas = await update<Viatura>(`dt_viaturas`, `id=eq.${id}`, {
        marca_modelo: marca,
        matricula,
        condutor_habitual: corpo.condutor_habitual
          ? String(corpo.condutor_habitual).trim().slice(0, 120)
          : null,
        atualizado_em: new Date().toISOString()
      });
      return NextResponse.json({ ok: true, viatura: editadas[0] || null });
    }

    /* desactivar / activar: o histórico do diário fica intacto. */
    const viradas = await update<Viatura>("dt_viaturas", `id=eq.${id}`, {
      active: accao === "activar",
      atualizado_em: new Date().toISOString()
    });
    return NextResponse.json({ ok: true, viatura: viradas[0] || null });
  } catch (e) {
    return erroBase(e, `dt viaturas POST ${accao}`);
  }
}
