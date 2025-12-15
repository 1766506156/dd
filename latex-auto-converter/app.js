const sourceEl = document.getElementById('source');
const previewEl = document.getElementById('preview');
const statusEl = document.getElementById('status');

const btnRender = document.getElementById('btnRender');
const btnClear = document.getElementById('btnClear');
const btnCopy = document.getElementById('btnCopy');
const btnExport = document.getElementById('btnExport');

const urlInput = document.getElementById('urlInput');
const btnFetch = document.getElementById('btnFetch');
const autoRender = document.getElementById('autoRender');
const stripHtml = document.getElementById('stripHtml');

marked.setOptions({
  gfm: true,
  breaks: true,
});

function setStatus(msg) {
  statusEl.textContent = msg || '';
}

function debounce(fn, waitMs) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), waitMs);
  };
}

function isProbablyHtml(text) {
  return /<\s*html[\s>]|<\s*body[\s>]|<\s*div[\s>]|<\s*p[\s>]/i.test(text);
}

function stripHtmlTags(html) {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || '';
}

function renderNow() {
  const raw = sourceEl.value || '';

  const html = marked.parse(raw);
  const sanitized = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
  });

  previewEl.innerHTML = sanitized;

  if (typeof renderMathInElement === 'function') {
    try {
      renderMathInElement(previewEl, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false },
          { left: '\\[', right: '\\]', display: true },
        ],
        throwOnError: false,
      });
    } catch (e) {
      setStatus('渲染公式时发生错误：' + (e && e.message ? e.message : String(e)));
      return;
    }
  }

  setStatus('已渲染（' + raw.length + ' 字符）');
}

const renderDebounced = debounce(() => {
  if (autoRender.checked) renderNow();
}, 300);

sourceEl.addEventListener('input', renderDebounced);
btnRender.addEventListener('click', () => renderNow());

btnClear.addEventListener('click', () => {
  sourceEl.value = '';
  previewEl.innerHTML = '';
  setStatus('已清空');
});

btnCopy.addEventListener('click', async () => {
  const html = previewEl.innerHTML || '';
  try {
    await navigator.clipboard.writeText(html);
    setStatus('已复制预览区 HTML 到剪贴板');
  } catch (e) {
    setStatus('复制失败：' + (e && e.message ? e.message : String(e)));
  }
});

btnExport.addEventListener('click', () => {
  const body = previewEl.innerHTML || '';
  const doc = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" /><title>Export</title></head><body>${body}</body></html>`;
  const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'export.html';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setStatus('已导出 export.html');
});

async function fetchFromUrl(url) {
  const u = url.trim();
  if (!u) {
    setStatus('请先输入 URL');
    return;
  }

  setStatus('正在抓取：' + u);
  btnFetch.disabled = true;

  try {
    const endpoints = [
      {
        name: 'server',
        url: '/.netlify/functions/fetch?url=' + encodeURIComponent(u),
      },
      {
        name: 'proxy',
        url:
          'https://api.allorigins.win/raw?url=' +
          encodeURIComponent(u),
      },
    ];

    let text = '';
    let lastErr = '';
    let used = '';

    for (const ep of endpoints) {
      try {
        const r = await fetch(ep.url);
        const t = await r.text();

        if (!r.ok) {
          lastErr = 'HTTP ' + r.status + ' ' + t;
          continue;
        }

        text = t;
        used = ep.name;
        break;
      } catch (e) {
        lastErr = e && e.message ? e.message : String(e);
      }
    }

    if (!text) {
      setStatus('抓取失败：' + lastErr);
      return;
    }

    let finalText = text;

    if (stripHtml.checked && isProbablyHtml(finalText)) {
      finalText = stripHtmlTags(finalText);
    }

    sourceEl.value = finalText;
    renderNow();
    setStatus(
      '已导入（' +
        finalText.length +
        ' 字符）' +
        (used === 'proxy' ? '（使用代理抓取）' : '')
    );
  } catch (e) {
    setStatus('抓取异常：' + (e && e.message ? e.message : String(e)));
  } finally {
    btnFetch.disabled = false;
  }
}

btnFetch.addEventListener('click', () => fetchFromUrl(urlInput.value));
urlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') fetchFromUrl(urlInput.value);
});

sourceEl.value =
  '这是欧拉公式：$e^{i\\pi}+1=0$\n\n块公式：\n\n$$\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}$$\n\n你也可以直接粘贴长文本，支持 Markdown：\n\n- 列表项 1\n- 列表项 2\n\n> 引用也可以。\n';

window.addEventListener('load', () => {
  renderNow();
});
