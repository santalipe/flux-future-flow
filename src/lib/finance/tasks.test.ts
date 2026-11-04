import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { reorderTasksByIds } from "./tasks";
import type { Task } from "./types";

const t = (id: string, done = false): Task => ({ id, text: id, done });

describe("reorderTasksByIds", () => {
  it("coloca as tarefas na ordem pedida", () => {
    const tasks = [t("a"), t("b"), t("c")];
    const out = reorderTasksByIds(tasks, ["c", "a", "b"]);
    assert.deepEqual(out.map((x) => x.id), ["c", "a", "b"]);
  });

  it("move um item para o meio sem perder nenhum", () => {
    const tasks = [t("a"), t("b"), t("c"), t("d")];
    const out = reorderTasksByIds(tasks, ["b", "c", "a", "d"]);
    assert.deepEqual(out.map((x) => x.id), ["b", "c", "a", "d"]);
    assert.equal(out.length, 4);
  });

  it("mantém o que não foi listado no fim, na ordem original", () => {
    const tasks = [t("a"), t("b"), t("c")];
    const out = reorderTasksByIds(tasks, ["c"]);
    assert.deepEqual(out.map((x) => x.id), ["c", "a", "b"]);
  });

  it("ignora ids repetidos ou que não existem", () => {
    const tasks = [t("a"), t("b")];
    const out = reorderTasksByIds(tasks, ["b", "b", "zz", "a"]);
    assert.deepEqual(out.map((x) => x.id), ["b", "a"]);
  });

  it("preserva o estado concluído de cada tarefa", () => {
    const tasks = [t("a", true), t("b")];
    const out = reorderTasksByIds(tasks, ["b", "a"]);
    assert.equal(out[0].done, false);
    assert.equal(out[1].done, true);
  });
});
