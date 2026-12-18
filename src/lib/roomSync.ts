export interface GroupBroadcastMessage {
  id: number;
  roomCode: string;
  speakerLang: string;
  sourceText: string;
  translations: Record<string, string>;
  createdAtMs: number;
}

export function generateRoomCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `RAFIQ-${num}`;
}

export async function publishGroupMessage(params: {
  roomCode: string;
  speakerLang: string;
  sourceText: string;
  translations: Record<string, string>;
}): Promise<GroupBroadcastMessage> {
  const localMsg: GroupBroadcastMessage = {
    id: Date.now(),
    roomCode: params.roomCode.toUpperCase(),
    speakerLang: params.speakerLang,
    sourceText: params.sourceText,
    translations: params.translations,
    createdAtMs: Date.now(),
  };

  // Broadcast instantaneously across local tabs / PWA windows
  if (typeof BroadcastChannel !== "undefined") {
    const bc = new BroadcastChannel(`rafiq-room-${localMsg.roomCode}`);
    bc.postMessage(localMsg);
    bc.close();
  }

  // Also persist to serverless room relay when available
  try {
    const res = await fetch("/api/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const ct = res.headers.get("content-type") || "";
    if (res.ok && ct.includes("application/json")) {
      const data = (await res.json()) as { message?: GroupBroadcastMessage };
      if (data.message) return data.message;
    }
  } catch {
    // Graceful fallback to BroadcastChannel-only on static hosting
  }

  return localMsg;
}

export function subscribeGroupRoom(
  roomCode: string,
  onMessages: (msgs: GroupBroadcastMessage[]) => void
): () => void {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized) return () => undefined;

  let latestServerId = 0;
  let closed = false;
  let serverPollingEnabled = true;

  const bc =
    typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel(`rafiq-room-${normalized}`)
      : null;

  if (bc) {
    bc.onmessage = (event) => {
      if (event.data && typeof event.data === "object") {
        onMessages([event.data as GroupBroadcastMessage]);
      }
    };
  }

  const poll = async () => {
    if (closed || !serverPollingEnabled) return;
    try {
      const res = await fetch(
        `/api/room?room=${encodeURIComponent(normalized)}&since=${latestServerId}`
      );
      const ct = res.headers.get("content-type") || "";
      if (!res.ok || !ct.includes("application/json")) {
        serverPollingEnabled = false;
        return;
      }
      const data = (await res.json()) as {
        messages?: GroupBroadcastMessage[];
        latestId?: number;
      };
      if (data.messages?.length) {
        latestServerId = data.latestId ?? latestServerId;
        onMessages(data.messages);
      }
    } catch {
      // Ignore transient network errors
    }
  };

  void poll();
  const timer = setInterval(() => {
    void poll();
  }, 2000);

  return () => {
    closed = true;
    clearInterval(timer);
    bc?.close();
  };
}
