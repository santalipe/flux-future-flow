import { currentDateParts, isoDate } from "./calc";

/** Data de hoje no fuso financeiro do app, sem depender do fuso do dispositivo. */
export function currentISODate() {
  const { year, month, day } = currentDateParts();
  return isoDate(year, month, day);
}

/** Sugestão inicial: hoje e datas passadas já foram efetuadas; o futuro ainda não. */
export function defaultTransactionDone(date: string, today = currentISODate()) {
  return date <= today;
}
