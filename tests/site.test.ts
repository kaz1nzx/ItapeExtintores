import assert from "node:assert/strict";
import test from "node:test";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { publicPage, siteUrl } from "../src/lib/site";

test("Google: endereços públicos usam a origem configurada", () => {
  const before = process.env.APP_ORIGIN;
  process.env.APP_ORIGIN = "https://loja.example/";
  try {
    assert.equal(siteUrl(), "https://loja.example");
    assert.equal(robots().sitemap, "https://loja.example/sitemap.xml");
    const urls = sitemap().map((p) => p.url);
    assert.ok(urls.includes("https://loja.example") && urls.includes("https://loja.example/assinatura"));
    // O sistema, o painel e a demonstração ficam fora.
    assert.ok(!urls.some((u) => /\/(app|admin|demo|nova-senha)/.test(u)));
    assert.deepEqual(publicPage("/termos", "T", "D").robots, { index: true, follow: true });
    process.env.APP_ORIGIN = "errado";
    assert.equal(siteUrl(), "http://127.0.0.1:3000");
  } finally {
    if (before === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = before;
  }
});
