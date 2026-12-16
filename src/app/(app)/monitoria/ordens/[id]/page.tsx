/**
 * Monitoria CdM - O formulário MCSQ de uma ordem (detalhe).
 *
 * Servidor: sessão + permissão "ver" (monitoria.ordens). As acções
 * de escrever são verificadas de novo na API em cada pedido.
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { SemAcesso } from "@/components/sem-acesso";
import { McsqClient } from "./mcsq-client";

export const metadata = { title: "Monitoria CdM - MCSQ | Portal Danmo" };

export default async function PaginaMcsq({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "monitoria.ordens", "ver")) {
    return <SemAcesso pagina="monitoria.ordens" />;
  }

  const { id } = await params;
  const ordemId = Number(id);
  if (!Number.isInteger(ordemId) || ordemId <= 0) redirect("/monitoria/ordens");

  return <McsqClient ordemId={ordemId} podeMexer={pode(sessao, "monitoria.ordens", "mexer")} />;
}
