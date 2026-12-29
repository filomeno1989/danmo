"use client";

/**
 * FaixaFestiva - o ambiente festivo visível em TODAS as páginas do
 * portal (pedido do Filomeno, 12/2026).
 *
 * Recebe do layout (servidor) as épocas EM VIGOR hoje e desenha:
 * 1. A FAIXA de boas-vindas no topo do conteúdo - uma por época, com o
 *    fundo do tema (Natal, Ano Novo, feriado nacional, Beira, festa),
 *    o emoji do tema e a mensagem que a administração escreveu. Para
 *    quem é admin, um atalho discreto "Gerir" abre a página de gestão
 *    (Definições > Épocas Festivas).
 * 2. A DECORAÇÃO suave: partículas do tema a cair por cima do portal,
 *    sempre pointer-events-none (nada é clicável aí) e desligadas para
 *    quem pediu menos movimento ao sistema (prefers-reduced-motion).
 *
 * Não guarda estado e não fala com a base: o servidor já decidiu o que
 * está em vigor (lerEpocasEmVigor, fuso de Maputo). Desligar a época na
 * página de gestão basta para tudo desaparecer na navegação seguinte.
 */

import Link from "next/link";
import { Settings2 } from "lucide-react";
import {
  TEMAS_EPOCA,
  TEMA_PADRAO,
  type EpocaFestiva
} from "@/lib/epocas-festivas";

const MAX_PARTICULAS = 14;

export function FaixaFestiva({
  epocas,
  eAdmin
}: {
  epocas: EpocaFestiva[];
  eAdmin: boolean;
}) {
  if (!epocas || epocas.length === 0) return null;

  // Partículas: mescla os temas das épocas em vigor, sem repetir e sem
  // exagerar na quantidade. Posições/tempos calculados pelo INDICE
  // (nunca aleatórios): o desenho no servidor e no navegador é igual.
  const escolhidas: string[] = [];
  for (const ep of epocas) {
    const t = TEMAS_EPOCA[ep.tema] || TEMAS_EPOCA[TEMA_PADRAO];
    for (const p of t.particulas) {
      if (!escolhidas.includes(p)) escolhidas.push(p);
      if (escolhidas.length >= MAX_PARTICULAS) break;
    }
    if (escolhidas.length >= MAX_PARTICULAS) break;
  }

  return (
    <>
      <div aria-hidden className="decoracao-festiva" data-test="decoracao-festiva">
        {escolhidas.map((s, i) => (
          <span
            key={`${s}-${i}`}
            style={{
              left: `${((i * 41 + 7) % 94) + 1}%`,
              animationDelay: `${((i * 1.9) % 16).toFixed(1)}s`,
              animationDuration: `${(12 + (i % 5) * 2.4).toFixed(1)}s`,
              fontSize: `${17 + (i % 4) * 5}px`
            }}
          >
            {s}
          </span>
        ))}
      </div>

      <div className="space-y-2.5" data-test="faixa-festiva">
        {epocas.map((ep) => {
          const t = TEMAS_EPOCA[ep.tema] || TEMAS_EPOCA[TEMA_PADRAO];
          const texto =
            ep.mensagem && ep.mensagem.trim() ? ep.mensagem.trim() : ep.nome;
          return (
            <div
              key={ep.id}
              data-test="faixa-festiva-item"
              className="relative flex flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden rounded-xl border border-white/25 px-4 py-2.5 text-sm font-semibold text-white shadow-sm"
              style={{ background: t.fundo }}
            >
              <span aria-hidden className="text-lg leading-none">
                {t.emoji}
              </span>
              <span className="min-w-0 flex-1">{texto}</span>
              {eAdmin && (
                <Link
                  href="/admin/epocas-festivas"
                  title="Gerir as Épocas Festivas (Definições)"
                  className="flex shrink-0 items-center gap-1 rounded-md bg-white/15 px-2 py-1 text-[0.72rem] font-medium text-white/90 transition-colors hover:bg-white/30 hover:text-white"
                >
                  <Settings2 className="size-3.5" aria-hidden />
                  Gerir
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
