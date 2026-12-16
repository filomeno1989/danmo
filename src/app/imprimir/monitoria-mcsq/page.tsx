/**
 * /imprimir/monitoria-mcsq?ordem_id=N
 *
 * A folha fiel do formulário MCSQ da Cornelder (modelo "Service
 * Annual Spreader"), já com o cabeçalho, as linhas da descrição, os
 * diários de pessoal e de materiais e a tabela das avarias escritos,
 * com as linhas vazias do papel para assinar e arquivar igual ao
 * original. Wrapper de SERVIDOR (sessão + permissão), igual aos
 * outros papéis.
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { McsqImprimir } from "./mcsq-imprimir";

export const metadata = { title: "Monitoria CdM - Folha MCSQ" };

export default async function PaginaImprimirMcsq({
  searchParams
}: {
  searchParams: Promise<{ ordem_id?: string }>;
}) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "monitoria.ordens", "ver") && !pode(sessao, "monitoria", "ver")) {
    redirect("/");
  }

  const { ordem_id } = await searchParams;
  const idLimpo = Number(ordem_id);
  return <McsqImprimir ordemId={Number.isInteger(idLimpo) && idLimpo > 0 ? idLimpo : 0} />;
}
