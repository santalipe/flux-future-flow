import type { Task } from "./types";

/**
 * Reordena as tarefas seguindo a ordem dada por `orderedIds`.
 * Ids desconhecidos ou ausentes não somem: o que não foi listado vai para o fim,
 * preservando a ordem original.
 */
export function reorderTasksByIds(tasks: Task[], orderedIds: string[]): Task[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const picked: Task[] = [];
  const seen = new Set<string>();

  for (const id of orderedIds) {
    const task = byId.get(id);
    if (!task || seen.has(id)) continue;
    picked.push(task);
    seen.add(id);
  }
  // Qualquer tarefa não listada entra no fim, na ordem em que já estava.
  for (const task of tasks) {
    if (!seen.has(task.id)) picked.push(task);
  }
  return picked;
}

/**
 * Troca o texto de uma tarefa. Texto vazio (ou só espaços) é ignorado:
 * a tarefa continua como estava, para ninguém perder o item por engano.
 */
export function renameTaskById(tasks: Task[], id: string, text: string): Task[] {
  const clean = text.trim();
  if (!clean) return tasks;
  return tasks.map((t) => (t.id === id ? { ...t, text: clean } : t));
}
