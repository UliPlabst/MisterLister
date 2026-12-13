import { API_URI } from "../global/environment";
import { db } from "./constants";

const CYPHER = "AES-GCM";

function fromBase64(base64: string): Uint8Array
{
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
}

async function decryptText(key: CryptoKey, base64: string): Promise<string>
{
  const bytes = fromBase64(base64);
  const text = await crypto.subtle.decrypt(
    { name: CYPHER, iv: bytes.slice(0, 12) },
    key,
    bytes.slice(12)
  );
  return new TextDecoder().decode(text);
}

/** Returns the decrypted list name if the key for this list is available on this device. */
export async function getListName(listKey: string): Promise<string | null>
{
  try
  {
    const entry = await db.lists.get(listKey);
    const list = entry?.new ?? entry?.old;
    const masterKey = (await db.keys.get(listKey))?.key;
    if(!list || !masterKey || !list.name)
      return null;
    const listKeyStr = await decryptText(masterKey, list.encryptedKey);
    const key = await crypto.subtle.importKey(
      "raw",
      fromBase64(listKeyStr),
      { name: CYPHER, length: 256 },
      false,
      ["decrypt"]
    );
    return await decryptText(key, list.name);
  }
  catch(err)
  {
    console.warn("[sw] Could not read list name", err);
    return null;
  }
}

export async function getPushEndpoint(reg: ServiceWorkerRegistration): Promise<string | null>
{
  try
  {
    return (await reg.pushManager.getSubscription())?.endpoint ?? null;
  }
  catch
  {
    return null;
  }
}

/** The user has seen (opened or dismissed) the notification, so the server may notify about this list again. */
export async function ackNotification(reg: ServiceWorkerRegistration, listKey?: string)
{
  const endpoint = await getPushEndpoint(reg);
  if(!endpoint)
    return;
  try
  {
    await fetch(`${API_URI}/api/v1/push/ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint, listKey: listKey ?? null }),
      mode: "cors",
      keepalive: true
    });
  }
  catch(err)
  {
    console.warn("[sw] Could not acknowledge notification", err);
  }
}

/** Registers the subscription and all lists stored on this device with the server. */
export async function syncPushSubscription(sub: PushSubscription)
{
  const json = sub.toJSON();
  const listKeys = await db.lists.toCollection().primaryKeys();
  await fetch(`${API_URI}/api/v1/push/subscription`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: sub.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
      listKeys
    }),
    mode: "cors"
  });
}
