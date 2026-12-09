// Carica un report generato in una cartella temporanea e prova ordinamento + filtro (jsdom).
const { JSDOM } = require("jsdom");
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..", "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-js-"));
const py = process.env.PYTHON || "python";
execFileSync(py, ["-m", "tests.make_report", tmp], { cwd: root, stdio: "pipe", env: { ...process.env, PYTHONPATH: path.join(root, "src") } });
const html = fs.readFileSync(path.join(tmp, "report.html"), "utf-8");

const dom = new JSDOM(html, { runScripts: "dangerously" });
const { document } = dom.window;
const table = document.querySelector("details table");
const th = [...table.querySelectorAll("th")].find((x) => x.textContent.startsWith("Prezzo"));
const prices = () => [...table.querySelectorAll("tr[data-t]")].map((r) => r.cells[4].textContent.trim());
const click = (el) => el.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));

click(th);
assert.deepStrictEqual(prices(), ["9000", "30000", "120000", ""], "asc: " + prices());
click(th);
assert.deepStrictEqual(prices(), ["120000", "30000", "9000", ""], "desc: " + prices());

// il filtro continua a funzionare dopo l'ordinamento
const q = document.getElementById("q");
q.value = "beta";
q.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
const rows = [...table.querySelectorAll("tr[data-t]")];
const visible = rows.filter((r) => r.style.display !== "none");
assert.strictEqual(visible.length, 1);
assert.ok(visible[0].dataset.t.includes("beta"));
assert.strictEqual(rows.length - visible.length, 3);

// ordinamento testuale su Titolo con filtro attivo: righe nascoste restano nascoste
click([...table.querySelectorAll("th")].find((x) => x.textContent === "Titolo"));
assert.strictEqual([...table.querySelectorAll("tr[data-t]")].filter((r) => r.style.display !== "none").length, 1);

// il filtro trova anche il nome del Cerchio
q.value = "work emotion";
q.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
assert.strictEqual([...table.querySelectorAll("tr[data-t]")].filter((r) => r.style.display !== "none").length, 4);

fs.rmSync(tmp, { recursive: true, force: true });
console.log("sort_filter OK");
