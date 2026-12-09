/**
 * Departamento Técnico - Diário de Bordo (a folha do papel, viva).
 *
 * Servidor: sessão + permissão "ver" na página dt.diario.
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { SemAcesso } from "@/components/sem-acesso";
import { DiarioClient } from "./diario-client";

export const metadata = { title: "DT - Diário de Bordo | Portal Danmo" };

export default async function PaginaDiario() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "dt.diario", "ver")) return <SemAcesso pagina="dt.diario" />;

  return (
    <DiarioClient
      podeMexer={pode(sessao, "dt.diario", "mexer")}
      podeApagar={pode(sessao, "dt.diario", "apagar")}
    />
  );
}
