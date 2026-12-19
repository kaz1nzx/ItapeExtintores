import test from "node:test";
import assert from "node:assert/strict";
import { safeNext, signupError, signupProblem, signupSchema } from "../src/lib/signup";
import { formatCnpj, formatDocument, validCnpj, validCpf, validDocument } from "../src/lib/document";
import { dueLabel, localMoment, trialEnding, trialLabel, trialOver } from "../src/lib/subscription";
import { readForm } from "../src/lib/http";
import { TUTORIAL } from "../src/lib/tutorial";

const signup = {
  email: "Dona@Loja.com.br",
  password: "senha-segura",
  company: {
    name: " Fogo Zero ", suffix: "Ltda", cnpj: "11222333000181", address: "Rua A, 10",
    city: "São Paulo / SP", email: "", contact: "Ana", phone: "(11) 98888-7777",
  },
};
const failure = (over: object) => {
  const result = signupSchema.safeParse({ ...signup, ...over });
  return result.success ? null : signupProblem(result.error);
};

test("CNPJ: numérico e alfanumérico, com ou sem pontuação", () => {
  assert.ok(validCnpj("11.222.333/0001-81"));
  assert.ok(validCnpj("11222333000181"));
  // Exemplo da Receita Federal para o formato com letras.
  assert.ok(validCnpj("12.ABC.345/01DE-35"));
  assert.ok(validCnpj("12abc34501de35"));
  assert.ok(!validCnpj("12.ABC.345/01DE-36"));
  assert.ok(!validCnpj("11.222.333/0001-80"));
  assert.ok(!validCnpj("00000000000000"));
  assert.ok(!validCnpj("1122233300018"));
  assert.ok(!validCnpj(""));
  assert.equal(formatCnpj("12abc34501de35"), "12.ABC.345/01DE-35");
});

test("cadastro aceita os dados da empresa e padroniza e-mail e CNPJ", () => {
  const parsed = signupSchema.parse(signup);
  assert.equal(parsed.email, "dona@loja.com.br");
  assert.equal(parsed.company.name, "Fogo Zero");
  assert.equal(parsed.company.cnpj, "11.222.333/0001-81");
});

test("cadastro incompleto explica em português o que falta", () => {
  const company = (over: object) => ({ company: { ...signup.company, ...over } });
  assert.match(failure({ email: "x" })!, /e-mail de acesso/);
  assert.match(failure({ password: "curta" })!, /pelo menos 8/);
  assert.match(failure(company({ name: "  " }))!, /nome da empresa/);
  assert.match(failure(company({ cnpj: "123" }))!, /CNPJ válido/);
  assert.match(failure(company({ contact: "" }))!, /responsável/);
  assert.match(failure(company({ address: "" }))!, /endereço/);
  assert.match(failure(company({ city: "" }))!, /cidade/);
  assert.match(failure(company({ phone: "1234" }))!, /telefone/);
  assert.match(failure(company({ phone: "" }))!, /telefone/);
  assert.match(failure(company({ email: "x" }))!, /e-mail da empresa/);
  assert.equal(failure(company({ suffix: "" })), null);
});

test("link do e-mail só leva a páginas do próprio site", () => {
  assert.equal(safeNext("/nova-senha"), "/nova-senha");
  for (const next of [null, "", "/app", "https://golpe.example", "//golpe.example", "/admin"])
    assert.equal(safeNext(next), "/app");
});

test("erros do cadastro viram orientação, nunca o código técnico", () => {
  assert.match(signupError({ code: "user_already_exists" }), /já tem uma conta/);
  assert.match(signupError({ status: 429 }), /Aguarde/);
  assert.match(signupError({ code: "unexpected_failure", status: 500 }), /Não foi possível criar a conta/);
});

test("fim do teste no fuso de São Paulo", () => {
  // 23:30 de 22/12 em São Paulo já é dia 23 em UTC.
  const end = "2026-12-23T02:30:00+00:00";
  assert.equal(localMoment(end), "22/12/2026 às 23:30");
  assert.equal(trialLabel(end, "2026-12-19"), "termina em 3 dias");
  assert.equal(trialLabel(end, "2026-12-21"), "termina amanhã às 23:30");
  assert.equal(trialLabel(end, "2026-12-22"), "termina hoje às 23:30");
  assert.ok(!trialOver(end, Date.parse("2026-12-23T02:29:59Z")));
  assert.ok(trialOver(end, Date.parse(end)));
});

test("formulário público recusa outra origem, corpo grande e JSON inválido", async () => {
  process.env.APP_ORIGIN = "https://loja.example";
  const send = (body: string, origin = "https://loja.example") =>
    readForm(new Request("https://loja.example/api", { method: "POST", headers: { origin }, body }), 100);
  const status = async (p: ReturnType<typeof send>) => {
    const r = await p;
    return "failure" in r ? r.failure.status : 200;
  };
  assert.equal(await status(send('{"a":1}')), 200);
  assert.equal(await status(send('{"a":1}', "https://golpe.example")), 403);
  assert.equal(await status(send("x".repeat(101))), 413);
  assert.equal(await status(send("{")), 400);
});

test("CPF: dígitos verificadores, repetidos e formato pelo tamanho", () => {
  assert.ok(validCpf("529.982.247-25"));
  assert.ok(!validCpf("529.982.247-24"));
  assert.ok(!validCpf("11111111111"));
  assert.ok(validDocument("11222333000181"));
  assert.equal(formatDocument("52998224725"), "529.982.247-25");
  assert.equal(formatDocument("11222333000181"), "11.222.333/0001-81");
  assert.equal(formatDocument(""), "");
});

test("aviso do teste: só na véspera e no último dia, pelo horário de Brasília", () => {
  // 01:00 UTC do dia 28 ainda é dia 27 em São Paulo.
  const ends = "2026-09-28T01:00:00Z";
  assert.equal(trialEnding(ends, "2026-09-24"), false);
  assert.equal(trialEnding(ends, "2026-09-25"), false);
  assert.equal(trialEnding(ends, "2026-09-26"), true);
  assert.equal(trialEnding(ends, "2026-09-27"), true);
});

test("vencimento da assinatura: teste, plano, vencido e sem data", () => {
  const plan = { status: "active" as const, paidUntil: "2026-12-22", monthlyFee: 9900 };
  assert.equal(dueLabel(plan, "2026-12-22"), "Vence em 22/12/2026");
  assert.equal(dueLabel(plan, "2026-12-23"), "Venceu em 22/12/2026");
  assert.equal(dueLabel({ ...plan, paidUntil: null }, "2026-12-22"), null);
  // 01:00 UTC do dia 28 ainda é dia 27 em São Paulo.
  const trial = { ...plan, status: "trial" as const, paidUntil: null, trialEndsAt: "2026-09-28T01:00:00Z" };
  assert.equal(dueLabel(trial, "2026-09-25"), "Vence em 27/09/2026");
});

test("tutorial passa por todas as telas do menu e começa e termina na Visão geral", () => {
  const menu = ["overview", "customers", "orders", "stock", "movements", "validity", "finance", "reports", "quotations", "settings"];
  assert.deepEqual([...new Set(TUTORIAL.map((s) => s.page))].sort(), [...menu].sort());
  assert.equal(TUTORIAL[0].page, "overview");
  assert.equal(TUTORIAL.at(-1)!.page, "overview");
  assert.equal(new Set(TUTORIAL.map((s) => s.title)).size, TUTORIAL.length);
});
