import { headers } from "next/headers";

export async function requestOrigin(): Promise<string> {
  const headerList = await headers();
  const host = headerList.get("host");
  const forwardedProto = headerList.get("x-forwarded-proto");
  const proto = forwardedProto === "https" || forwardedProto === "http" ? forwardedProto : "http";
  if (!host || !/^[A-Za-z0-9.-]+(?::\d+)?$/.test(host)) {
    throw new Error("Invalid host");
  }
  return `${proto}://${host}`;
}
