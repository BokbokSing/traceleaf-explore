import { bounds, link, type Item } from "./store";
export async function exportPng(world: HTMLElement, items: Item[]) {
  const { toPng } = await import("html-to-image");
  const b = bounds(items.filter((i) => !i.attach)),
    w = b.w + 100,
    h = b.h + 140;
  const wrap = document.createElement("div");
  Object.assign(wrap.style, {
    width: w + "px",
    height: h + "px",
    background: getComputedStyle(document.documentElement).getPropertyValue(
      "--desk",
    ),
    overflow: "hidden",
    position: "relative",
  });
  const clone = world.cloneNode(true) as HTMLElement;
  Object.assign(clone.style, {
    transform: "none",
    left: 50 - b.x + "px",
    top: 80 - b.y + "px",
  });
  wrap.append(clone);
  const originals = world.querySelectorAll("canvas");
  clone.querySelectorAll("canvas").forEach((cv, k) => {
    const img = new Image();
    img.src = originals[k].toDataURL();
    img.style.width = "100%";
    cv.replaceWith(img);
  });
  clone.querySelectorAll("iframe").forEach((f) => {
    const img = new Image();
    img.src = link(f.closest("article")!.dataset.run!) + "/file/preview.png";
    img.className = "viz";
    f.replaceWith(img);
  });
  const ids = new Set(items.map((i) => i.id));
  clone.querySelectorAll<HTMLElement>("[data-run]").forEach((node) => {
    if (!ids.has(node.dataset.run!)) node.remove();
  });
  clone
    .querySelectorAll(
      ".curl,.selectionFrame,.hoverPorts,.marquee,.textLayer,.linkHandle,.hitPath,.links > path,.passageTools,.suggestActions,.pageEdge,.foot button,.charthead button:not(.badge),.readhead button,.areabar button,.areabar select,.ask,.readtools,.turn",
    )
    .forEach((n) => n.remove());
  clone
    .querySelectorAll(".chosen,.live,.selected")
    .forEach((n) => n.classList.remove("chosen", "live", "selected"));
  const temp = document.createElement("div");
  Object.assign(temp.style, { position: "fixed", left: "-100000px", top: "0" });
  temp.append(wrap);
  document.body.append(temp);
  try {
    await Promise.all(
      Array.from(clone.querySelectorAll("img")).map((i) => i.decode()),
    );
    const a = document.createElement("a");
    a.href = await toPng(wrap, {
      pixelRatio: Math.min(2, 6000 / Math.max(w, h)),
      skipFonts: true,
    });
    a.download = "traceleaf.png";
    a.click();
  } finally {
    temp.remove();
  }
}
