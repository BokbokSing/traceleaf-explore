// Adapted from the desk's sheetCurve model. Integrate constant-length paper
// strips around the spine. A live HTML page stays underneath the temporary mesh.
export function bendPage(book: HTMLElement, dir: number) {
  const spread = book.querySelector<HTMLElement>(".leaves")!;
  const face = spread.children[dir > 0 ? 1 : 0] as HTMLElement;
  const width = face.offsetWidth,
    height = spread.offsetHeight;
  const strips = 22,
    step = width / strips;
  const overlay = document.createElement("div");
  overlay.className = "curl";
  overlay.setAttribute("aria-hidden", "true");
  overlay.inert = true;
  overlay.style.top = spread.offsetTop + "px";
  overlay.style.height = height + "px";
  book.querySelector(".curl")?.remove();
  const parts = Array.from({ length: strips }, (_, i) => {
    const strip = document.createElement("div");
    const col = dir > 0 ? i : strips - 1 - i;
    strip.style.width = step + 0.65 + "px";
    strip.style.transformOrigin = dir > 0 ? "left center" : "right center";
    strip.style.left = dir > 0 ? "50%" : "calc(50% - " + (step + 0.65) + "px)";
    const inner = face.cloneNode(true) as HTMLElement;
    inner.style.cssText =
      "position:absolute;inset:0 auto 0 0;animation:none;width:" +
      width +
      "px;transform:translateX(" +
      -col * step +
      "px);height:100%";
    strip.append(inner);
    overlay.append(strip);
    return strip;
  });
  book.append(overlay);
  face.style.visibility = "hidden";
  function draw(progress: number) {
    let x = 0,
      z = 0;
    const t = Math.PI * progress,
      turn = Math.sin(t);
    overlay.style.filter =
      "drop-shadow(" +
      -dir * turn * 9 +
      "px 3px " +
      turn * 14 +
      "px rgb(0 0 0 / " +
      0.24 * turn +
      "))";
    parts.forEach((strip, index) => {
      const u = (index + 0.5) / strips;
      const a = t - 0.78 * turn * Math.cos(Math.PI * u);
      strip.style.transform =
        "translate3d(" +
        dir * x +
        "px,0," +
        z +
        "px) rotateY(" +
        -dir * a +
        "rad)";
      strip.style.filter = "brightness(" + (1 - 0.17 * Math.sin(a)) + ")";
      x += step * Math.cos(a);
      z += step * Math.sin(a);
    });
  }
  function release(from: number, advance: boolean) {
    const started = performance.now();
    const finish = () => {
      face.style.visibility = "";
      overlay.remove();
    };
    function frame(time: number) {
      if (!overlay.isConnected) {
        finish();
        return;
      }
      const t = Math.min(1, (time - started) / 300);
      draw(from + ((advance ? 1 : 0) - from) * t * t * (3 - 2 * t));
      if (t < 1) requestAnimationFrame(frame);
      else finish();
    }
    requestAnimationFrame(frame);
  }
  return { draw, release };
}
