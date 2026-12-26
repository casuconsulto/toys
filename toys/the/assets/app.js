"use strict";

const input = document.getElementById("input");
const output = document.getElementById("output");
const preview = document.getElementById("preview");
const count = document.getElementById("count");
const over = document.getElementById("over");
const copyBtn = document.getElementById("copy");
const inputLabel = document.getElementById("input-label");
const outputLabel = document.getElementById("output-label");
const modeCensorBtn = document.getElementById("mode-censor");
const modeRevealBtn = document.getElementById("mode-reveal");

let mode = "censor";

const segmenter =
  "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function graphemes(text) {
  if (segmenter) return [...segmenter.segment(text)].map((s) => s.segment);
  return [...text];
}

function wrap(text) {
  return graphemes(text)
    .map((c) => (c === "\n" ? c : `||${c === "|" ? "\\|" : c}||`))
    .join("");
}

// split a message into plain and spoiler segments:
// [{spoiler: false, text: "hey "}, {spoiler: true, text: "s"}, ...]
// a closing || whose first pipe is escaped (\|) does not close.
function parseSpoilers(text) {
  const segments = [];
  let plain = "";
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("||", i)) {
      let close = -1;
      for (let j = i + 2; j + 1 < text.length + 1; j++) {
        if (text.startsWith("||", j) && text[j - 1] !== "\\") {
          close = j;
          break;
        }
      }
      if (close !== -1) {
        if (plain) segments.push({ spoiler: false, text: plain });
        plain = "";
        segments.push({
          spoiler: true,
          text: text.slice(i + 2, close).replace(/\\\|/g, "|"),
        });
        i = close + 2;
        continue;
      }
    }
    plain += text[i];
    i++;
  }
  if (plain) segments.push({ spoiler: false, text: plain });
  return segments;
}

function unwrap(text) {
  return parseSpoilers(text)
    .map((s) => s.text)
    .join("");
}

function looksCensored(text) {
  return parseSpoilers(text).some((s) => s.spoiler);
}

function spoilerBlock(content) {
  const block = document.createElement("button");
  block.type = "button";
  block.className = "spoiler";
  block.textContent = content === " " ? "\u00a0" : content;
  block.setAttribute("aria-label", "spoiler, click to reveal");
  block.addEventListener("click", () => {
    const revealed = block.classList.toggle("revealed");
    block.setAttribute(
      "aria-label",
      revealed
        ? `revealed: ${content === " " ? "space" : content}`
        : "spoiler, click to reveal"
    );
  });
  return block;
}

function render() {
  const text = input.value;
  preview.textContent = "";

  if (mode === "censor") {
    const markup = wrap(text);
    output.value = markup;
    count.textContent = `${markup.length} / 2000`;
    over.hidden = markup.length <= 2000;
    for (const c of graphemes(text)) {
      if (c === "\n") {
        preview.appendChild(document.createTextNode("\n"));
      } else {
        preview.appendChild(spoilerBlock(c));
      }
    }
    if (!text) preview.textContent = "nothing to censor yet.";
  } else {
    const revealed = unwrap(text);
    output.value = revealed;
    count.textContent = `${revealed.length} characters revealed`;
    over.hidden = true;
    for (const segment of parseSpoilers(text)) {
      if (segment.spoiler) {
        // one block per character, same as censoring made them;
        // a longer spoiler pasted from elsewhere stays one block
        // per character too, so clicking still peels it apart.
        for (const c of graphemes(segment.text)) {
          if (c === "\n") {
            preview.appendChild(document.createTextNode("\n"));
          } else {
            preview.appendChild(spoilerBlock(c));
          }
        }
      } else {
        preview.appendChild(document.createTextNode(segment.text));
      }
    }
    if (!text) preview.textContent = "paste a censored message above.";
  }
}

function setMode(next) {
  mode = next;
  modeCensorBtn.setAttribute("aria-pressed", String(mode === "censor"));
  modeRevealBtn.setAttribute("aria-pressed", String(mode === "reveal"));
  inputLabel.textContent = mode === "censor" ? "text" : "censored message";
  outputLabel.textContent =
    mode === "censor" ? "discord markup" : "revealed text";
  output.setAttribute(
    "aria-label",
    mode === "censor" ? "discord spoiler markup" : "revealed text"
  );
  input.placeholder =
    mode === "censor"
      ? "type something worth censoring"
      : "paste a ||c||||e||||n||sored message";
  copyBtn.textContent = mode === "censor" ? "copy markup" : "copy revealed text";
  render();
}

modeCensorBtn.addEventListener("click", () => setMode("censor"));
modeRevealBtn.addEventListener("click", () => setMode("reveal"));

input.addEventListener("input", render);
input.addEventListener("paste", (event) => {
  const pasted = event.clipboardData?.getData("text") || "";
  if (mode === "censor" && looksCensored(pasted)) {
    // let the paste land first, then flip
    setTimeout(() => setMode("reveal"), 0);
  }
});

copyBtn.addEventListener("click", async () => {
  const label = mode === "censor" ? "copy markup" : "copy revealed text";
  try {
    await navigator.clipboard.writeText(output.value);
    copyBtn.textContent = "copied";
  } catch {
    output.select();
    copyBtn.textContent = "selected — copy it";
  }
  setTimeout(() => (copyBtn.textContent = label), 1600);
});

document.getElementById("reveal-all").addEventListener("click", () => {
  preview.querySelectorAll(".spoiler").forEach((b) => b.classList.add("revealed"));
});
document.getElementById("hide-all").addEventListener("click", () => {
  preview.querySelectorAll(".spoiler").forEach((b) => b.classList.remove("revealed"));
});

render();
