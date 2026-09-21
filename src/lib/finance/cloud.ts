import { supabase } from "@/integrations/supabase/client";

const WORKSPACE_KEY = "finapp.workspace.id";
const WORKSPACE_COOKIE = "finapp_ws";
export const WORKSPACE_PARAM = "w";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

function newWorkspaceId(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

function readCookieId(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${WORKSPACE_COOKIE}=([^;]*)`));
  const value = match ? decodeURIComponent(match[1]) : "";
  return value.length >= 16 ? value : null;
}

/** Guarda o id em localStorage e cookie de longa duração (o cookie sobrevive à abertura em modo standalone no iOS). */
function persistWorkspaceId(id: string) {
  try {
    window.localStorage.setItem(WORKSPACE_KEY, id);
  } catch {
    /* storage indisponível */
  }
  try {
    const oneYear = 60 * 60 * 24 * 365;
    document.cookie = `${WORKSPACE_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=${oneYear}; samesite=lax${
      window.location.protocol === "https:" ? "; secure" : ""
    }`;
  } catch {
    /* cookies indisponíveis */
  }
}

/**
 * O id do workspace é o "segredo" do link: quem tem o link edita os dados.
 * Ordem de resolução: parâmetro da URL → localStorage → cookie → novo id.
 * Ao abrir pelo ícone da Tela de Início (sem parâmetro), o id salvo é recuperado
 * e devolvido à URL, carregando os mesmos dados.
 */
export function resolveWorkspaceId(): string {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.href);
  const fromUrl = url.searchParams.get(WORKSPACE_PARAM);
  let id = fromUrl && fromUrl.length >= 16 ? fromUrl : null;
  if (!id) {
    try {
      const stored = window.localStorage.getItem(WORKSPACE_KEY);
      if (stored && stored.length >= 16) id = stored;
    } catch {
      /* storage indisponível */
    }
  }
  if (!id) id = readCookieId();
  if (!id) id = newWorkspaceId();
  persistWorkspaceId(id);
  if (fromUrl !== id) {
    url.searchParams.set(WORKSPACE_PARAM, id);
    window.history.replaceState(null, "", url.toString());
  }
  return id;
}

/** Aceita um link completo ou só o id e passa a usar esse workspace neste aparelho. */
export function adoptWorkspaceId(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  let candidate = raw;
  try {
    const parsed = new URL(raw);
    candidate = parsed.searchParams.get(WORKSPACE_PARAM) ?? "";
  } catch {
    const match = raw.match(/[?&]w=([a-z0-9]+)/i);
    if (match) candidate = match[1];
  }
  candidate = candidate.trim();
  if (!/^[a-z0-9]{16,}$/i.test(candidate)) return null;
  persistWorkspaceId(candidate);
  return candidate;
}

export function workspaceUrl(id: string): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}/?${WORKSPACE_PARAM}=${id}`;
}

export async function fetchWorkspaceState(
  id: string,
): Promise<{ state: unknown; updatedAt: string } | null> {
  const { data, error } = await supabase.rpc("get_workspace_state", { p_id: id });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return { state: row.state, updatedAt: row.updated_at };
}

export async function saveWorkspaceState(id: string, state: unknown): Promise<void> {
  const { error } = await supabase.rpc("save_workspace_state", {
    p_id: id,
    p_state: state as never,
  });
  if (error) throw error;
}
