"""Generic HTML renderer. No query-, visualization- or layout-specific branches."""

import json
import os
import re
import secrets
import subprocess
import sys
import tempfile
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent


@lru_cache
def library(name):
    location = HERE / "web/node_modules" / name
    if not location.exists():
        raise RuntimeError("Run npm ci in web/ to install the local chart libraries.")
    return location.read_text()


# Only send public row identifiers on a user gesture. The parent independently
# checks the active frame and local catalog. The frame retains its opaque origin.
SELECTION = """
(() => {
 const send = fields => parent.postMessage({channel:'canvas-selection',...fields},'*')
 addEventListener('keydown', e => {if(e.isTrusted && e.key==='Escape')send({exit:true})})
 addEventListener('click', e => {
  if(!e.isTrusted || e.defaultPrevented)return
  const ids=new Set()
  function add(id){
    if(typeof id==='string' && id.length<=5000)
      for(const k of id.split(',')) if(k.trim() && ids.size<320) ids.add(k.trim())
  }
  function row(d){
    if(typeof d==='string')add(d)
    else if(d){
      add(d.work_id);add(d.id)
      if(Array.isArray(d.work_ids))d.work_ids.slice(0,320).forEach(add)
    }
  }
  let relation=false
  function inspect(el){
    add(el.getAttribute?.('data-work-id'))
    const d=el.__data__
    if(d?.source && d?.target){
      row(d.source);row(d.target)
      relation=ids.size===2
    }else{
      row(d);row(d?.data)
    }
  }
  for(const el of e.composedPath()){
    inspect(el)
    if(ids.size)break
  }
  // Some renderers make thin SVG strokes transparent to pointer events.
  // Test the painted geometry on a click without changing the original layout.
  if(!ids.size && e.target instanceof SVGElement){
    const svg=e.target.closest('svg')
    const point=new DOMPoint(e.clientX,e.clientY)
    const shapes=svg?.querySelectorAll('path,line,polyline,polygon,ellipse,circle')||[]
    for(let k=shapes.length-1;k>=Math.max(0,shapes.length-5000);k--){
      const el=shapes[k]
      if(!el.__data__&&!el.hasAttribute('data-work-id'))continue
      const ctm=el.getScreenCTM()
      if(!ctm || !el.isPointInStroke(point.matrixTransform(ctm.inverse())))continue
      const style=getComputedStyle(el)
      if(style.stroke==='none'||style.visibility==='hidden'||+style.strokeOpacity===0||+style.opacity===0)continue
      inspect(el)
      if(ids.size)break
    }
  }
  if(ids.size)send({ids:[...ids],relation,add:e.shiftKey||e.metaKey||e.ctrlKey})
 })
})()
"""


