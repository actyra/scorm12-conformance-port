/**
 * org.adl.parsers.util.MessageHandler / MessageClassification and org.adl.util.Message, ported.
 *
 * Every ADL object keeps its own handler; a parent appends a child's list to its own right after
 * checking the child, which is what puts the original's messages in document order.
 */

/** org.adl.parsers.util.MessageClassification */
export const MessageClassification = {
  SYSTEM: 0,
  WELLFORMED: 1,
  VALID: 2,
  MINIMUM: 3,
  EXTENTION: 4,
  METADATA: 5,
  CONFORMANCE: 6,
  NUM: 7,
} as const;

/** org.adl.util.MessageType */
export const MessageType = { INFO: 0, WARNING: 1, PASSED: 2, FAILED: 3, TERMINATE: 4, CONFORMANT: 5, OTHER: 9 } as const;

export interface Message {
  type: number;
  text: string;
  /** where in the original the message was raised (never printed; kept for tracing) */
  location: string;
}

export class MessageHandler {
  private readonly lists: Message[][] = Array.from({ length: MessageClassification.NUM }, () => []);

  addMessage(classification: number, type: number, text: string, location = ""): void {
    this.lists[classification]!.push({ type, text, location });
  }

  appendMessage(classification: number, messages: readonly Message[]): void {
    this.lists[classification]!.push(...messages);
  }

  getMessage(classification: number): Message[] {
    return this.lists[classification]!;
  }
}
