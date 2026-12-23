import { logger } from "firebase-functions";
import { randomBytes } from "crypto";
import ical, { ICalCalendarMethod } from "ical-generator";
import { getGmailClient } from "./googleClients";

export interface SendEmailInput {
  to: string;
  from?: string;
  replyTo?: string;
  cc?: string[];
  bcc?: string[];
  subject: string;
  htmlBody: string;
  calendar?: {
    title: string;
    description: string;
    location: string;
    start: Date;
    end: Date;
  };
}

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

function validateEmailAddress(email: string): void {
  if (!email || typeof email !== "string") {
    throw new Error("Invalid email address.");
  }
  if (email.includes("\r") || email.includes("\n") || email.includes(" ") || email.includes("<") || email.includes(">")) {
    throw new Error("Invalid email address.");
  }
  if (!EMAIL_REGEX.test(email)) {
    throw new Error("Invalid email address.");
  }
}

function sanitizeHeaderValue(value: string): string {
  let clean = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      clean += value[i];
    } else if (code === 0x09) {
      clean += value[i];
    }
  }
  return clean;
}

function encodeSubjectRfc2047(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) {
    return value;
  }
  const encoded = Buffer.from(value, "utf-8").toString("base64");
  return `=?UTF-8?B?${encoded}?=`;
}

function buildIcsAttachment(eventData: NonNullable<SendEmailInput["calendar"]>): string {
  const calendar = ical({ name: "Patagonia Tours", method: ICalCalendarMethod.REQUEST });
  calendar.createEvent({
    start: eventData.start,
    end: eventData.end,
    summary: eventData.title,
    description: eventData.description,
    location: eventData.location,
  });
  return calendar.toString();
}

function generateBoundary(): string {
  return `boundary_${randomBytes(16).toString("hex")}`;
}

function validateBoundaryNotInBody(boundary: string, body: string): void {
  if (body.includes(`--${boundary}`)) {
    throw new Error("Boundary collision detected.");
  }
}

function toRawEmail(input: SendEmailInput): string {
  const boundary = generateBoundary();
  const icsBody = input.calendar ? buildIcsAttachment(input.calendar) : "";
  
  validateBoundaryNotInBody(boundary, input.htmlBody);
  if (icsBody) {
    validateBoundaryNotInBody(boundary, icsBody);
  }

  const sanitizedTo = sanitizeHeaderValue(input.to);
  const sanitizedSubject = sanitizeHeaderValue(input.subject);
  const encodedSubject = encodeSubjectRfc2047(sanitizedSubject);

  const headers: string[] = [
    `To: ${sanitizedTo}`,
  ];

  if (input.from) {
    headers.push(`From: ${sanitizeHeaderValue(input.from)}`);
  }

  if (input.replyTo) {
    headers.push(`Reply-To: ${sanitizeHeaderValue(input.replyTo)}`);
  }

  if (input.cc && input.cc.length > 0) {
    headers.push(`Cc: ${input.cc.map(sanitizeHeaderValue).join(", ")}`);
  }

  if (input.bcc && input.bcc.length > 0) {
    headers.push(`Bcc: ${input.bcc.map(sanitizeHeaderValue).join(", ")}`);
  }

  headers.push("Content-Type: multipart/mixed; boundary=" + boundary);
  headers.push("MIME-Version: 1.0");
  headers.push(`Subject: ${encodedSubject}`);

  const content = [
    headers.join("\r\n"),
    "",
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "",
    input.htmlBody,
    input.calendar
      ? [
          `--${boundary}`,
          "Content-Type: text/calendar; charset=UTF-8; method=REQUEST",
          "Content-Transfer-Encoding: 7bit",
          "Content-Disposition: attachment; filename=evento.ics",
          "",
          icsBody,
        ].join("\r\n")
      : "",
    `--${boundary}--`,
  ]
    .filter(Boolean)
    .join("\r\n");

  return Buffer.from(content).toString("base64url");
}

export async function sendEmail(input: SendEmailInput): Promise<void> {
  validateEmailAddress(input.to);
  if (input.from) {
    validateEmailAddress(input.from);
  }
  if (input.replyTo) {
    validateEmailAddress(input.replyTo);
  }
  if (input.cc && input.cc.length > 0) {
    input.cc.forEach(validateEmailAddress);
  }
  if (input.bcc && input.bcc.length > 0) {
    input.bcc.forEach(validateEmailAddress);
  }
  
  const emailMode = process.env.EMAIL_MODE ?? "sandbox";
  if (emailMode === "sandbox") {
    logger.info("EMAIL_MODE sandbox: email registrado sin envío real.", {
      to: input.to,
      subject: input.subject,
    });
    return;
  }

  const { client, senderUser } = getGmailClient();
  await client.users.messages.send({
    userId: senderUser,
    requestBody: {
      raw: toRawEmail(input),
    },
  });
}
