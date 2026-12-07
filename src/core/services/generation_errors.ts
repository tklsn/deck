// Traduz o erro de uma tentativa de geração em "o que houve" + "próximo passo",
// no idioma da interface. Os erros HTTP vêm do SDK da OpenAI, que existe em duas
// versões no projeto (a do deck e a do generation-core): por isso a checagem é
// pelo campo `status`, não por `instanceof`.
import {
  EmptyResponseError,
  IncompleteResponseError,
  MissingModelError,
  ModelRefusalError,
  ResponseTruncatedError,
} from "@tklsn/generation-core";
import type { GenerationErrorInfo } from "../domain/GenerationErrorInfo";

const TRY_AGAIN = "Tente novamente ou troque o modelo.";
const SWITCH = "Troque o provedor ou o modelo nas configurações do projeto.";

function httpStatus(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function describeGenerationError(error: unknown): GenerationErrorInfo {
  if (error instanceof MissingModelError) {
    return { title: "Nenhum modelo escolhido.", next: "Escolha um modelo nas configurações do projeto." };
  }
  if (error instanceof ModelRefusalError) {
    return { title: "O modelo recusou a tarefa.", next: "Reformule a ideia do projeto ou troque o modelo." };
  }
  if (error instanceof ResponseTruncatedError) {
    return { title: "A resposta do modelo foi cortada no limite de tamanho.", next: "Use um modelo com mais contexto." };
  }
  if (error instanceof IncompleteResponseError) {
    const reason = error.reason ? ` (${error.reason})` : "";
    return { title: `O modelo devolveu uma resposta incompleta${reason}.`, next: TRY_AGAIN };
  }
  if (error instanceof EmptyResponseError) {
    return { title: "O modelo devolveu uma resposta vazia.", next: TRY_AGAIN };
  }

  const status = httpStatus(error);
  const message = messageOf(error);
  if (status === 401 || status === 403) {
    return { title: "O provedor recusou a chave de API.", next: "Confira a chave em Configurações." };
  }
  if (status === 404) {
    return { title: "O provedor não encontrou o modelo.", next: SWITCH };
  }
  if (status === 402 || status === 429) {
    return {
      title: "O provedor limitou as requisições ou o saldo acabou.",
      next: "Espere um pouco e tente novamente, ou troque o provedor.",
    };
  }
  if (status === 400 && /response_format|json_schema|tool/i.test(message)) {
    return { title: "O modelo não aceita saída estruturada.", next: SWITCH };
  }
  if (status !== undefined && status >= 500) {
    return { title: "O provedor está com instabilidade.", next: "Tente novamente em alguns minutos." };
  }
  if (/connection error|fetch failed|ECONNREFUSED|network/i.test(message)) {
    return {
      title: "Não foi possível conectar ao provedor.",
      next: "Confira a internet ou, se o modelo roda na sua máquina, se o servidor está aberto.",
    };
  }
  return { title: message || "Erro desconhecido.", next: SWITCH };
}