def pack(js, data):
    banned = r"\b(fetch|XMLHttpRequest|WebSocket|Worker|importScripts|import|postMessage|location|navigator|eval|(?-i:Function)|localStorage|sessionStorage|indexedDB|window\.open)\b|</script|<iframe"
    if re.search(banned, js, re.IGNORECASE):
        raise ValueError(
            "Use offline DOM operations only, with no dynamic code, imports, storage or browser navigation."
        )
    token = secrets.token_hex(16)
    csp = f"default-src 'none'; script-src 'nonce-{token}'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'"
    parts = [library("d3/dist/d3.min.js")]
    if re.search(r"\bPlot\b", js):
        parts.append(library("@observablehq/plot/dist/plot.umd.min.js"))
    data_js = json.dumps(data, ensure_ascii=True, allow_nan=False).replace(
        "<", r"\u003c"
    )
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{csp}">
<meta name="referrer" content="no-referrer"><style>
*{{box-sizing:border-box}}body{{margin:0;background:#fff;color:#18322f;font:14px system-ui,sans-serif}}
#viz{{position:relative;width:100%;height:100vh;overflow:auto}}
svg{{display:block;max-width:100%;height:auto}}button,select,input{{font:inherit}}button{{cursor:pointer}}
</style></head><body><div id="viz"></div>
<script nonce="{token}">{chr(10).join(parts)}</script>
<script nonce="{token}">{SELECTION};\n{(HERE / "vector.js").read_text(encoding="utf8")}</script>
<script nonce="{token}">
(function(root,data,width,height){{'use strict';
{js}
}})(document.getElementById('viz'),{data_js},900,540);
</script></body></html>"""


def chromium_path():
    configured = os.environ.get("CANVAS_CHROME")
    if configured:
        return configured
    browser_cache = Path(
        os.environ.get("PLAYWRIGHT_BROWSERS_PATH", Path.home() / ".cache/ms-playwright")
    )
    for file in sorted(
        browser_cache.glob("chromium-*/chrome-linux*/chrome"),
        reverse=True,
    ):
        if file.is_file():
            return str(file)
    return None


def mount_offline_frame(page, source):
    """Serve two in-memory documents. All other requests stay blocked."""
    # A real document URL for the parent also avoids the Chromium 1260 crash
    # when an empty about:blank page creates an opaque srcdoc child.
    base = "https://traceleaf.invalid/"
    documents = {
        base: '<!doctype html><body style="margin:0"><iframe style="width:900px;height:540px;border:0" sandbox="allow-scripts" src="/chart"></iframe></body>',
        base + "chart": source,
    }

    def serve(route):
        request = route.request
        if request.resource_type == "document" and request.url in documents:
            return route.fulfill(
                content_type="text/html; charset=utf-8", body=documents.pop(request.url)
            )
        return route.abort()

    page.route("**/*", serve)
    page.goto(base)
    if documents:
        raise ValueError("Offline chart frame did not load.")


def inspect_frame(source, png, exe):
    from playwright.sync_api import sync_playwright

    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=exe or None,
            chromium_sandbox=True,
            env={"PATH": "/usr/bin:/bin", "HOME": os.environ["HOME"]},
        )
        try:
            page = browser.new_page(
                viewport={"width": 900, "height": 540}, offline=True
            )
            page.set_default_timeout(6000)
            page.on("pageerror", lambda e: errors.append(e.message[:350]))
            mount_offline_frame(page, source)
            page.wait_for_timeout(760)
            frame = page.frames[-1]
            stats = frame.evaluate("""() => {
              const v=document.querySelector('#viz'); if (!v) return {};
              const marks=[...v.querySelectorAll('path,circle,rect,text,line,polygon,polyline,canvas,ellipse,image')];
              const count=marks.filter(m=>{let r=m.getBoundingClientRect();return (r.width||r.height)&& r.right>0&&r.bottom>0&&r.left<900&&r.top<540}).length;
              const samples=[...v.querySelectorAll('text')].slice(0,16).map(t=>t.textContent.slice(0,48));
              const outside=[...v.querySelectorAll('svg text')].filter(t=>{
                  let r=t.getBoundingClientRect();
                  if(!r.width||!r.height||!t.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;
                  return r.left<-3||r.right>903||r.top<-3||r.bottom>543;
              }).slice(0,4).map(t=>{
                  const r=t.getBoundingClientRect();
                  return {label:t.textContent.trim().slice(0,48),
                    bounds:[r.left,r.top,r.right,r.bottom].map(Math.round)};
              });
              // Only compare horizontal, visible text. Ignore identical halo copies.
              // Bound the pair scan even for a large generated scene.
              const labels=[],covered=[];
              for(const el of v.querySelectorAll('svg text')){
                  if(labels.length>=250)break;
                  if(el.closest('defs,clipPath,mask,symbol') || !el.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
                  const m=el.getScreenCTM(),r=el.getBoundingClientRect();
                  if(!m||Math.abs(m.b)>0.001||Math.abs(m.c)>0.001||r.width<3||r.height<5)continue;
                  if(r.bottom<=0||r.right<=0||r.left>=900||r.top>=540)continue;
                  const text=el.textContent.trim();
                  if(!text)continue;
                  labels.push({r,text});
                  // A later opaque panel may hide labels without changing SVG bounds.
                  if(covered.length<3){
                      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
                      if(hit instanceof SVGRectElement &&
                         el.compareDocumentPosition(hit) & Node.DOCUMENT_POSITION_FOLLOWING){
                          const style=getComputedStyle(hit);
                          if(style.fill.startsWith('rgb(') && +style.fillOpacity===1 && +style.opacity===1)
                              covered.push(text.slice(0,48));
                      }
                      if(hit instanceof HTMLElement && !hit.contains(el)){
                          for(let h=hit;h && !h.contains(el);h=h.parentElement){
                              const style=getComputedStyle(h);
                              if(style.backgroundColor.startsWith('rgb(') && +style.opacity===1){
                                  covered.push(text.slice(0,48));
                                  break;
                              }
                          }
                      }
                  }
              }
              const overlaps=[];
              for(let i=0;i<labels.length && overlaps.length<3;i++){
                  const {r:a,text:x}=labels[i];
                  for(let j=0;j<i && overlaps.length<3;j++){
                      const {r:b,text:y}=labels[j];
                      if(x===y)continue;
                      const w=Math.min(a.right,b.right)-Math.max(a.left,b.left);
                      const h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
                      if(w>0.5*Math.min(a.width,b.width)&&h>0.55*Math.min(a.height,b.height)){
                          overlaps.push([x.slice(0,42),y.slice(0,42)]);
                      }
                  }
              }
              const targets=[...v.querySelectorAll('svg *')].filter(el=>el.__on?.some(o=>['pointerenter','mouseenter','mouseover','pointerover','mousemove','pointermove','mousedown'].includes(o.type))).slice(0,250);
              const tested=targets.filter(t=>{const b=t.getBoundingClientRect();return b.width>1&&b.height>1});
              // A long caption can run across several disjoint interactive marks.
              // A label contained by a single mark is a common intentional design.
              const rects=tested.filter(t=>t instanceof SVGRectElement).map(t=>t.getBoundingClientRect());
              const crossing=labels.filter(({r})=>{
                  const intersect=rects.filter(b=>
                      Math.min(b.right,r.right)-Math.max(b.left,r.left)>Math.max(6,b.width*0.5) &&
                      Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)>r.height*0.6);
                  return intersect.length>1 &&
                      Math.min(...intersect.map(b=>b.right))<=Math.max(...intersect.map(b=>b.left));
              }).slice(0,3).map(({text})=>text.slice(0,48));
              const hit=tested.filter(t=>{
                  const r=t.getBoundingClientRect(),h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
                  return t.contains(h) || (h&&h.__on?.some(o=>['pointermove','mousemove'].includes(o.type)));
              }).length;
              return {visible:count, marks:marks.length, text:samples,outside,overlaps,covered,crossing,event_targets:tested.length,hit,
                 invalid:/\\b(NaN|undefined|Infinity)\\b/.test(v.innerText)||
                 [...v.querySelectorAll('[d],[x],[cx],[transform]')].some(e=>[...e.attributes].some(a=>/NaN|Infinity/.test(a.value))),
                 controls:v.querySelectorAll('button,input,select').length,
                 scroll_height:v.scrollHeight,scroll_width:v.scrollWidth};
            }""")
            if errors:
                raise ValueError(" | ".join(errors[:3]))
            if not stats.get("visible") or stats["invalid"]:
                raise ValueError("Empty or invalid render. " + str(stats)[:550])
            if stats["event_targets"] >= 3 and stats["hit"] == 0:
                raise ValueError(
                    "All sampled interactive SVG elements are unreachable by the pointer. Remove any covering shape, move background behind marks and set decorative elements to pointer-events none."
                )
            if stats["outside"]:
                raise ValueError(
                    "Text outside the display. Bounds are [left,top,right,bottom] in a 900x540 viewport. "
                    "Reduce the layout footprint or move secondary details to hover: "
                    + str(stats["outside"])
                )
            if stats["overlaps"]:
                raise ValueError(
                    "Overlapping SVG text. Reserve separate space for labels and controls, "
                    "or move details to hover. Colliding pairs: "
                    + str(stats["overlaps"])
                )
            if stats["covered"]:
                raise ValueError(
                    "Opaque panels cover SVG labels. Leave space for tick labels and axes, "
                    "move the panels away from the plot or reduce the plot area. Hidden labels: "
                    + str(stats["covered"])
                )
            if stats["crossing"]:
                raise ValueError(
                    "Text crosses several interactive rectangles. Reserve separate space for "
                    "captions, shrink the plot and position labels outside the marks: "
                    + str(stats["crossing"])
                )
            page.screenshot(path=png)
            return stats
        finally:
            browser.close()


def verify(html, folder):
    # Run the browser checker in its own process to bound hangs in generated JS.
    with tempfile.TemporaryDirectory() as home:
        src = Path(home) / "input"
        src.write_text(html)
        try:
            ps = subprocess.run(
                [
                    sys.executable,
                    str(Path(__file__).resolve()),
                    str(src),
                    str(folder / "preview.png"),
                    chromium_path() or "",
                ],
                timeout=22,
                check=False,
                env={
                    "PATH": "/usr/bin:/bin",
                    "HOME": home,
                    "PLAYWRIGHT_BROWSERS_PATH": os.getenv(
                        "PLAYWRIGHT_BROWSERS_PATH",
                        str(Path.home() / ".cache/ms-playwright"),
                    ),
                },
                capture_output=True,
                text=True,
            )
        except subprocess.TimeoutExpired:
            raise ValueError(
                "Page timed out. Bound all computation and render promptly."
            ) from None
        if ps.returncode:
            raise ValueError("Browser check: " + ps.stderr[-700:])
        return json.loads(ps.stdout)


if __name__ == "__main__":
    from playwright.sync_api import Error as PlaywrightError

    try:
        print(
            json.dumps(
                inspect_frame(Path(sys.argv[1]).read_text(), sys.argv[2], sys.argv[3])
            )
        )
    except (OSError, ValueError, RuntimeError, PlaywrightError) as exc:
        print(str(exc)[:650], file=sys.stderr)
        sys.exit(1)
