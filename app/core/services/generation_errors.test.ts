import {
  EmptyResponseError,
  IncompleteResponseError,
  MissingModelError,
  ModelRefusalError,
  ResponseTruncatedError,
} from "@tklsn/generation-core";
import { describe, expect, it } from "vitest";
import { describeGenerationError } from "./generation_errors";

const http = (status: number, message = `${status} erro`) => Object.assign(new Error(message), { status });

describe("describeGenerationError", () => {
  it.each([
    ["sem modelo", new MissingModelError(), "Nenhum modelo escolhido."],
    ["recusa", new ModelRefusalError("não posso"), "O modelo recusou a tarefa."],
    ["cortada", new ResponseTruncatedError(), "A resposta do modelo foi cortada no limite de tamanho."],
    ["vazia", new EmptyResponseError(), "O modelo devolveu uma resposta vazia."],
    ["chave", http(401), "O provedor recusou a chave de API."],
    ["proibido", http(403), "O provedor recusou a chave de API."],
    ["modelo", http(404), "O provedor não encontrou o modelo."],
    ["limite", http(429), "O provedor limitou as requisições ou o saldo acabou."],
    ["tempo esgotado", new DOMException("signal timed out", "TimeoutError"), "O modelo demorou demais para responder."],
    [
      "stream parado",
      new Error("O modelo parou de responder no meio do stream."),
      "O modelo demorou demais para responder.",
    ],
    [
      "saída estruturada",
      http(400, "400 response_format json_schema is not supported"),
      "O modelo não aceita saída estruturada.",
    ],
    ["instável", http(503), "O provedor está com instabilidade."],
    ["sem conexão", new Error("Connection error."), "Não foi possível conectar ao provedor."],
  ])("%s", (_, error, title) => {
    const info = describeGenerationError(error);
    expect(info.title).toBe(title);
    expect(info.next).toBeTruthy();
  });

  it("resposta incompleta mostra o que faltou", () => {
    expect(describeGenerationError(new IncompleteResponseError("JSON inválido")).title).toBe(
      "O modelo devolveu uma resposta incompleta (JSON inválido).",
    );
  });

  it("erro desconhecido mantém a mensagem original", () => {
    expect(describeGenerationError(new Error("algo estranho")).title).toBe("algo estranho");
    expect(describeGenerationError("texto").title).toBe("texto");
  });
});
