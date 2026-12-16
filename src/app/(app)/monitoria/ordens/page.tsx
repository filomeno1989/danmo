/**
 * Monitoria CdM - Ordens (o registo vivo das ordens de serviço da CdM).
 *
 * Servidor: sessão + permissão "ver" na página monitoria.ordens.
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { SemAcesso } from "@/components/sem-acesso";
import { OrdensClient } from "./ordens-client";

export const metadata = { title: "Monitoria CdM - Ordens | Portal Danmo" };

export default async function PaginaMonitoriaOrdens() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "monitoria.ordens", "ver")) {
    return <SemAcesso pagina="monitoria.ordens" />;
  }

  return (
    <OrdensClient
      podeMexer={pode(sessao, "monitoria.ordens", "mexer")}
      podeApagar={pode(sessao, "monitoria.ordens", "apagar")}
    />
  );
}
