/**
 * Monitoria CdM - raiz do módulo (vai para as Ordens).
 *
 * Servidor: sessão + permissão de ver no módulo ou na página de Ordens.
 */

import { redirect } from "next/navigation";
import { obterSessao, podeVerAlgum } from "@/lib/auth";
import { SemAcesso } from "@/components/sem-acesso";

export const metadata = { title: "Monitoria CdM | Portal Danmo" };

export default async function PaginaMonitoria() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!podeVerAlgum(sessao, ["monitoria", "monitoria.ordens"])) {
    return <SemAcesso pagina="monitoria" />;
  }

  redirect("/monitoria/ordens");
}
