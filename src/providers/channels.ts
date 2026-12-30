export interface InboundChannelMessage {
  channel: "form" | "chat" | "email" | "whatsapp";
  externalId?: string;
  fromName?: string;
  fromEmail?: string;
  fromPhone?: string;
  text: string;
  receivedAt: string;
}

export interface ChannelAdapter {
  readonly id: "form" | "chat" | "email" | "whatsapp";
  parseInbound(payload: unknown): Promise<InboundChannelMessage>;
  send?(to: string, text: string): Promise<void>;
}

/** WhatsApp is intentionally unimplemented. Swap in a provider later without changing the CRM. */
export class WhatsAppChannelStub implements ChannelAdapter {
  readonly id = "whatsapp" as const;

  async parseInbound(): Promise<InboundChannelMessage> {
    throw new Error("WhatsApp adapter is a stub. Connect a provider before enabling this channel.");
  }

  async send(): Promise<void> {
    throw new Error("WhatsApp adapter is a stub. Connect a provider before enabling this channel.");
  }
}
