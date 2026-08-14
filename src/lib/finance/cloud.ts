import { supabase } from "@/integrations/supabase/client";

const WORKSPACE_KEY = "finapp.workspace.id";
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

/**
 * O id do workspace é o "segredo" do link: quem tem o link edita os dados.
 * Ordem de resolução: parâmetro da URL → localStorage → novo id.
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
  if (!id) id = newWorkspaceId();
  try {
    window.localStorage.setItem(WORKSPACE_KEY, id);
  } catch {
    /* storage indisponível */
  }
  if (fromUrl !== id) {
    url.searchParams.set(WORKSPACE_PARAM, id);
    window.history.replaceState(null, "", url.toString());
  }
  return id;
}

export function workspaceUrl(id: string): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}/?${WORKSPACE_PARAM}=${id}`;
}

export async function fetchWorkspaceState(
  id: string,
): Promise<{ state: unknown; updatedAt: string } | null> {
  const { data, error } = await supabase
    .from("workspaces")
    .select("state, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { state: data.state, updatedAt: data.updated_at };
}

export async function saveWorkspaceState(id: string, state: unknown): Promise<void> {
  const { error } = await supabase
    .from("workspaces")
    .upsert({ id, state: state as never }, { onConflict: "id" });
  if (error) throw error;
}
