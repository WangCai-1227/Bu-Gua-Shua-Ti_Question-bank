# -*- coding: utf-8 -*-
"""AI 配置页：402/401/429/500 精确报错；测试失败不覆盖已保存的可用配置。"""
import json, pathlib
from playwright.sync_api import sync_playwright

HTML = pathlib.Path(r'E:/Intersting project/不挂刷题/android-app/app/src/main/assets/www/index.html').resolve().as_uri()
KEY_GOOD = 'sk-good-0000000000000000000000000001'
KEY_BAD = 'sk-bad-00000000000000000000000000002'

BRIDGE = r"""
window.__bridge = window.__bridge || { store: '', writes: 0 };
window.AndroidBridge = {
  readAppData: function(){ return window.__bridge.store; },
  writeAppData: function(s){ window.__bridge.store = s; window.__bridge.writes++; return true; },
  saveFileBase64: function(){ return true; }, shareFileBase64: function(){ return true; },
  setTheme: function(){}, getLastSavedPath: function(){ return ''; }
};
"""

with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True)
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    ctx.add_init_script(BRIDGE)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    state = {'status': 402, 'body': '{"error":{"message":"Insufficient Balance","type":"unknown_error","param":null,"code":"invalid_request_error"}}', 'auth': '', 'payload': None}

    def handler(route):
        req = route.request
        state['auth'] = req.headers.get('authorization', '')
        state['payload'] = req.post_data
        if state['status'] == 200:
            route.fulfill(status=200, content_type='application/json',
                          body='{"id":"x","object":"chat.completion","choices":[{"index":0,"message":{"role":"assistant","content":"连接成功。"},"finish_reason":"stop"}]}')
        else:
            route.fulfill(status=state['status'], content_type='application/json', body=state['body'])

    pg.route('**/chat/completions', handler)
    pg.goto(HTML, wait_until='load')
    pg.wait_for_function("() => typeof dataStatus === 'function' && dataStatus().initialized === true", timeout=15000)
    pg.wait_for_timeout(300)
    pg.evaluate("navigate('ai')")
    pg.wait_for_timeout(300)

    def fill(url, model, key=None, vision=True):
        pg.evaluate("""([u,m,k,v]) => {
          document.getElementById('ai6Url').value = u;
          document.getElementById('ai6Model').value = m;
          if (k !== null) document.getElementById('ai6Key').value = k;
          document.getElementById('ai6Vision').checked = v;
        }""", [url, model, key, vision])

    def click_test():
        pg.locator('[data-act="ai:test"]').click()
        pg.wait_for_function("() => typeof ai6Job === 'undefined' || ai6Job === null", timeout=8000)
        pg.wait_for_timeout(350)

    def notice():
        return pg.locator('.v5-page .card.soft p').inner_text()

    def saved():
        return pg.evaluate("() => localStorage.getItem('bg_ai_cfg_v1')")

    # ---- 1. 402 余额不足：报错说清楚，且不写入本机 ----
    fill('https://api.deepseek.com', 'deepseek-flash', KEY_BAD, True)
    click_test()
    n = notice()
    print('402 notice:', n)
    assert 'HTTP 402' in n and '余额不足' in n and 'Insufficient Balance' in n, n
    assert state['auth'] == 'Bearer ' + KEY_BAD, state['auth']
    body = json.loads(state['payload'])
    assert body['model'] == 'deepseek-flash' and body['max_tokens'] == 128 and body.get('thinking') == {'type': 'disabled'}, body
    assert saved() is None, ('失败不应写入本机配置', saved())

    # ---- 2. 401 密钥无效 ----
    state.update(status=401, body='{"error":{"message":"Authentication Fails, Your api key is invalid","type":"authentication_error","param":null,"code":"invalid_request_error"}}')
    click_test()
    n = notice()
    print('401 notice:', n)
    assert 'HTTP 401' in n and '密钥无效' in n and 'Authentication Fails' in n, n
    assert saved() is None

    # ---- 3. 成功后保存 ----
    state.update(status=200, body='')
    fill('https://api.deepseek.com', 'deepseek-flash', KEY_GOOD, True)
    click_test()
    n = notice()
    print('200 notice:', n)
    assert '连接测试通过' in n, n
    sv = json.loads(saved())
    assert sv['key'] == KEY_GOOD and sv['model'] == 'deepseek-flash' and sv['baseUrl'] == 'https://api.deepseek.com' and sv['tested'] is True, sv

    # ---- 4. 已保存可用配置后，再输错密钥测试失败 → 原配置不被覆盖 ----
    state.update(status=402, body='{"error":{"message":"Insufficient Balance"}}')
    fill('https://api.deepseek.com', 'deepseek-flash', KEY_BAD, True)
    click_test()
    n = notice()
    print('402 again notice:', n)
    assert 'HTTP 402' in n and '余额不足' in n, n
    sv = json.loads(saved())
    assert sv['key'] == KEY_GOOD and sv['tested'] is True, ('失败的新密钥不应覆盖旧配置', sv)
    # 重新载入页面：恢复的是旧的好配置
    pg.reload(wait_until='load')
    pg.wait_for_function("() => typeof dataStatus === 'function' && dataStatus().initialized === true", timeout=15000)
    pg.wait_for_timeout(400)
    pg.evaluate("navigate('ai')")
    pg.wait_for_timeout(300)
    cur = pg.evaluate("() => ({key: ai6Session.key, tested: ai6Session.tested, ready: aiReady(), url: document.getElementById('ai6Url').value, model: document.getElementById('ai6Model').value})")
    print('after reload:', cur)
    assert cur['key'] == KEY_GOOD and cur['ready'] is True and cur['model'] == 'deepseek-flash', cur

    # ---- 5. 其他状态码文案 ----
    state.update(status=429, body='{"error":{"message":"Rate limit reached"}}')
    fill('https://api.deepseek.com', 'deepseek-flash', KEY_BAD, True)
    click_test()
    n = notice()
    print('429 notice:', n)
    assert 'HTTP 429' in n and '频繁' in n, n
    state.update(status=400, body='{"error":{"message":"Model Not Exist"}}')
    click_test()
    n = notice()
    print('400 notice:', n)
    assert 'HTTP 400' in n and 'Model Not Exist' in n, n
    print('errors:', errs)
    assert not errs, errs
    b.close()
print('AI ERROR MESSAGES OK')
