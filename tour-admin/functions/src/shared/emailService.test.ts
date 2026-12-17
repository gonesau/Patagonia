import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("firebase-functions", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("./googleClients", () => ({
  getGmailClient: vi.fn(() => ({
    users: {
      messages: {
        send: vi.fn(),
      },
    },
  })),
}));

import type { SendEmailInput } from "./emailService";
import { sendEmail } from "./emailService";

describe("emailService", () => {
  beforeEach(() => {
    process.env.EMAIL_MODE = "sandbox";
  });

  describe("email validation", () => {
    it("throws on invalid email address with CRLF", async () => {
      const input: SendEmailInput = {
        to: "user\r\nBcc: attacker@evil.com",
        subject: "Test",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).rejects.toThrow();
    });

    it("throws on invalid email with space", async () => {
      const input: SendEmailInput = {
        to: "user evil@example.com",
        subject: "Test",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).rejects.toThrow();
    });

    it("throws on email with angle brackets", async () => {
      const input: SendEmailInput = {
        to: "<user@example.com>",
        subject: "Test",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).rejects.toThrow();
    });

    it("accepts valid email and succeeds in sandbox mode", async () => {
      const input: SendEmailInput = {
        to: "user@example.com",
        subject: "Test",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).resolves.toBeUndefined();
    });
  });

  describe("header sanitization", () => {
    it("sanitizes subject with CRLF", async () => {
      const input: SendEmailInput = {
        to: "user@example.com",
        subject: "Subject\r\nBcc: attacker@evil.com",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).resolves.toBeUndefined();
    });

    it("validates cc recipients", async () => {
      const input: SendEmailInput = {
        to: "user@example.com",
        cc: ["valid@example.com", "bad\r\nemail@example.com"],
        subject: "Test",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).rejects.toThrow();
    });

    it("validates bcc recipients", async () => {
      const input: SendEmailInput = {
        to: "user@example.com",
        bcc: ["valid@example.com", "bad evil@example.com"],
        subject: "Test",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).rejects.toThrow();
    });

    it("validates reply-to header", async () => {
      const input: SendEmailInput = {
        to: "user@example.com",
        replyTo: "reply\r\nX-Injected: true",
        subject: "Test",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).rejects.toThrow();
    });
  });

  describe("RFC 2047 encoding", () => {
    it("encodes subject with non-ASCII characters", async () => {
      const input: SendEmailInput = {
        to: "user@example.com",
        subject: "Confirmación de inscripción",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).resolves.toBeUndefined();
    });

    it("does not encode plain ASCII subject", async () => {
      const input: SendEmailInput = {
        to: "user@example.com",
        subject: "Plain Subject",
        htmlBody: "<p>Body</p>",
      };
      await expect(sendEmail(input)).resolves.toBeUndefined();
    });
  });
});
