export interface PrintJob {
  id: string;
  table: string;
  createdAt: string;
  note: string;
  items: { name: string; qty: number }[];
}
export abstract class PrintTransport {
  abstract submit(queue: string, title: string, text: string): Promise<string>;
  abstract check(queue: string): Promise<void>;
}
