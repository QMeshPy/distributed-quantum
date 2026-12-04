import { BACKEND, UI } from "@/constants";
import { financeBackendFetch } from "@/shared/server/finance-backend-fetch";

export const maxDuration = 75;

export async function POST(request: Request) {
  const mediaType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    return Response.json({ detail: UI.ARBITRUM_REPLAY.JSON_REQUIRED }, { status: 415 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ detail: UI.ARBITRUM_REPLAY.INVALID_JSON }, { status: 400 });
  }

  try {
    const response = await financeBackendFetch(
      BACKEND.FINANCE.ARBITRUM_REPLAY,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: request.signal,
      },
      UI.ARBITRUM_REPLAY.SIGN_IN,
    );
    if (response.status === 404) {
      return Response.json({ detail: UI.ARBITRUM_REPLAY.UNAVAILABLE }, { status: 503 });
    }
    return Response.json(await response.json(), { status: response.status });
  } catch {
    return Response.json({ detail: UI.ARBITRUM_REPLAY.UNREACHABLE }, { status: 502 });
  }
}
