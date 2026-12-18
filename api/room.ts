import { parseJsonBody, type ApiRequest, type ApiResponse } from "./_types";

export interface RoomMessage {
  id: number;
  roomCode: string;
  speakerLang: string;
  sourceText: string;
  translations: Record<string, string>;
  createdAtMs: number;
}

interface RoomBucket {
  nextId: number;
  updatedAtMs: number;
  messages: RoomMessage[];
}

const ROOM_TTL_MS = 30 * 60_000;
const MAX_MESSAGES_PER_ROOM = 50;
const rooms = new Map<string, RoomBucket>();

export function resetRoomStore(): void {
  rooms.clear();
}

function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);
}

function pruneExpiredRooms(nowMs: number): void {
  for (const [code, bucket] of rooms.entries()) {
    if (nowMs - bucket.updatedAtMs > ROOM_TTL_MS) {
      rooms.delete(code);
    }
  }
}

export async function handleRoomRequest(
  req: ApiRequest,
  res: ApiResponse
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  const nowMs = Date.now();
  pruneExpiredRooms(nowMs);

  if (req.method === "GET") {
    const rawRoom = Array.isArray(req.query?.room) ? req.query?.room[0] : req.query?.room;
    const rawSince = Array.isArray(req.query?.since) ? req.query?.since[0] : req.query?.since;
    const roomCode = normalizeRoomCode(rawRoom);
    const sinceId = Number(rawSince ?? 0) || 0;

    if (!roomCode) {
      res.status(400).json({ error: "MISSING_ROOM_CODE" });
      return;
    }

    const bucket = rooms.get(roomCode);
    const messages = bucket ? bucket.messages.filter((m) => m.id > sinceId) : [];
    res.status(200).json({
      roomCode,
      messages,
      latestId: bucket ? bucket.nextId - 1 : 0,
    });
    return;
  }

  if (req.method === "POST") {
    const body = parseJsonBody<{
      roomCode?: string;
      speakerLang?: string;
      sourceText?: string;
      translations?: Record<string, string>;
    }>(req.body);

    const roomCode = normalizeRoomCode(body.roomCode);
    const sourceText = typeof body.sourceText === "string" ? body.sourceText.trim() : "";

    if (!roomCode || !sourceText) {
      res.status(400).json({
        error: "INVALID_ROOM_PAYLOAD",
        message: "roomCode and sourceText are required.",
      });
      return;
    }

    let bucket = rooms.get(roomCode);
    if (!bucket) {
      bucket = { nextId: 1, updatedAtMs: nowMs, messages: [] };
      rooms.set(roomCode, bucket);
    }

    const msg: RoomMessage = {
      id: bucket.nextId++,
      roomCode,
      speakerLang: body.speakerLang || "ar",
      sourceText: sourceText.slice(0, 600),
      translations: body.translations ?? {},
      createdAtMs: nowMs,
    };

    bucket.updatedAtMs = nowMs;
    bucket.messages.push(msg);
    if (bucket.messages.length > MAX_MESSAGES_PER_ROOM) {
      bucket.messages = bucket.messages.slice(-MAX_MESSAGES_PER_ROOM);
    }

    res.status(200).json({ ok: true, message: msg });
    return;
  }

  res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleRoomRequest(req, res);
}
