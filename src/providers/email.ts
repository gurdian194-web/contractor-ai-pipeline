export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  attachments?: Array<{ filename: string; contentBase64: string; contentType: string }>;
}

export interface EmailProvider {
  readonly name: string;
  send(message: OutboundEmail): Promise<{ id: string }>;
}

export class LogEmailProvider implements EmailProvider {
  readonly name = "log";
  readonly sent: OutboundEmail[] = [];

  async send(message: OutboundEmail): Promise<{ id: string }> {
    this.sent.push(message);
    console.log(JSON.stringify({ event: "email.mock", to: message.to, subject: message.subject }));
    return { id: crypto.randomUUID() };
  }
}

export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend";

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(message: OutboundEmail): Promise<{ id: string }> {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        attachments: message.attachments?.map((file) => ({
          filename: file.filename,
          content: file.contentBase64,
        })),
      }),
    });
    if (!response.ok) {
      throw new Error(`Resend rejected the message (${response.status}).`);
    }
    const payload = (await response.json()) as { id?: string };
    return { id: payload.id ?? crypto.randomUUID() };
  }
}

export function createEmailProvider(apiKey: string | undefined, from: string): EmailProvider {
  if (apiKey) return new ResendEmailProvider(apiKey, from);
  return new LogEmailProvider();
}
