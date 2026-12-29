import { empty, validate } from "../core/data";
const key = "pace-nutrition-v1";
export function load() {
  const json = localStorage.getItem(key);
  return json ? validate(JSON.parse(json)) : empty();
}
export function save(s) {
  localStorage.setItem(key, JSON.stringify(s));
}
