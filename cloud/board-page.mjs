// The board page and its sign-in page, with a fresh nonce for each view. cloud/build.py puts the HTML into the deployed file.
import { readFileSync } from "node:fs";
const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const PAGE = read("./board.html"), LOGIN = read("./login.html");
export const boardPage = (nonce) => PAGE.replaceAll("__NONCE__", nonce);
export const loginPage = (nonce, mode) => LOGIN.replaceAll("__NONCE__", nonce).replace("__MODE__", mode); // enter, choose or reset
export const boardIcon = () => readFileSync(new URL("./board-icon.png", import.meta.url));
