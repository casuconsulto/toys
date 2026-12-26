"use strict";

const input = document.getElementById("input");
const output = document.getElementById("output");
const preview = document.getElementById("preview");
const count = document.getElementById("count");
const over = document.getElementById("over");
const copyBtn = document.getElementById("copy");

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

function render() {
  const text = input.value;
  const markup = wrap(text);
  output.value = markup;
  count.textContent = `${markup.length} / 2000`;
  over.hidden = markup.length <= 2000;

  preview.textContent = "";
  for (const c of graphemes(text)) {
    if (c === "\n") {
      preview.appendChild(document.createTextNode("\n"));
      continue;
    }
    const block = document.createElement("button");
    block.type = "button";
    block.className = "spoiler";
    block.textContent = c === " " ? "\u00a0" : c;
    block.setAttribute("aria-label", "spoiler, click to reveal");
    block.addEventListener("click", () => {
      const revealed = block.classList.toggle("revealed");
      block.setAttribute(
        "aria-label",
        revealed ? `revealed: ${c === " " ? "space" : c}` : "spoiler, click to reveal"
      );
    });
    preview.appendChild(block);
  }
  if (!text) {
    const empty = document.createElement("span");
    empty.textContent = "nothing to censor yet.";
    preview.appendChild(empty);
  }
}

input.addEventListener("input", render);

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(output.value);
    copyBtn.textContent = "copied";
  } catch {
    output.select();
    copyBtn.textContent = "selected — copy it";
  }
  setTimeout(() => (copyBtn.textContent = "copy markup"), 1600);
});

document.getElementById("reveal-all").addEventListener("click", () => {
  preview.querySelectorAll(".spoiler").forEach((b) => b.classList.add("revealed"));
});
document.getElementById("hide-all").addEventListener("click", () => {
  preview.querySelectorAll(".spoiler").forEach((b) => b.classList.remove("revealed"));
});

render();
