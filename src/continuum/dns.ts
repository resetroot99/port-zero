import { createServer as createTcpServer, type Server as TcpServer, type Socket } from "node:net";
import { createSocket, type RemoteInfo, type Socket as UdpSocket } from "node:dgram";

export interface DnsRecord {
  name: string;
  address: string;
  ttlSeconds?: number;
}

export interface InternalDnsOptions {
  host?: string;
  port?: number;
  records?: DnsRecord[];
  ttlSeconds?: number;
}

interface ParsedQuery {
  id: number;
  name: string;
  type: number;
  question: Buffer;
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/\.$/, "");
}

function parseQuery(message: Buffer): ParsedQuery | undefined {
  if (message.length < 17) return undefined;
  const id = message.readUInt16BE(0);
  const flags = message.readUInt16BE(2);
  if ((flags & 0x8000) !== 0) return undefined;
  const questionCount = message.readUInt16BE(4);
  if (questionCount !== 1) return undefined;
  let offset = 12;
  const labels: string[] = [];
  while (offset < message.length) {
    const length = message[offset];
    offset += 1;
    if (length === 0) break;
    if ((length & 0xc0) !== 0 || length > 63 || offset + length > message.length) return undefined;
    labels.push(message.subarray(offset, offset + length).toString("ascii"));
    offset += length;
  }
  if (labels.length === 0 || offset + 4 > message.length) return undefined;
  const type = message.readUInt16BE(offset);
  const questionEnd = offset + 4;
  return {
    id,
    name: normalizeName(labels.join(".")),
    type,
    question: message.subarray(12, questionEnd),
  };
}

function ipv4Bytes(address: string): Buffer | undefined {
  const parts = address.split(".");
  if (parts.length !== 4) return undefined;
  const values = parts.map((part) => Number.parseInt(part, 10));
  if (values.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) return undefined;
  return Buffer.from(values);
}

function buildResponse(query: ParsedQuery, record: DnsRecord | undefined, ttlSeconds: number): Buffer {
  const answer = record ? ipv4Bytes(record.address) : undefined;
  const header = Buffer.alloc(12);
  header.writeUInt16BE(query.id, 0);
  header.writeUInt16BE(answer ? 0x8180 : 0x8183, 2);
  header.writeUInt16BE(1, 4);
  header.writeUInt16BE(answer ? 1 : 0, 6);
  header.writeUInt16BE(0, 8);
  header.writeUInt16BE(0, 10);
  if (!answer) return Buffer.concat([header, query.question]);
  const answerHeader = Buffer.alloc(12);
  answerHeader.writeUInt16BE(0xc00c, 0);
  answerHeader.writeUInt16BE(1, 2);
  answerHeader.writeUInt16BE(1, 4);
  answerHeader.writeUInt32BE(record?.ttlSeconds ?? ttlSeconds, 6);
  answerHeader.writeUInt16BE(4, 10);
  return Buffer.concat([header, query.question, answerHeader, answer]);
}

/**
 * A deliberately small authoritative DNS service for `*.pz.internal`.
 * It answers A records only. Every name resolves to the host-owned gateway;
 * the gateway then selects a registered service by the Host header. This is
 * service discovery, not a general recursive resolver.
 */
export class InternalDns {
  readonly host: string;
  port: number;
  readonly ttlSeconds: number;
  private records = new Map<string, DnsRecord>();
  private udp?: UdpSocket;
  private tcp?: TcpServer;

  constructor(options: InternalDnsOptions = {}) {
    this.host = options.host ?? "10.200.0.1";
    this.port = options.port ?? 53;
    this.ttlSeconds = options.ttlSeconds ?? 30;
    for (const record of options.records ?? []) this.records.set(normalizeName(record.name), record);
  }

  get size(): number {
    return this.records.size;
  }

  setRecords(records: DnsRecord[]): void {
    this.records = new Map(records.map((record) => [normalizeName(record.name), record]));
  }

  resolve(name: string): string | undefined {
    return this.records.get(normalizeName(name))?.address;
  }

  get names(): string[] {
    return [...this.records.keys()].sort();
  }

  private answer(message: Buffer): Buffer | undefined {
    const query = parseQuery(message);
    if (!query || query.type !== 1) return undefined;
    return buildResponse(query, this.records.get(query.name), this.ttlSeconds);
  }

  async start(): Promise<{ host: string; port: number }> {
    if (this.udp) return { host: this.host, port: this.port };
    const udp = createSocket("udp4");
    udp.on("message", (message: Buffer, remote: RemoteInfo) => {
      const response = this.answer(message);
      if (response) udp.send(response, remote.port, remote.address);
    });
    await new Promise<void>((resolvePromise, reject) => {
      udp.once("error", reject);
      udp.bind(this.port, this.host, () => resolvePromise());
    });
    this.udp = udp;
    const address = udp.address();
    const tcp = createTcpServer((socket: Socket) => {
      let buffer = Buffer.alloc(0);
      socket.on("data", (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        while (buffer.length >= 2) {
          const length = buffer.readUInt16BE(0);
          if (buffer.length < length + 2) return;
          const message = buffer.subarray(2, length + 2);
          buffer = buffer.subarray(length + 2);
          const response = this.answer(message);
          if (!response) {
            socket.destroy();
            return;
          }
          const frame = Buffer.alloc(2);
          frame.writeUInt16BE(response.length, 0);
          socket.write(Buffer.concat([frame, response]));
        }
      });
      socket.on("error", () => socket.destroy());
    });
    await new Promise<void>((resolvePromise, reject) => {
      tcp.once("error", reject);
      tcp.listen(address.port, this.host, () => resolvePromise());
    });
    this.tcp = tcp;
    this.port = address.port;
    return { host: this.host, port: this.port };
  }

  async stop(): Promise<void> {
    const udp = this.udp;
    const tcp = this.tcp;
    this.udp = undefined;
    this.tcp = undefined;
    if (udp) await new Promise<void>((resolvePromise) => udp.close(() => resolvePromise()));
    if (tcp) await new Promise<void>((resolvePromise) => tcp.close(() => resolvePromise()));
  }
}
