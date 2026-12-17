/**
 * Monitoria CdM - Painel (Transparência) (fase 4).
 *
 * Servidor: sessão + permissão "ver" na página monitoria.painel. Os
 * números agregam-se todos na API; aqui só se montam os cartões. A
 * mesma leitura, com os mesmos números, abre-se à gerência da CdM
 * pelo link público /painel-cdm (sem login, só de leitura).
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { SemAcesso } from "@/components/sem-acesso";
import { PainelMonitoriaClient } from "./painel-client";

export const metadata = { title: "Monitoria CdM - Painel (Transparência) | Portal Danmo" };

export default async function PaginaMonitoriaPainel() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "monitoria.painel", "ver")) {
    return <SemAcesso pagina="monitoria.painel" />;
  }

  return <PainelMonitoriaClient />;
}
