export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmProvider {
  readonly name: string;
  complete(messages: ChatMessage[]): Promise<string>;
}

export class WorkersAiProvider implements LlmProvider {
  readonly name = "workers-ai";

  constructor(
    private readonly ai: Ai,
    private readonly model: string,
  ) {}

  async complete(messages: ChatMessage[]): Promise<string> {
    const result = await this.ai.run(this.model as keyof AiModels, {
      messages,
      max_tokens: 400,
      temperature: 0.3,
    });
    if (typeof result === "object" && result && "response" in result) {
      return String((result as { response?: string }).response ?? "");
    }
    return "";
  }
}

export class ScriptedLlmProvider implements LlmProvider {
  readonly name = "scripted";

  async complete(): Promise<string> {
    return "";
  }
}

export function createLlmProvider(ai: Ai | undefined, model: string, demoMode: boolean): LlmProvider {
  if (ai && !demoMode) return new WorkersAiProvider(ai, model);
  if (ai) return new WorkersAiProvider(ai, model);
  return new ScriptedLlmProvider();
}
