/**
 * /api/portal/epocas-festivas - Gestão das Épocas Festivas do portal.
 *
 * GET: lista completa das épocas (página Definições > Épocas Festivas).
 * Pela função "epocas_festivas_lista" (segura, definida no SQL da
 * Fase 13). Sem SQL colado ou base indisponível: devolve lista vazia
 * e um aviso claro para a administração saber que falta colar o SQL.
 *
 * POST: gestão (só administração, com cookie de sessão + chave de
 * administração, igual às outras acções sensíveis):
 * - action "guardar": { id?, nome, mensagem, tema, inicio, fim,
 *   ativa, forcar, chave } - cria (id vazio) ou edita uma época;
 * - action "apagar": { id, chave }.
 *
 * As datas viajam no formato MES-DIA ("12-25") e o servidor SQL
 * valida tudo outra vez (sessão, chave, tema, datas).
 */

import { NextRequest, NextResponse } from "next/server";
import { rpc, modoEstrutura } from "@/lib/supabase";
import { obterSessao } from "@/lib/auth";
import {
  lerEpocasFestivas,
  mesDiaValido,
  TEMAS_VALIDOS,
  type TemaEpoca,
  type EpocaFestiva
} from "@/lib/epocas-festivas";

export async function GET() {
  const cabecalhos = { "Cache-Control": "no-store" };

  // Sessão obrigatória: a lista só interessa dentro do portal.
  const sessao = await obterSessao();
  if (!sessao) {
    return NextResponse.json(
      { ok: false, erro: "Sessão expirada. Entra de novo." },
      { status: 401, headers: cabecalhos }
    );
  }

  if (modoEstrutura()) {
    const lista = await lerEpocasFestivas();
    return NextResponse.json(
      { ok: true, epocas: lista, estrutura: true },
      { headers: cabecalhos }
    );
  }

  try {
    const lista = await lerEpocasFestivas();
    return NextResponse.json({ ok: true, epocas: lista }, { headers: cabecalhos });
  } catch {
    // A função não está na base (SQL da Fase 13 ainda não colado):
    // a página mostra o aviso em vez de erro bruto.
    return NextResponse.json(
      {
        ok: false,
        epocas: [] as EpocaFestiva[],
        erro: "O SQL da Fase 13 (Épocas Festivas) ainda não foi colado na base de dados.",
        sql_falta: true
      },
      { headers: cabecalhos }
    );
  }
}

export async function POST(req: NextRequest) {
  // Só administração, com sessão válida (cookie httpOnly)
  const sessao = await obterSessao();
  if (!sessao) {
    return NextResponse.json(
      { ok: false, erro: "Sessão expirada. Entra de novo." },
      { status: 401 }
    );
  }
  if (sessao.utilizador.nivel !== "admin") {
    return NextResponse.json(
      { ok: false, erro: "Só a administração pode gerir as Épocas Festivas." },
      { status: 403 }
    );
  }

  let corpo: {
    action?: string;
    id?: string;
    nome?: string;
    mensagem?: string;
    tema?: string;
    inicio?: string;
    fim?: string;
    ativa?: boolean;
    forcar?: boolean;
    chave?: string;
  };
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ ok: false, erro: "Pedido inválido." }, { status: 400 });
  }

  if (!corpo.chave) {
    return NextResponse.json(
      { ok: false, erro: "Falta a chave de administração." },
      { status: 400 }
    );
  }

  if (modoEstrutura()) {
    return NextResponse.json({ ok: true, estrutura: true });
  }

  try {
    if (corpo.action === "guardar") {
      const tema = corpo.tema as TemaEpoca;
      if (!TEMAS_VALIDOS.includes(tema)) {
        return NextResponse.json(
          { ok: false, erro: "Escolhe um tema da lista." },
          { status: 400 }
        );
      }
      if (!mesDiaValido(corpo.inicio) || !mesDiaValido(corpo.fim)) {
        return NextResponse.json(
          { ok: false, erro: "Datas inválidas: escolhe o dia e o mês do início e do fim." },
          { status: 400 }
        );
      }

      const r = await rpc<{ ok: boolean; id: string }>("epoca_festiva_guardar", {
        p_token: sessao.token_sessao,
        p_chave: String(corpo.chave),
        p_id: String(corpo.id || ""),
        p_nome: String(corpo.nome || ""),
        p_mensagem: String(corpo.mensagem || ""),
        p_tema: tema,
        p_inicio: String(corpo.inicio),
        p_fim: String(corpo.fim),
        p_ativa: corpo.ativa === true,
        p_forcar: corpo.forcar === true
      });
      return NextResponse.json({ ok: true, id: r?.id || "" });
    }

    if (corpo.action === "apagar") {
      const id = String(corpo.id || "");
      if (!id) {
        return NextResponse.json(
          { ok: false, erro: "Época inválida." },
          { status: 400 }
        );
      }
      await rpc("epoca_festiva_apagar", {
        p_token: sessao.token_sessao,
        p_chave: String(corpo.chave),
        p_id: id
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, erro: "Acção desconhecida." }, { status: 400 });
  } catch (e) {
    const err = e as Error & { status?: number };
    if (err.status === 404) {
      return NextResponse.json(
        { ok: false, erro: "As funções ainda não estão na base (cola o SQL da Fase 13 - Épocas Festivas)." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { ok: false, erro: err.message || "Não foi possível gravar." },
      { status: err.status || 500 }
    );
  }
}
