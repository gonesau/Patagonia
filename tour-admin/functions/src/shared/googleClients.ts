type GoogleapisModule = typeof import("googleapis");

let googleApisLoaded: GoogleapisModule | undefined;

function loadGoogleApis(): GoogleapisModule {
  if (!googleApisLoaded) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy cold-start load for heavy googleapis SDK in CJS Functions
    googleApisLoaded = require("googleapis") as GoogleapisModule;
  }
  return googleApisLoaded;
}

function getGoogle() {
  return loadGoogleApis().google;
}

function createAuth(scopes: string[], subject?: string) {
  const google = getGoogle();
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? "";
  const serviceAccountKey = (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
  return new google.auth.JWT({
    email: serviceAccountEmail,
    key: serviceAccountKey,
    scopes,
    ...(subject ? { subject } : {}),
  });
}

export function getDriveClient() {
  const google = getGoogle();
  return google.drive({
    version: "v3",
    auth: createAuth(["https://www.googleapis.com/auth/drive"]),
  });
}

export function getGmailClient() {
  const google = getGoogle();
  const senderUser = (process.env.GMAIL_SENDER_USER ?? "me").trim() || "me";
  const subject = senderUser !== "me" ? senderUser : undefined;
  return {
    senderUser,
    client: google.gmail({
      version: "v1",
      auth: createAuth(["https://www.googleapis.com/auth/gmail.send"], subject),
    }),
  };
}
