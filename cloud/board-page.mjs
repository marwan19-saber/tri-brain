// The board page: board.html with a fresh nonce for each view. cloud/build.py puts the HTML into the deployed file.
import { readFileSync } from "node:fs";
const PAGE = readFileSync(new URL("./board.html", import.meta.url), "utf8");
export const boardPage = (nonce) => PAGE.replaceAll("__NONCE__", nonce);
export const boardIcon = () => readFileSync(new URL("./board-icon.png", import.meta.url));
