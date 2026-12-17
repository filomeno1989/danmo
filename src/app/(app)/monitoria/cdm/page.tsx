/**
 * Monitoria CdM - Aprovações (o visor das contas da CdM).
 *
 * Servidor: sessão + permissão "ver" na página monitoria.cdm - é a
 * ÚNICA página que as contas da CdM levam na matriz. As acções de
 * escrever (aprovar/rejeitar o MCSQ) verificam-se de novo na API em
 * cada pedido.
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { SemAcesso } from "@/components/sem-acesso";
import { CdmClient } from "./cdm-client";

export const metadata = { title: "Monitoria CdM - Aprovações | Portal Danmo" };

export default async function PaginaMonitoriaCdm() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "monitoria.cdm", "ver")) {
    return <SemAcesso pagina="monitoria.cdm" />;
  }

  return <CdmClient />;
}
