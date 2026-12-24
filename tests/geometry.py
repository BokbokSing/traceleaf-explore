"""Regression test for two saved artifacts. No renderer code is imported by the application from tests."""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from render import chromium_path

FORCE, BUNDLE = "42f5db75cfcc", "74da761a4571"


def check(page, url):
    page.goto(url)
    page.wait_for_timeout(650)
    chart = page.frames[-1]
    record = chart.evaluate("""() => {
    const pts=new Map([...document.querySelectorAll('circle')].filter(d=>d.__data__?.data?.id).map(d=>[d.__data__.data.id,new DOMPoint(0,0).matrixTransform(d.getCTM())]));
    const paths=[...document.querySelectorAll('path')].filter(p=>p.__data__?.source?.id);
    if(!pts.size || !paths.length)throw Error('Empty');
    let max=0;
    const unique=new Set;
    for(const p of paths){
      const d=p.__data__;
      unique.add(d.source.id+'>'+d.target.id)
      for(const [k,i] of [[d.source.id,0],[d.target.id,p.getTotalLength()]]){
         const xy=p.getPointAtLength(i).matrixTransform(p.getCTM()), q=pts.get(k);
         max=Math.max(max, Math.hypot(q.x-xy.x,q.y-xy.y))
      }
    }
    let bad=0;
    const ns=[...document.querySelectorAll('circle')].filter(d=>d.__data__?.data?.id);
    for(const node of ns){
      const id=node.__data__.data.id;
      node.dispatchEvent(new PointerEvent('pointerenter'));
      for(const p of paths){
        const d=p.__data__;
        const wanted=d.target.id===id?'#1aa6a6':d.source.id===id?'#e67e22':'#8a8a8a';
        if(p.getAttribute('stroke')!==wanted)bad++;
      }
      node.dispatchEvent(new PointerEvent('pointerleave'));
    }
    return {nodes:pts.size,links:paths.length,distinct:unique.size,max_error:max,highlight_checks:pts.size*paths.length,wrong_colors:bad};
    }""")
    print(record, flush=True)
    assert record["nodes"] == 60 and record["links"] == record["distinct"] == 418
    assert record["max_error"] < 0.01 and record["wrong_colors"] == 0
    return record


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chromium_path(), chromium_sandbox=True)
        page = browser.new_page(viewport={"width": 900, "height": 540})
        check(page, "http://127.0.0.1:4178/api/runs/" + BUNDLE + "/frame")
        browser.close()
