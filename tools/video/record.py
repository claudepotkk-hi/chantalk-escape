import asyncio, json, time, sys
from playwright.async_api import async_playwright
ROOT="file:///home/claude/chantalk-escape/index.html"
TAP = """document.addEventListener('pointerdown', e => { const d=document.createElement('div'); d.style.cssText='position:fixed;left:'+(e.clientX-22)+'px;top:'+(e.clientY-22)+'px;width:44px;height:44px;border-radius:50%;background:rgba(18,181,160,.35);border:3px solid rgba(18,181,160,.95);pointer-events:none;z-index:99999;transition:transform .55s ease-out, opacity .55s ease-out;'; document.documentElement.appendChild(d); requestAnimationFrame(()=>requestAnimationFrame(()=>{d.style.transform='scale(1.7)'; d.style.opacity='0'})); setTimeout(()=>d.remove(),700); }, true);"""
ZOOM = """document.addEventListener('DOMContentLoaded', () => { const st=document.createElement('style'); st.textContent='html{zoom:2} body{background:#0E2A33} #phone{max-width:none!important;height:100%!important;border-radius:0!important;box-shadow:none!important}'; document.head.appendChild(st); });"""
async def run(mode):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--autoplay-policy=no-user-gesture-required"])
        ctx = await b.new_context(viewport={"width":800,"height":1640}, device_scale_factor=1,
            record_video_dir=f"/home/claude/video/raw/{mode}", record_video_size={"width":800,"height":1640})
        await ctx.add_init_script(TAP)
        await ctx.add_init_script(ZOOM)
        pg = await ctx.new_page(); t0=time.time(); marks={}
        M=lambda k: marks.__setitem__(k, round(time.time()-t0,2))
        W=lambda s: pg.wait_for_timeout(int(s*1000))
        async def ok(): await pg.locator(".modal .btn-primary").click()
        async def modal_ok(wait):
            await pg.wait_for_selector(".modal", timeout=5000); await W(wait); await ok(); await W(0.6)
        async def choose(text, wait=2.6):
            await pg.locator(".choice", has_text=text).click(); await modal_ok(wait)
        await pg.goto(ROOT); M("start")
        await W(4.0); M("lock_end")
        await pg.click("text=찬톡 열기"); await W(1.2); M("terms")
        if mode=="A":
            await pg.locator(".more").nth(3).click(); await W(3.5)
            await pg.click(".check-all"); await W(1.2)
        else:
            r=pg.locator(".term-row .label"); await r.nth(0).click(); await W(.5); await r.nth(1).click(); await W(1.5)
        await pg.click("text=동의하고 시작하기"); M("list"); await W(2.0)
        # room1
        await pg.locator(".room-row").nth(0).click(); M("r1")
        await pg.wait_for_selector(".progress-dots", timeout=15000); await W(1.0); M("r1_q")
        if mode=="A": await pg.locator(".hint-btn").first.click(); await W(2.5)
        for s in ["sender","bait","link"]:
            await pg.locator(f'[data-spot="{s}"]').first.click(); await W(2.4 if mode=="A" else .5)
        await pg.wait_for_selector(".choice", state="visible"); await W(1.0)
        if mode=="A": M("r1_wrong"); await choose("링크 눌러서", 2.8)
        await choose("삭제한 뒤", 2.2 if mode=="A" else .6)
        await modal_ok(1.8 if mode=="A" else .4); M("r1_end")
        # room2
        await W(.8); await pg.locator(".room-row").nth(1).click(); M("r2")
        await pg.wait_for_selector("[data-link].pulse", timeout=15000); await W(1.2)
        await pg.locator("[data-link]").click(); M("survey")
        for i in range(3):
            await W(1.1 if mode=="A" else .4); await pg.locator(".opt").first.click()
        await pg.wait_for_selector(".fake-btn", timeout=5000); M("login"); await W(1.5)
        await pg.locator('[data-spot="url"]').click(); await W(2.6 if mode=="A" else .5)
        await pg.locator('[data-spot="pay"]').click(); await W(2.4 if mode=="A" else .5)
        await pg.wait_for_selector(".choice", state="visible"); await W(1.0)
        if mode=="A":
            await choose("반 애들 다 했다니까", 2.6)
            M("r2_last"); await pg.locator(".choice", has_text="찬톡 로고가").click()
            await pg.wait_for_selector(".modal", timeout=5000); await W(2.4); await ok(); await W(.6)
            await pg.wait_for_selector(".modal.crisis", timeout=5000); M("crisis"); await W(3.4); await ok(); await W(.8)
        await choose("전화로 진짜 보낸", 2.2 if mode=="A" else .6)
        await modal_ok(1.6 if mode=="A" else .4); M("r2_end")
        # room3
        await W(.8); await pg.locator(".room-row").nth(2).click(); M("r3")
        await pg.wait_for_selector(".panel .hint", timeout=15000); await W(1.2)
        await pg.locator(".play").click(); M("voice")
        await pg.wait_for_selector(".choice", state="visible", timeout=20000); M("voice_done"); await W(2.2 if mode=="A" else .5)
        await choose("직접 전화하거나", 3.0 if mode=="A" else .6)
        await modal_ok(1.6 if mode=="A" else .4); M("r3_end")
        # room4
        await W(.8); await pg.locator(".room-row").nth(3).click(); M("r4")
        await pg.wait_for_selector(".choice", state="visible", timeout=15000); await W(1.5)
        if mode=="A": await pg.locator(".hint-btn").first.click(); await W(2.6)
        await choose("차단·신고", 2.6 if mode=="A" else .6)
        await pg.wait_for_selector(".modal", timeout=5000); await W(1.4 if mode=="A" else .4); M("r4_end"); await ok()
        M("result"); await W(9.5 if mode=="A" else 3.0)
        for i in range(4 if mode=="A" else 3):
            await pg.evaluate("document.querySelector('.result').scrollBy({top:420,behavior:'smooth'})"); await W(1.6)
        M("end"); await W(.5)
        await ctx.close(); await b.close()
        json.dump(marks, open(f"/home/claude/video/raw/{mode}.json","w"), ensure_ascii=False)
        print(mode, marks)
asyncio.run(run(sys.argv[1]))
