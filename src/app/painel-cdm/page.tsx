/**
 * PAINEL PÚBLICO da CdM - /painel-cdm?token=... (fase 4).
 *
 * FORA do portal: esta rota não leva o menu nem pede login. Quem tem
 * o link da Danmo abre e lê, em tempo real, o quadro dos 6 estados e
 * os números das obras - e NADA mais: sem decisão, sem edição, sem
 * entrar nas ordens. Sem token (ou token morto) mostra o cartaz a
 * dizer para pedir um link novo à Danmo.
 */

import { PainelPublicoClient } from "./painel-cdm-client";

export const metadata = {
  title: "Transparência das obras | Danmo - Cornelder"
};

export default async function PaginaPainelPublico({
  searchParams
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <PainelPublicoClient token={String(token || "").trim()} />;
}
