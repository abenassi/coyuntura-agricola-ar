import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { conClientId, urlsDeVuelta } from "../scripts/config-cliente";

const config = readFileSync("src/config.ts", "utf8");

test("el client_id nuevo reemplaza sólo su línea de src/config.ts", () => {
  const nuevo = conClientId(config, "id-nuevo").split("\n");
  const cambiadas = config.split("\n").flatMap((linea, i) => (linea === nuevo[i] ? [] : [nuevo[i]]));
  expect(cambiadas).toEqual(['export const CLIENT_ID = "id-nuevo";']);
});

test("si la línea de CLIENT_ID no está, avisa en vez de no guardar nada", () => {
  expect(() => conClientId("export const OTRA = 1;", "id-nuevo")).toThrow(/CLIENT_ID/);
});

test("las URLs de vuelta terminan en barra y suman localhost una sola vez", () => {
  expect(urlsDeVuelta(["https://ana.github.io/mi-informe", "http://localhost:5173/"])).toEqual([
    "https://ana.github.io/mi-informe/",
    "http://localhost:5173/",
  ]);
  expect(urlsDeVuelta(["https://ana.com.ar/informe.html"])[0]).toBe("https://ana.com.ar/informe.html");
});

test("una URL sin https:// se rechaza con un mensaje que dice qué corregir", () => {
  expect(() => urlsDeVuelta(["ana.github.io/mi-informe"])).toThrow(/empezar con https:/);
});
