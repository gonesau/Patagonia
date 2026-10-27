import { describe, expect, it } from "vitest";
import { emailDeInscripcion, emailsDeInscripciones } from "./emailRecipients.js";

describe("emailRecipients", () => {
  it("omite inscripciones sin email o con email vacío", () => {
    expect(emailDeInscripcion({ vagoEmail: "" })).toBeNull();
    expect(emailDeInscripcion({ vagoEmail: "   " })).toBeNull();
    expect(emailDeInscripcion({})).toBeNull();
    expect(emailDeInscripcion(undefined)).toBeNull();
  });

  it("devuelve solo los destinatarios con email", () => {
    expect(emailsDeInscripciones([{ vagoEmail: "a@mail.com" }, { vagoEmail: "" }, {}, { vagoEmail: " b@mail.com " }])).toEqual([
      "a@mail.com",
      "b@mail.com",
    ]);
  });
});
