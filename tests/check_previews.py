"""Verify the actual rendered pixels of each preview in a desktop browser."""

import base64

from playwright.sync_api import expect


def check_previews(page):
    expect(page.locator(".runPreview.ready")).to_have_count(8)
    # Decoding and painting are separate. Wait for the next paint, not a fixed delay.
    page.evaluate(
        "() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(()=>resolve(true))))"
    )
    png = page.screenshot()
    counts = page.evaluate(
        """async encoded => {
        const bytes = Uint8Array.from(atob(encoded), x => x.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes],{type:'image/png'}));
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(bitmap,0,0);
        const scale = bitmap.width / innerWidth;
        bitmap.close();
        return Array.from(document.querySelectorAll('.runPreview.ready img'), image => {
            const box = image.getBoundingClientRect();
            if (box.y < 0 || box.bottom > innerHeight || !image.complete || !image.naturalWidth) return -1;
            const pixels = ctx.getImageData((box.x+10)*scale,(box.y+10)*scale,(box.width-20)*scale,(box.height-20)*scale).data;
            let count = 0;
            for(let i=0;i<pixels.length;i+=4) {
                if(Math.min(pixels[i],pixels[i+1],pixels[i+2])<225 && pixels[i+3]>240) count++;
            }
            return count;
        });
    }""",
        base64.b64encode(png).decode(),
    )
    assert len(counts) == 8 and min(counts) > 80, counts
    print("PASS all eight previews painted, non-white pixel counts", counts)
    return png
