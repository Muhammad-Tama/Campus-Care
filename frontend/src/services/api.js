export class ApiError extends Error {
  constructor(code, status) {
    super(code);
    this.status = status;
  }
}

export async function request(path, { method = "GET", body } = {}) {
  const base = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "");
  if (!base) throw new ApiError("API_CONFIG");
  const multipart = body instanceof FormData;
  const headers = { Accept: "application/json" };
  if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";

  let response;
  let text;
  try {
    response = await fetch(base + path, {
      method, credentials: "include", headers,
      body: body === undefined || multipart ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    text = await response.text();
  } catch {
    throw new ApiError("API_UNAVAILABLE");
  }

  let payload = null;
  if (text.trim()) {
    try { payload = JSON.parse(text); } catch {
      if (response.ok) throw new ApiError("API_RESPONSE", response.status);
    }
  }
  if (!response.ok) throw new ApiError(payload?.code || "API_REQUEST_FAILED", response.status);
  return payload;
}

export function withImage(values, field, image) {
  if (!image?.startsWith("data:image/")) return values;
  const form = new FormData();
  form.set("data", JSON.stringify(values));
  const [header, base64] = image.split(",", 2);
  const type = header.slice(5).split(";")[0];
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  form.set(field, new Blob([bytes], { type }), field + ".jpg");
  return form;
}
