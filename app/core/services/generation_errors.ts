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
import { t } from "@/lib/i18n";
import type { GenerationErrorInfo } from "../domain/GenerationErrorInfo";

function httpStatus(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function describeGenerationError(error: unknown): GenerationErrorInfo {
  if (error instanceof MissingModelError) {
    return { title: t("errorMissingModel"), next: t("errorChooseModel") };
  }
  if (error instanceof ModelRefusalError) {
    return { title: t("errorRefusal"), next: t("errorRefusalNext") };
  }
  if (error instanceof ResponseTruncatedError) {
    return { title: t("errorTruncated"), next: t("errorTruncatedNext") };
  }
  if (error instanceof IncompleteResponseError) {
    const reason = error.reason ? ` (${error.reason})` : "";
    return { title: t("errorIncomplete", { reason }), next: t("errorRetry") };
  }
  if (error instanceof EmptyResponseError) {
    return { title: t("errorEmpty"), next: t("errorRetry") };
  }

  const status = httpStatus(error);
  const message = messageOf(error);
  if (status === 401 || status === 403) {
    return { title: t("errorKey"), next: t("errorKeyNext") };
  }
  if (status === 404) {
    return { title: t("errorModelNotFound"), next: t("errorSwitch") };
  }
  if (status === 402 || status === 429) {
    return {
      title: t("errorRateLimit"),
      next: t("errorRateLimitNext"),
    };
  }
  if (status === 400 && /response_format|json_schema|tool/i.test(message)) {
    return { title: t("errorStructured"), next: t("errorSwitch") };
  }
  if (status !== undefined && status >= 500) {
    return { title: t("errorUnavailable"), next: t("errorUnavailableNext") };
  }
  // "parou de responder" é o timeout do pacote no meio do stream, com mensagem em português.
  if (/timed out|timeout|parou de responder/i.test(message)) {
    return { title: t("errorTimeout"), next: t("errorTimeoutNext") };
  }
  if (/connection error|fetch failed|ECONNREFUSED|network/i.test(message)) {
    return {
      title: t("errorOffline"),
      next: t("errorOfflineNext"),
    };
  }
  return { title: message || t("errorUnknown"), next: t("errorSwitch") };
}
