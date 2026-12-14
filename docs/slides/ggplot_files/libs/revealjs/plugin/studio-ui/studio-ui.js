window.StudioUI = function () {
  return {
    id: 'StudioUI',
    init: function (deck) {
  if (window.location.search.includes("receiver")) return;
      const API = 'http://localhost:4201';
      const inWebviewFrame = window.parent !== window;

      let selectedItem = null;
      let isPresenting = false;
      let saveTimer = null;

      // 1. Dual-mode transport (Positron Webview postMessage bridge vs. standalone HTTP API)
      const postToHost = (payload, expectedResponseType) => {
        return new Promise((resolve, reject) => {
          const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
          const timer = setTimeout(() => {
            window.removeEventListener('message', handler);
            reject(new Error(`Timed out waiting for host response: ${expectedResponseType}`));
          }, 5000);

          const handler = (event) => {
            if (event.data && event.data.type === expectedResponseType && event.data.requestId === requestId) {
              clearTimeout(timer);
              window.removeEventListener('message', handler);
              resolve(event.data);
            }
          };
          window.addEventListener('message', handler);
          window.parent.postMessage({ ...payload, requestId }, '*');
        });
      };

      const getQmd = async () => {
        if (inWebviewFrame) {
          const res = await postToHost({ type: 'getQmd' }, 'qmdContent');
          return res.content;
        }
        const res = await fetch(`${API}/qmd`);
        const data = await res.json();
        return data.content;
      };

      const waitForRenderAndReload = async (prevMtime) => {
        if (inWebviewFrame) return;
        for (let i = 0; i < 40; i++) {
          await new Promise(r => setTimeout(r, 350));
          try {
            const res = await fetch('/__studio_render_mtime', { cache: 'no-store' });
            if (!res.ok) break;
            const { mtime } = await res.json();
            if (mtime && mtime > prevMtime) {
              if (!sessionStorage.getItem('studioJumpLast') && !sessionStorage.getItem('studioJumpSlide')) {
                sessionStorage.setItem('studioJumpSlide', String(deck.getIndices().h));
              }
              window.location.reload();
              return;
            }
          } catch {
            break;
          }
        }
      };

      const saveQmd = async (content) => {
        let prevMtime = 0;
        if (!inWebviewFrame) {
          try {
            const r = await fetch('/__studio_render_mtime', { cache: 'no-store' });
            if (r.ok) prevMtime = (await r.json()).mtime || 0;
          } catch {}
        }

        if (inWebviewFrame) {
          await postToHost({ type: 'saveQmd', content }, 'saveAck');
        } else {
          await fetch(`${API}/save`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
          });
        }
        const textarea = document.getElementById('studio-source-textarea');
        if (textarea) textarea.value = content;
        waitForRenderAndReload(prevMtime);
      };

      const scheduleSave = (fn) => {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          fn().catch(err => console.error('[Quarto Slide Editor] Sync error:', err));
        }, 450);
      };

      const splitSlides = (qmd) => {
        const match = qmd.match(/^(---[\s\S]*?---\s*)([\s\S]*)$/);
        if (!match) return { frontmatter: '', slides: [qmd] };
        const frontmatter = match[1];
        const body = match[2].trim();
        const slides = body ? body.split(/\n(?=#{1,2}\s)/) : [];
        return { frontmatter, slides };
      };

      const hasYamlTitle = () => Boolean(document.getElementById('title-slide'));

      // 2. Recursive HTML -> Quarto Markdown serializer
      const inlineHtmlToMd = (node) => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent;
        if (node.nodeType !== Node.ELEMENT_NODE) return '';

        const tag = node.tagName.toLowerCase();
        if (tag === 'ul' || tag === 'ol') return '';

        const inner = Array.from(node.childNodes).map(inlineHtmlToMd).join('');
        if (tag === 'strong' || tag === 'b') return inner.trim() ? `**${inner}**` : '';
        if (tag === 'em' || tag === 'i') return inner.trim() ? `*${inner}*` : '';
        if (tag === 'code') return inner.trim() ? `\`${inner}\`` : '';
        if (tag === 'a') {
          const href = node.getAttribute('href') || '';
          return inner.trim() ? `[${inner}](${href})` : '';
        }
        if (tag === 'br') return '\n';
        return inner;
      };

      const listToMarkdown = (listEl, depth = 0) => {
        const indent = '  '.repeat(depth);
        const isOrdered = listEl.tagName.toLowerCase() === 'ol';
        const lines = [];
        let num = 1;

        Array.from(listEl.children).forEach((li) => {
          if (li.tagName.toLowerCase() !== 'li') return;
          const marker = isOrdered ? `${num++}.` : '-';
          const textPart = Array.from(li.childNodes)
            .filter(n => !(n.nodeType === Node.ELEMENT_NODE && (n.tagName === 'UL' || n.tagName === 'OL')))
            .map(inlineHtmlToMd)
            .join('')
            .trim();

          if (textPart) lines.push(`${indent}${marker} ${textPart}`);

          Array.from(li.children).forEach((child) => {
            const cTag = child.tagName.toLowerCase();
            if (cTag === 'ul' || cTag === 'ol') {
              const sub = listToMarkdown(child, depth + 1);
              if (sub) lines.push(sub);
            }
          });
        });

        return lines.join('\n');
      };

      const domToMarkdown = (el) => {
        const tag = el.tagName.toLowerCase();
        if (tag === 'ul' || tag === 'ol') {
          return listToMarkdown(el, 0);
        }

        const blocks = [];
        Array.from(el.childNodes).forEach((node) => {
          if (node.nodeType === Node.TEXT_NODE) {
            const txt = node.textContent.trim();
            if (txt) blocks.push(txt);
            return;
          }
          if (node.nodeType !== Node.ELEMENT_NODE) return;

          const cTag = node.tagName.toLowerCase();
          if (cTag === 'ul' || cTag === 'ol') {
            const mdList = listToMarkdown(node, 0);
            if (mdList) blocks.push(mdList);
          } else if (cTag === 'blockquote') {
            const qText = Array.from(node.childNodes).map(inlineHtmlToMd).join('').trim();
            if (qText) {
              blocks.push(qText.split('\n').map(l => `> ${l.trim()}`).join('\n'));
            }
          } else {
            const line = inlineHtmlToMd(node).trim();
            if (line) blocks.push(line);
          }
        });

        return blocks.join('\n\n') || el.innerText.trim();
      };

      const replaceNthRawList = (slideSource, targetIdx, newListMd) => {
        const lines = slideSource.split('\n');
        let inFence = false;
        let inCallout = false;
        let inEditableDiv = false;
        let listCount = 0;
        let i = 0;

        while (i < lines.length) {
          const line = lines[i];
          if (/^```/.test(line.trim())) {
            inFence = !inFence;
            i++;
            continue;
          }
          if (inFence) {
            i++;
            continue;
          }
          if (/^:::\s*\{[^}]*\.callout/.test(line.trim())) {
            inCallout = true;
            i++;
            continue;
          }
          if (/^:::\s*\{[^}]*\.editable/.test(line.trim())) {
            inEditableDiv = true;
            i++;
            continue;
          }
          if (/^:::\s*$/.test(line.trim())) {
            inCallout = false;
            inEditableDiv = false;
            i++;
            continue;
          }

          if (!inCallout && !inEditableDiv && /^\s*(?:[-*+]|\d+\.)\s+/.test(line)) {
            const start = i;
            while (
              i < lines.length &&
              (/^\s*(?:[-*+]|\d+\.)\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && lines[i].trim() !== ''))
            ) {
              i++;
            }
            if (listCount === targetIdx) {
              const replacementLines = newListMd ? newListMd.split('\n') : [];
              lines.splice(start, i - start, ...replacementLines);
              return lines.join('\n');
            }
            listCount++;
            continue;
          }
          i++;
        }
        return slideSource;
      };

      // 3. Custom Confirmation Modal
      const confirmAction = (title, message, confirmLabel = 'Delete') => {
        return new Promise((resolve) => {
          const existing = document.getElementById('studio-confirm-overlay');
          if (existing) existing.remove();

          const overlay = document.createElement('div');
          overlay.id = 'studio-confirm-overlay';
          overlay.style.cssText = [
            'position:fixed', 'inset:0', 'background:rgba(0,0,0,0.6)',
            'z-index:20000', 'display:flex', 'align-items:center', 'justify-content:center',
            'font-family:system-ui,sans-serif'
          ].join(';');

          const box = document.createElement('div');
          box.style.cssText = [
            'background:#1e1e24', 'color:#f4f4f5', 'border:1px solid #3f3f46',
            'border-radius:12px', 'padding:20px 24px', 'max-width:400px', 'width:90%',
            'box-shadow:0 12px 36px rgba(0,0,0,0.5)'
          ].join(';');

          const h = document.createElement('h3');
          h.textContent = title;
          h.style.cssText = 'margin:0 0 8px 0;font-size:16px;font-weight:600;color:#fff;';

          const p = document.createElement('p');
          p.textContent = message;
          p.style.cssText = 'margin:0 0 18px 0;font-size:13px;line-height:1.5;color:#a1a1aa;';

          const btnRow = document.createElement('div');
          btnRow.style.cssText = 'display:flex;justify-content:flex-end;gap:10px;';

          const cancelBtn = document.createElement('button');
          cancelBtn.textContent = 'Cancel';
          cancelBtn.style.cssText = [
            'background:#2e2e38', 'color:#e4e4e7', 'border:1px solid #444',
            'border-radius:6px', 'padding:7px 14px', 'cursor:pointer', 'font-size:13px'
          ].join(';');

          const okBtn = document.createElement('button');
          okBtn.textContent = confirmLabel;
          okBtn.style.cssText = [
            'background:#dc2626', 'color:#fff', 'border:none',
            'border-radius:6px', 'padding:7px 14px', 'cursor:pointer', 'font-size:13px', 'font-weight:600'
          ].join(';');

          const cleanup = (result) => {
            document.removeEventListener('keydown', keyHandler);
            overlay.remove();
            resolve(result);
          };

          const keyHandler = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); cleanup(false); }
            if (e.key === 'Enter') { e.preventDefault(); cleanup(true); }
          };

          cancelBtn.onclick = () => cleanup(false);
          okBtn.onclick = () => cleanup(true);
          overlay.onclick = (e) => { if (e.target === overlay) cleanup(false); };

          btnRow.appendChild(cancelBtn);
          btnRow.appendChild(okBtn);
          box.appendChild(h);
          box.appendChild(p);
          box.appendChild(btnRow);
          overlay.appendChild(box);
          document.body.appendChild(overlay);
          document.addEventListener('keydown', keyHandler);
          okBtn.focus();
        });
      };

      // 4. Visual Styles
      const injectStyles = () => {
        if (document.getElementById('studio-native-styles')) return;
        const style = document.createElement('style');
        style.id = 'studio-native-styles';
        style.textContent = `
          body:not(.studio-presenting) .reveal .slides section .fragment {
            opacity: 1 !important;
            visibility: visible !important;
          }
          body:not(.studio-presenting) .reveal .slides section .editable,
          body:not(.studio-presenting) .reveal .slides section .studio-raw-list,
          body:not(.studio-presenting) .reveal .slides section .callout-body,
          body:not(.studio-presenting) .reveal .slides section h1,
          body:not(.studio-presenting) .reveal .slides section h2,
          body:not(.studio-presenting) #title-slide .title,
          body:not(.studio-presenting) #title-slide .subtitle,
          body:not(.studio-presenting) #title-slide .author,
          body:not(.studio-presenting) #title-slide .institute,
          body:not(.studio-presenting) #title-slide .quarto-title-institute {
            border-radius: 6px;
            transition: outline 0.12s ease, background 0.12s ease;
            cursor: text;
          }
          body:not(.studio-presenting) .reveal .slides section .cell {
            border-radius: 6px;
            transition: outline 0.12s ease;
            cursor: pointer;
          }
          body:not(.studio-presenting) .reveal .slides section img:not(.cell img):not(.slide-logo) {
            border-radius: 6px;
            cursor: move;
            user-select: none;
            -webkit-user-drag: none;
          }
          body:not(.studio-presenting) .reveal .slides section .editable:hover,
          body:not(.studio-presenting) .reveal .slides section .studio-raw-list:hover,
          body:not(.studio-presenting) .reveal .slides section .callout-body:hover,
          body:not(.studio-presenting) .reveal .slides section .cell:hover,
          body:not(.studio-presenting) .reveal .slides section img:not(.cell img):not(.slide-logo):hover,
          body:not(.studio-presenting) .reveal .slides section h1:hover,
          body:not(.studio-presenting) .reveal .slides section h2:hover,
          body:not(.studio-presenting) #title-slide .title:hover,
          body:not(.studio-presenting) #title-slide .subtitle:hover,
          body:not(.studio-presenting) #title-slide .author:hover,
          body:not(.studio-presenting) #title-slide .institute:hover,
          body:not(.studio-presenting) #title-slide .quarto-title-institute:hover {
            outline: 1px dashed rgba(37, 99, 235, 0.55);
          }
          body:not(.studio-presenting) .reveal .slides section .editable:focus,
          body:not(.studio-presenting) .reveal .slides section .studio-raw-list:focus,
          body:not(.studio-presenting) .reveal .slides section .callout-body:focus,
          body:not(.studio-presenting) .reveal .slides section .studio-selected-item,
          body:not(.studio-presenting) .reveal .slides section h1:focus,
          body:not(.studio-presenting) .reveal .slides section h2:focus,
          body:not(.studio-presenting) #title-slide .title:focus,
          body:not(.studio-presenting) #title-slide .subtitle:focus,
          body:not(.studio-presenting) #title-slide .author:focus,
          body:not(.studio-presenting) #title-slide .institute:focus,
          body:not(.studio-presenting) #title-slide .quarto-title-institute:focus {
            outline: 2px solid #2563eb !important;
            background: rgba(37, 99, 235, 0.04);
          }
          .reveal .slides section .columns {
            display: flex !important;
            align-items: flex-start !important;
            gap: 24px !important;
          }
          .reveal .slides section .column {
            flex: 1 1 0 !important;
            text-align: left !important;
          }
          .reveal .slides section blockquote {
            border-left: 4px solid #2563eb;
            padding: 8px 16px;
            margin: 12px 0;
            background: rgba(37, 99, 235, 0.06);
            font-style: italic;
            width: 90%;
          }
          body.studio-presenting #studio-format-bar,
          body.studio-presenting #studio-dock,
          body.studio-presenting #studio-source-drawer,
          body.studio-presenting #studio-img-gizmo {
            display: none !important;
          }
        `;
        document.head.appendChild(style);
      };

      // 5. Image Drag & Corner Resize Gizmo
      let activeImageEl = null;
      let activeImageIdx = null;
      let activeSlideIdx = null;

      const hideImageGizmo = () => {
        const gizmo = document.getElementById('studio-img-gizmo');
        if (gizmo) gizmo.style.display = 'none';
        activeImageEl = null;
        activeImageIdx = null;
        activeSlideIdx = null;
      };

      const updateImageGizmoPosition = () => {
        const gizmo = document.getElementById('studio-img-gizmo');
        if (!gizmo || !activeImageEl || isPresenting) return;
        const rect = activeImageEl.getBoundingClientRect();
        gizmo.style.display = 'block';
        gizmo.style.left = `${rect.left}px`;
        gizmo.style.top = `${rect.top}px`;
        gizmo.style.width = `${rect.width}px`;
        gizmo.style.height = `${rect.height}px`;
      };

      const persistImageGeometry = async (imgEl, slideIdx, imgIdx) => {
        const slideSec = imgEl.closest('section');
        if (!slideSec) return;
        const scale = typeof deck.getScale === 'function' ? deck.getScale() : 1;
        const secRect = slideSec.getBoundingClientRect();
        const imgRect = imgEl.getBoundingClientRect();

        const left = Math.max(0, Math.round((imgRect.left - secRect.left) / scale));
        const top = Math.max(0, Math.round((imgRect.top - secRect.top) / scale));
        const width = Math.max(60, Math.round(imgRect.width / scale));

        const qmd = await getQmd();
        const { frontmatter, slides } = splitSlides(qmd);
        if (!slides[slideIdx]) return;

        let counter = 0;
        slides[slideIdx] = slides[slideIdx].replace(
          /(!\[[^\]]*\]\([^)]+\))(?:\{[^}]*\})?/g,
          (full, imgMarkdown) => {
            const isMatch = counter === imgIdx;
            counter++;
            return isMatch
              ? `${imgMarkdown}{.absolute top="${top}" left="${left}" width="${width}"}`
              : full;
          }
        );
        await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
      };

      const buildImageGizmo = () => {
        if (document.getElementById('studio-img-gizmo')) return;
        const gizmo = document.createElement('div');
        gizmo.id = 'studio-img-gizmo';
        gizmo.style.cssText = [
          'position:fixed', 'border:2px solid #2563eb', 'pointer-events:none',
          'z-index:9990', 'display:none', 'box-sizing:border-box'
        ].join(';');

        const handle = document.createElement('div');
        handle.title = 'Drag corner to scale image';
        handle.style.cssText = [
          'position:absolute', 'right:-7px', 'bottom:-7px', 'width:14px', 'height:14px',
          'background:#2563eb', 'border:2px solid #fff', 'border-radius:3px',
          'cursor:nwse-resize', 'pointer-events:auto', 'box-shadow:0 2px 6px rgba(0,0,0,0.35)'
        ].join(';');

        const badge = document.createElement('div');
        badge.style.cssText = [
          'position:absolute', 'top:-22px', 'left:0', 'background:#2563eb', 'color:#fff',
          'font-family:system-ui,sans-serif', 'font-size:10px', 'padding:2px 6px',
          'border-radius:4px', 'white-space:nowrap'
        ].join(';');
        badge.textContent = 'Drag image to move • Corner to scale';

        handle.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!activeImageEl) return;

          const startX = e.clientX;
          const startRect = activeImageEl.getBoundingClientRect();
          const scale = typeof deck.getScale === 'function' ? deck.getScale() : 1;
          const startWidthLogical = startRect.width / scale;

          const slideSec = activeImageEl.closest('section');
          const secRect = slideSec.getBoundingClientRect();
          if (!activeImageEl.classList.contains('absolute')) {
            activeImageEl.style.position = 'absolute';
            activeImageEl.style.left = `${Math.round((startRect.left - secRect.left) / scale)}px`;
            activeImageEl.style.top = `${Math.round((startRect.top - secRect.top) / scale)}px`;
            activeImageEl.style.margin = '0';
            activeImageEl.style.maxWidth = 'none';
            activeImageEl.style.maxHeight = 'none';
          }

          const onMove = (moveEv) => {
            const dx = (moveEv.clientX - startX) / scale;
            const newW = Math.max(60, Math.round(startWidthLogical + dx));
            activeImageEl.style.width = `${newW}px`;
            activeImageEl.style.height = 'auto';
            updateImageGizmoPosition();
          };

          const onUp = async () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
            if (activeImageEl && activeSlideIdx !== null && activeImageIdx !== null) {
              await persistImageGeometry(activeImageEl, activeSlideIdx, activeImageIdx);
            }
          };

          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        });

        gizmo.appendChild(badge);
        gizmo.appendChild(handle);
        document.body.appendChild(gizmo);
      };

      const clearHighlights = () => {
        document.querySelectorAll('.studio-selected-item').forEach(el => {
          el.classList.remove('studio-selected-item');
        });
        hideImageGizmo();
      };

      // 6. Toggle Fragment wrapper
      const toggleFragmentOnSelection = async () => {
        if (isPresenting) return;
        if (!selectedItem || (selectedItem.type !== 'editable' && selectedItem.type !== 'rawlist')) {
          alert('Click inside a bullet list or text block first, then click Fragment.');
          return;
        }

        const qmd = await getQmd();
        const { frontmatter, slides } = splitSlides(qmd);
        const hIdx = deck.getIndices().h;
        const contentIdx = hasYamlTitle() ? hIdx - 1 : hIdx;
        if (!slides[contentIdx]) return;

        if (selectedItem.type === 'editable') {
          let counter = 0;
          slides[contentIdx] = slides[contentIdx].replace(
            /(:::\s*\{)([^}]*\.editable[^}]*)(\}\n[\s\S]*?\n:::)/g,
            (full, open, attrs, rest) => {
              const isMatch = counter === selectedItem.index;
              counter++;
              if (!isMatch) return full;
              if (/\.fragment/.test(attrs)) {
                const cleaned = attrs
                  .replace(/\.fragment\b/g, '')
                  .replace(/\.fade-in-then-semi-out\b/g, '')
                  .replace(/\s+/g, ' ')
                  .trim();
                return `${open}${cleaned}${rest}`;
              }
              return `${open}.fragment .fade-in-then-semi-out ${attrs.trim()}${rest}`;
            }
          );
        } else if (selectedItem.type === 'rawlist' && selectedItem.el) {
          const fragParent = selectedItem.el.closest('.fragment');
          const listMd = domToMarkdown(selectedItem.el);
          if (fragParent) {
            const escaped = listMd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const fragRegex = new RegExp(`:::\\s*\\{[^}]*\\.fragment[^}]*\\}\\n(${escaped})\\n:::`, 'm');
            if (fragRegex.test(slides[contentIdx])) {
              slides[contentIdx] = slides[contentIdx].replace(fragRegex, '$1');
            }
          } else {
            slides[contentIdx] = replaceNthRawList(
              slides[contentIdx],
              selectedItem.index,
              `::: {.fragment .fade-in-then-semi-out}\n${listMd}\n:::`
            );
          }
        }

        await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
      };

      // 7. Formatting & Indentation Commands
      const applyFormatCommand = (cmd) => {
        if (isPresenting) return;
        if (cmd === 'fragment') {
          toggleFragmentOnSelection();
          return;
        }

        const active = document.activeElement;
        if (!active || !active.isContentEditable) {
          alert('Click inside a text, list, or callout block first to format text.');
          return;
        }

        if (cmd === 'bold') {
          document.execCommand('bold', false, null);
        } else if (cmd === 'italic') {
          document.execCommand('italic', false, null);
        } else if (cmd === 'code') {
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
            const range = sel.getRangeAt(0);
            const codeEl = document.createElement('code');
            codeEl.textContent = range.toString();
            range.deleteContents();
            range.insertNode(codeEl);
          }
        } else if (cmd === 'link') {
          const url = window.prompt('Enter link URL:', 'https://');
          if (url) document.execCommand('createLink', false, url);
        } else if (cmd === 'indent') {
          document.execCommand('indent', false, null);
        } else if (cmd === 'outdent') {
          document.execCommand('outdent', false, null);
        } else if (cmd === 'ul') {
          document.execCommand('insertUnorderedList', false, null);
        } else if (cmd === 'ol') {
          document.execCommand('insertOrderedList', false, null);
        } else if (cmd === 'quote') {
          const sel = window.getSelection();
          const anchor = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode) : null;
          const existingQuote = anchor ? anchor.closest('blockquote') : null;
          document.execCommand('formatBlock', false, existingQuote ? 'P' : 'BLOCKQUOTE');
        }
        active.dispatchEvent(new Event('input', { bubbles: true }));
      };

      // 8. Bind Direct Editing with Live Debounced Sync + Blur Sync
      const bindSlideEditors = () => {
        const editableState = isPresenting ? 'false' : 'true';

        const titleSlide = document.getElementById('title-slide');
        if (titleSlide) {
          [
            { sel: '.title, h1', key: 'title' },
            { sel: '.subtitle, p.subtitle', key: 'subtitle' },
            { sel: '.author, .quarto-title-author-name', key: 'author' },
            { sel: '.institute, .quarto-title-institute', key: 'institute' }
          ].forEach(({ sel, key }) => {
            const el = titleSlide.querySelector(sel);
            if (!el) return;
            if (isPresenting) {
              el.removeAttribute('contenteditable');
            } else {
              el.contentEditable = editableState;
            }
            if (el.dataset.studioBound) return;
            el.dataset.studioBound = '1';

            const syncTitleField = async () => {
              if (isPresenting) return;
              const safeVal = el.innerText.trim().replace(/"/g, '\\"');
              let qmd = await getQmd();
              const regex = new RegExp(`^(${key}:\\s*).*$`, 'm');
              if (regex.test(qmd)) {
                qmd = qmd.replace(regex, `$1"${safeVal}"`);
                await saveQmd(qmd);
              }
            };
            el.addEventListener('input', () => scheduleSave(syncTitleField));
            el.addEventListener('blur', syncTitleField);
          });
        }

        const contentSections = Array.from(document.querySelectorAll('.reveal .slides section:not(#title-slide)'));
        contentSections.forEach((sec, slideIdx) => {
          const heading = sec.querySelector('h1, h2');
          if (heading) {
            if (isPresenting) {
              heading.removeAttribute('contenteditable');
            } else {
              heading.contentEditable = editableState;
            }
            if (!heading.dataset.studioBound) {
              heading.dataset.studioBound = '1';
              const syncHeading = async () => {
                if (isPresenting) return;
                const newTitle = heading.innerText.trim();
                const qmd = await getQmd();
                const { frontmatter, slides } = splitSlides(qmd);
                if (slides[slideIdx]) {
                  slides[slideIdx] = slides[slideIdx].replace(/^(#{1,2})\s+.*$/m, `$1 ${newTitle}`);
                  await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
                }
              };
              heading.addEventListener('input', () => scheduleSave(syncHeading));
              heading.addEventListener('blur', syncHeading);
            }
          }

          // A. Explicit ::: {.editable} blocks
          const blocks = Array.from(sec.querySelectorAll('.editable'));
          blocks.forEach((block, blockIdx) => {
            if (isPresenting) {
              block.removeAttribute('contenteditable');
            } else {
              block.contentEditable = editableState;
            }
            if (block.dataset.studioBound) return;
            block.dataset.studioBound = '1';

            const syncEditableBlock = async () => {
              if (isPresenting) return;
              const newMd = domToMarkdown(block);
              const qmd = await getQmd();
              const { frontmatter, slides } = splitSlides(qmd);
              if (!slides[slideIdx]) return;

              let counter = 0;
              slides[slideIdx] = slides[slideIdx].replace(
                /(:::\s*\{[^}]*\.editable[^}]*\}\n)([\s\S]*?)(\n:::)/g,
                (full, openTag, oldBody, closeTag) => {
                  const isMatch = counter === blockIdx;
                  counter++;
                  return isMatch ? `${openTag}${newMd}${closeTag}` : full;
                }
              );
              await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
            };

            block.addEventListener('keydown', (e) => {
              if (isPresenting) return;
              if (e.key === 'Tab') {
                e.preventDefault();
                document.execCommand(e.shiftKey ? 'outdent' : 'indent', false, null);
                scheduleSave(syncEditableBlock);
              }
            });

            block.addEventListener('focus', () => {
              if (isPresenting) return;
              clearHighlights();
              selectedItem = { type: 'editable', index: blockIdx, el: block };
            });

            block.addEventListener('input', () => scheduleSave(syncEditableBlock));
            block.addEventListener('blur', (e) => {
              if (e.relatedTarget && e.relatedTarget.closest('#studio-format-bar')) return;
              clearTimeout(saveTimer);
              syncEditableBlock();
            });
          });

          // B. Unwrapped top-level <ul> / <ol> lists (including lists inside .fragment)
          const rawLists = Array.from(sec.querySelectorAll('ul, ol')).filter(
            list =>
              !list.closest('.editable') &&
              !list.closest('.callout') &&
              !list.closest('.cell') &&
              !list.parentElement.closest('ul, ol')
          );
          rawLists.forEach((listEl, listIdx) => {
            listEl.classList.add('studio-raw-list');
            if (isPresenting) {
              listEl.removeAttribute('contenteditable');
            } else {
              listEl.contentEditable = editableState;
            }
            if (listEl.dataset.studioBound) return;
            listEl.dataset.studioBound = '1';

            const syncRawList = async () => {
              if (isPresenting) return;
              const newListMd = domToMarkdown(listEl);
              const qmd = await getQmd();
              const { frontmatter, slides } = splitSlides(qmd);
              if (!slides[slideIdx]) return;

              slides[slideIdx] = replaceNthRawList(slides[slideIdx], listIdx, newListMd);
              await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
            };

            listEl.addEventListener('keydown', (e) => {
              if (isPresenting) return;
              if (e.key === 'Tab') {
                e.preventDefault();
                document.execCommand(e.shiftKey ? 'outdent' : 'indent', false, null);
                scheduleSave(syncRawList);
              }
            });

            listEl.addEventListener('focus', () => {
              if (isPresenting) return;
              clearHighlights();
              selectedItem = { type: 'rawlist', index: listIdx, el: listEl };
            });

            listEl.addEventListener('input', () => scheduleSave(syncRawList));
            listEl.addEventListener('blur', (e) => {
              if (e.relatedTarget && e.relatedTarget.closest('#studio-format-bar')) return;
              clearTimeout(saveTimer);
              syncRawList();
            });
          });

          // C. Quarto Callout blocks
          const callouts = Array.from(sec.querySelectorAll('.callout'));
          callouts.forEach((calloutEl, calloutIdx) => {
            const bodyEl = calloutEl.querySelector('.callout-body') || calloutEl;
            if (isPresenting) {
              bodyEl.removeAttribute('contenteditable');
            } else {
              bodyEl.contentEditable = editableState;
            }
            if (bodyEl.dataset.studioBound) return;
            bodyEl.dataset.studioBound = '1';

            const syncCallout = async () => {
              if (isPresenting) return;
              const newBodyMd = domToMarkdown(bodyEl);
              const qmd = await getQmd();
              const { frontmatter, slides } = splitSlides(qmd);
              if (!slides[slideIdx]) return;

              let counter = 0;
              slides[slideIdx] = slides[slideIdx].replace(
                /(:::\s*\{[^}]*\.callout[^}]*\}\n)([\s\S]*?)(\n:::)/g,
                (full, openTag, oldBody, closeTag) => {
                  const isMatch = counter === calloutIdx;
                  counter++;
                  return isMatch ? `${openTag}${newBodyMd}${closeTag}` : full;
                }
              );
              await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
            };

            bodyEl.addEventListener('keydown', (e) => {
              if (isPresenting) return;
              if (e.key === 'Tab') {
                e.preventDefault();
                document.execCommand(e.shiftKey ? 'outdent' : 'indent', false, null);
                scheduleSave(syncCallout);
              }
            });

            bodyEl.addEventListener('focus', () => {
              if (isPresenting) return;
              clearHighlights();
              selectedItem = { type: 'callout', index: calloutIdx, el: bodyEl };
            });

            bodyEl.addEventListener('input', () => scheduleSave(syncCallout));
            bodyEl.addEventListener('blur', (e) => {
              if (e.relatedTarget && e.relatedTarget.closest('#studio-format-bar')) return;
              clearTimeout(saveTimer);
              syncCallout();
            });
          });

          // D. R code chunk outputs (.cell)
          const cells = Array.from(sec.querySelectorAll('.cell'));
          cells.forEach((cell, cellIdx) => {
            if (cell.dataset.studioBound) return;
            cell.dataset.studioBound = '1';
            cell.addEventListener('click', (e) => {
              if (isPresenting) return;
              e.stopPropagation();
              clearHighlights();
              cell.classList.add('studio-selected-item');
              selectedItem = { type: 'cell', index: cellIdx };
            });
          });

              // E. Standalone images
          const imgs = Array.from(sec.querySelectorAll('img')).filter(
            img => !img.closest('.cell') && !img.classList.contains('slide-logo')
          );
          imgs.forEach((img, imgIdx) => {
            if (img.dataset.studioBound) return;
            img.dataset.studioBound = '1';

            img.addEventListener('mousedown', (e) => {
              if (isPresenting || e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();

              clearHighlights();
              selectedItem = { type: 'image', index: imgIdx };
              activeImageEl = img;
              activeImageIdx = imgIdx;
              activeSlideIdx = slideIdx;
              updateImageGizmoPosition();

              const startX = e.clientX;
              const startY = e.clientY;
              const scale = typeof deck.getScale === 'function' ? deck.getScale() : 1;
              const secRect = sec.getBoundingClientRect();
              const imgRect = img.getBoundingClientRect();

              const startLeft = (imgRect.left - secRect.left) / scale;
              const startTop = (imgRect.top - secRect.top) / scale;
              const startWidth = imgRect.width / scale;
              let moved = false;

              const onMove = (moveEv) => {
                const dx = (moveEv.clientX - startX) / scale;
                const dy = (moveEv.clientY - startY) / scale;
                if (!moved && Math.hypot(dx, dy) < 3) return;
                moved = true;

                img.style.position = 'absolute';
                img.style.margin = '0';
                img.style.maxWidth = 'none';
                img.style.maxHeight = 'none';
                img.style.width = `${Math.round(startWidth)}px`;
                img.style.height = 'auto';
                img.style.left = `${Math.max(0, Math.round(startLeft + dx))}px`;
                img.style.top = `${Math.max(0, Math.round(startTop + dy))}px`;
                updateImageGizmoPosition();
              };

              const onUp = async () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                if (moved) {
                  await persistImageGeometry(img, slideIdx, imgIdx);
                }
              };

              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            });
          });
        });
      };

      document.addEventListener('click', (e) => {
        if (!e.target.closest('.cell, img, #studio-img-gizmo, #studio-dock, #studio-format-bar, #studio-mode-btn, #studio-confirm-overlay')) {
          clearHighlights();
          if (selectedItem && (selectedItem.type === 'cell' || selectedItem.type === 'image')) {
            selectedItem = null;
          }
        }
      });

      window.addEventListener('resize', updateImageGizmoPosition);

      // 9. Edit / Present Mode Switcher & Speaker View Launcher
      const setPresentingMode = (present) => {
        isPresenting = present;
        document.body.classList.toggle('studio-presenting', present);
        const btn = document.getElementById('studio-mode-btn');
        if (btn) {
          btn.textContent = present ? '✎ Edit' : '▶ Present';
          btn.style.background = present ? '#2563eb' : '#1e1e24';
          btn.title = present
            ? 'Return to visual editing mode (or press P)'
            : 'Hide toolbars and preview presentation (or press P)';
        }
        if (present) {
          clearHighlights();
          selectedItem = null;
          if (document.activeElement && document.activeElement.blur) {
            document.activeElement.blur();
          }
          document.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
        } else {
          bindSlideEditors();
        }
      };

      const buildModeToggle = () => {
        if (document.getElementById('studio-mode-btn')) return;
        const btn = document.createElement('button');
        btn.id = 'studio-mode-btn';
        btn.textContent = '▶ Present';
        btn.title = 'Hide toolbars and preview presentation (or press P)';
        btn.style.cssText = [
          'position:fixed', 'top:12px', 'left:12px', 'z-index:10001',
          'background:#1e1e24', 'color:#fff', 'border:1px solid #3f3f46',
          'border-radius:8px', 'padding:5px 10px', 'cursor:pointer',
          'font-family:system-ui,sans-serif', 'font-size:11px', 'font-weight:600',
          'box-shadow:0 4px 12px rgba(0,0,0,0.22)'
        ].join(';');
        btn.onclick = () => setPresentingMode(!isPresenting);
        document.body.appendChild(btn);

        document.addEventListener('keydown', (e) => {
          const active = document.activeElement;
          const isTyping = active && (active.isContentEditable || active.tagName === 'TEXTAREA' || active.tagName === 'INPUT');
          if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'p') {
            e.preventDefault();
            setPresentingMode(!isPresenting);
          }
        });
      };

      // 10. Image Upload Helper
      const uploadAndInsertImage = async (file) => {
        if (!file || !file.type.startsWith('image/')) {
          alert('Please select or drop a valid image file (PNG, JPG, SVG, WebP).');
          return;
        }
        const hIdx = deck.getIndices().h;
        const contentIdx = hasYamlTitle() ? hIdx - 1 : hIdx;
        if (contentIdx < 0) {
          alert('Navigate to a content slide before adding an image.');
          return;
        }

        const cfg = typeof deck.getConfig === 'function' ? deck.getConfig() : { width: 960, height: 700 };
        const canvasW = cfg.width || 960;
        const canvasH = cfg.height || 700;
        const imgW = Math.round(canvasW * 0.45);
        const imgLeft = Math.round((canvasW - imgW) / 2);
        const imgTop = Math.round(canvasH * 0.25);

        const reader = new FileReader();
        reader.onload = async () => {
          const base64 = reader.result.split(',')[1];
          let assetPath = '';

          if (inWebviewFrame) {
            const res = await postToHost(
              { type: 'uploadImage', filename: file.name, data_base64: base64 },
              'uploadAck'
            );
            assetPath = res.path;
          } else {
            const res = await fetch(`${API}/upload-image`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ filename: file.name, data_base64: base64 })
            });
            const data = await res.json();
            assetPath = data.path;
          }

          if (assetPath) {
            await insertIntoCurrentSlide(`![](${assetPath}){.absolute top="${imgTop}" left="${imgLeft}" width="${imgW}"}`);
          }
        };
        reader.readAsDataURL(file);
      };

      const setupDragAndDrop = () => {
        let dragBanner = null;

        document.addEventListener('dragover', (e) => {
          if (isPresenting) return;
          if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault();
            if (!dragBanner) {
              dragBanner = document.createElement('div');
              dragBanner.style.cssText = [
                'position:fixed', 'inset:16px', 'border:3px dashed #2563eb',
                'background:rgba(37,99,235,0.12)', 'border-radius:16px',
                'z-index:19000', 'display:flex', 'align-items:center', 'justify-content:center',
                'font-family:system-ui,sans-serif', 'font-size:20px', 'font-weight:600',
                'color:#1d4ed8', 'pointer-events:none'
              ].join(';');
              dragBanner.textContent = 'Drop image to insert into current slide';
              document.body.appendChild(dragBanner);
            }
          }
        });

        document.addEventListener('dragleave', (e) => {
          if (e.relatedTarget === null && dragBanner) {
            dragBanner.remove();
            dragBanner = null;
          }
        });

        document.addEventListener('drop', async (e) => {
          if (dragBanner) {
            dragBanner.remove();
            dragBanner = null;
          }
          if (isPresenting) return;
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            e.preventDefault();
            await uploadAndInsertImage(e.dataTransfer.files[0]);
          }
        });
      };

      // 11. Slide & Block Actions
      const SLIDE_TEMPLATES = {
        bullets: `## New Slide\n\n::: {.editable}\n- Point 1\n- Point 2\n:::`,
        section: `# Section Title`,
        columns: `## Two-Column Slide\n\n:::: {.columns}\n::: {.column width="50%" .editable}\n- Left point 1\n- Left point 2\n:::\n::: {.column width="50%" .editable}\n- Right point 1\n- Right point 2\n:::\n::::`
      };

      const addSlideOfType = async (type) => {
        const qmd = await getQmd();
        const { frontmatter, slides } = splitSlides(qmd);
        slides.push(SLIDE_TEMPLATES[type] || SLIDE_TEMPLATES.bullets);
        sessionStorage.setItem('studioJumpLast', '1');
        await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
      };

      const insertIntoCurrentSlide = async (snippet) => {
        const qmd = await getQmd();
        const { frontmatter, slides } = splitSlides(qmd);
        const hIdx = deck.getIndices().h;
        const contentIdx = hasYamlTitle() ? hIdx - 1 : hIdx;

        if (contentIdx < 0) {
          alert('You are on the Title Slide. Use "+ Slide" to add a content slide, or click the Title/Subtitle to edit it.');
          return;
        }
        slides[contentIdx] = slides[contentIdx].trimEnd() + `\n\n${snippet}`;
        await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
      };

      const deleteCurrentSlide = async () => {
        const qmd = await getQmd();
        const { frontmatter, slides } = splitSlides(qmd);
        const hIdx = deck.getIndices().h;
        const contentIdx = hasYamlTitle() ? hIdx - 1 : hIdx;

        if (contentIdx < 0) {
          alert('The YAML Title Slide cannot be deleted.');
          return;
        }
        if (slides.length <= 1) {
          alert('Cannot delete the only remaining content slide.');
          return;
        }

        const slideHeading = (slides[contentIdx].match(/^#{1,2}\s+(.*)$/m) || [])[1] || `Slide ${contentIdx + 1}`;
        const confirmed = await confirmAction(
          'Delete Slide?',
          `Are you sure you want to permanently remove "${slideHeading}" and all of its contents?`
        );
        if (!confirmed) return;

        slides.splice(contentIdx, 1);
        sessionStorage.setItem('studioJumpSlide', String(Math.max(0, hIdx - 1)));
        await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
      };

      const deleteSelectedBlock = async () => {
        if (!selectedItem) {
          alert('Click inside a text block, list, callout, or click an image or R plot first, then click Delete Item.');
          return;
        }
        const qmd = await getQmd();
        const { frontmatter, slides } = splitSlides(qmd);
        const hIdx = deck.getIndices().h;
        const contentIdx = hasYamlTitle() ? hIdx - 1 : hIdx;

        if (!slides[contentIdx]) return;

        const labels = {
          cell: 'R code chunk and its output',
          image: 'selected image',
          callout: 'selected callout note',
          rawlist: 'selected bullet list',
          editable: 'selected text block'
        };
        const confirmed = await confirmAction(
          'Delete Item?',
          `Are you sure you want to remove the ${labels[selectedItem.type]} from this slide?`
        );
        if (!confirmed) return;

        if (selectedItem.type === 'editable') {
          let counter = 0;
          slides[contentIdx] = slides[contentIdx]
            .replace(/:::\s*\{[^}]*\.editable[^}]*\}\n[\s\S]*?\n:::\n?/g, (full) => {
              const isMatch = counter === selectedItem.index;
              counter++;
              return isMatch ? '' : full;
            })
            .trim();
        } else if (selectedItem.type === 'rawlist') {
          slides[contentIdx] = replaceNthRawList(slides[contentIdx], selectedItem.index, '').trim();
        } else if (selectedItem.type === 'callout') {
          let counter = 0;
          slides[contentIdx] = slides[contentIdx]
            .replace(/:::\s*\{[^}]*\.callout[^}]*\}\n[\s\S]*?\n:::\n?/g, (full) => {
              const isMatch = counter === selectedItem.index;
              counter++;
              return isMatch ? '' : full;
            })
            .trim();
        } else if (selectedItem.type === 'cell') {
          let counter = 0;
          slides[contentIdx] = slides[contentIdx]
            .replace(/```\{r[^}]*\}[\s\S]*?```\n?/g, (full) => {
              const isMatch = counter === selectedItem.index;
              counter++;
              return isMatch ? '' : full;
            })
            .trim();
        } else if (selectedItem.type === 'image') {
          let counter = 0;
          slides[contentIdx] = slides[contentIdx]
            .replace(/!\[[^\]]*\]\([^)]+\)(?:\{[^}]*\})?\n?/g, (full) => {
              const isMatch = counter === selectedItem.index;
              counter++;
              return isMatch ? '' : full;
            })
            .trim();
        }

        selectedItem = null;
        clearHighlights();
        await saveQmd(`${frontmatter}\n${slides.join('\n\n')}\n`);
      };

      // 12. Build Top Floating Text Formatting Bar (positioned below Present/Speaker buttons on narrow panes)
      const buildFormatBar = () => {
        if (document.getElementById('studio-format-bar')) return;
        const bar = document.createElement('div');
        bar.id = 'studio-format-bar';
        bar.style.cssText = [
          'position:fixed', 'top:46px', 'left:50%', 'transform:translateX(-50%)',
          'z-index:10000', 'display:flex', 'flex-wrap:wrap', 'justify-content:center',
          'gap:5px', 'padding:5px 8px', 'max-width:94vw',
          'background:#1e1e24', 'color:#fff', 'border-radius:10px',
          'box-shadow:0 4px 16px rgba(0,0,0,0.22)', 'font-family:system-ui,sans-serif',
          'font-size:11px', 'align-items:center'
        ].join(';');

        const tools = [
          { cmd: 'bold', label: 'B', title: 'Bold (Ctrl+B)', style: 'font-weight:700;' },
          { cmd: 'italic', label: 'I', title: 'Italic (Ctrl+I)', style: 'font-style:italic;' },
          { cmd: 'code', label: '</>', title: 'Inline Code', style: 'font-family:monospace;' },
          { cmd: 'link', label: 'Link', title: 'Insert Link', style: '' },
          { sep: true },
          { cmd: 'ul', label: '• List', title: 'Bullet List', style: '' },
          { cmd: 'ol', label: '1. List', title: 'Numbered List', style: '' },
          { cmd: 'indent', label: '⇥ Indent', title: 'Indent / Sub-bullet (Tab)', style: '' },
          { cmd: 'outdent', label: '⇤ Outdent', title: 'Outdent (Shift+Tab)', style: '' },
          { cmd: 'quote', label: '❝ Quote', title: 'Toggle Blockquote (>)', style: '' },
          { sep: true },
          { cmd: 'fragment', label: '✦ Fragment', title: 'Toggle Reveal.js Fragment animation on selected block', style: 'color:#93c5fd;font-weight:600;' }
        ];

        tools.forEach((t) => {
          if (t.sep) {
            const div = document.createElement('span');
            div.style.cssText = 'width:1px;height:16px;background:#3f3f46;margin:0 2px;';
            bar.appendChild(div);
            return;
          }
          const btn = document.createElement('button');
          btn.textContent = t.label;
          btn.title = t.title;
          btn.style.cssText = [
            'background:#2e2e38', 'color:#f4f4f5', 'border:1px solid #444',
            'border-radius:5px', 'padding:3px 8px', 'cursor:pointer', t.style
          ].join(';');
          btn.onmouseenter = () => (btn.style.background = '#3f3f4e');
          btn.onmouseleave = () => (btn.style.background = '#2e2e38');
          btn.onmousedown = (e) => {
            e.preventDefault();
            applyFormatCommand(t.cmd);
          };
          bar.appendChild(btn);
        });

        document.body.appendChild(bar);
      };

      // 13. Build Live QMD Source Drawer
      const buildSourceDrawer = async () => {
        if (document.getElementById('studio-source-drawer')) return;
        const drawer = document.createElement('div');
        drawer.id = 'studio-source-drawer';
        drawer.style.cssText = [
          'position:fixed', 'top:88px', 'right:16px', 'width:400px', 'max-width:90vw',
          'height:calc(100vh - 164px)', 'background:#18181f', 'color:#e4e4e7',
          'border:1px solid #3f3f46', 'border-radius:10px', 'z-index:10000',
          'display:none', 'flex-direction:column', 'padding:12px',
          'box-shadow:-4px 8px 28px rgba(0,0,0,0.45)', 'font-family:monospace'
        ].join(';');

        const header = document.createElement('div');
        header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-family:system-ui,sans-serif;font-size:13px;';
        header.innerHTML = '<strong>Quarto Source (Ctrl+S to Render)</strong>';

        const saveBtn = document.createElement('button');
        saveBtn.textContent = 'Save & Render';
        saveBtn.style.cssText = 'background:#2563eb;color:#fff;border:none;border-radius:6px;padding:6px 12px;cursor:pointer;font-weight:600;';

        const textarea = document.createElement('textarea');
        textarea.id = 'studio-source-textarea';
        textarea.style.cssText = [
          'flex:1', 'width:100%', 'background:#111116', 'color:#a5f3fc',
          'border:1px solid #2e2e3a', 'border-radius:6px', 'padding:10px',
          'font-family:monospace', 'font-size:12px', 'line-height:1.5', 'resize:none'
        ].join(';');
        textarea.value = await getQmd();

        const triggerSave = async () => {
          saveBtn.textContent = 'Rendering...';
          await saveQmd(textarea.value);
          setTimeout(() => (saveBtn.textContent = 'Save & Render'), 600);
        };

        saveBtn.onclick = triggerSave;
        textarea.addEventListener('keydown', (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            triggerSave();
          }
        });

        header.appendChild(saveBtn);
        drawer.appendChild(header);
        drawer.appendChild(textarea);
        document.body.appendChild(drawer);
      };

      const toggleSourceDrawer = async () => {
        const drawer = document.getElementById('studio-source-drawer');
        if (!drawer) return;
        const isHidden = drawer.style.display === 'none';
        if (isHidden) {
          const textarea = document.getElementById('studio-source-textarea');
          if (textarea) textarea.value = await getQmd();
          drawer.style.display = 'flex';
        } else {
          drawer.style.display = 'none';
        }
      };

      
          const stopServer = async () => {
            const confirmed = await confirmAction(
              "Stop Quarto Server?",
              "This will shut down the background preview and save server. You can close this browser tab afterward.",
              "Stop Server"
            );
            if (!confirmed) return;
            try {
              await fetch(`${API}/shutdown`, { method: "POST" });
            } catch {}
            document.body.innerHTML = "<div style=\"display:flex;align-items:center;justify-content:center;height:100vh;background:#18181f;color:#f4f4f5;font-family:system-ui,sans-serif;font-size:18px;\">Quarto Slide Editor server stopped. You can safely close this tab.</div>";
          };

          // 14. Build Bottom Control Dock
      const buildDock = () => {
        if (document.getElementById('studio-dock')) return;
        const dock = document.createElement('div');
        dock.id = 'studio-dock';
        dock.style.cssText = [
          'position:fixed', 'bottom:12px', 'left:50%', 'transform:translateX(-50%)',
          'z-index:10000', 'display:flex', 'flex-wrap:wrap', 'justify-content:center',
          'gap:6px', 'padding:6px 10px', 'max-width:95vw',
          'background:#1e1e24', 'color:#fff', 'border-radius:10px',
          'box-shadow:0 6px 20px rgba(0,0,0,0.25)', 'font-family:system-ui,sans-serif',
          'font-size:12px', 'align-items:center'
        ].join(';');

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.style.display = 'none';
        fileInput.onchange = async () => {
          if (fileInput.files && fileInput.files[0]) {
            await uploadAndInsertImage(fileInput.files[0]);
            fileInput.value = '';
          }
        };
        document.body.appendChild(fileInput);

        const slideWrapper = document.createElement('div');
        slideWrapper.style.cssText = 'position:relative;display:inline-block;';

        const slideBtn = document.createElement('button');
        slideBtn.textContent = '+ Slide ▾';
        slideBtn.style.cssText = [
          'background:#15803d', 'color:#fff', 'border:1px solid #22c55e',
          'border-radius:6px', 'padding:5px 9px', 'cursor:pointer', 'font-weight:600'
        ].join(';');

        const slideMenu = document.createElement('div');
        slideMenu.id = 'studio-slide-menu';
        slideMenu.style.cssText = [
          'display:none', 'position:absolute', 'bottom:36px', 'left:0', 'min-width:185px',
          'background:#18181f', 'border:1px solid #3f3f46', 'border-radius:8px',
          'padding:4px', 'box-shadow:0 8px 24px rgba(0,0,0,0.45)', 'flex-direction:column', 'gap:2px'
        ].join(';');

        [
          { type: 'bullets', label: 'Title + Bullets (##)' },
          { type: 'section', label: 'Section Header (#)' },
          { type: 'columns', label: 'Two Columns (##)' }
        ].forEach(({ type, label }) => {
          const item = document.createElement('button');
          item.textContent = label;
          item.style.cssText = [
            'background:transparent', 'color:#f4f4f5', 'border:none', 'border-radius:5px',
            'padding:7px 10px', 'text-align:left', 'cursor:pointer', 'font-size:12px', 'width:100%'
          ].join(';');
          item.onmouseenter = () => (item.style.background = '#2e2e38');
          item.onmouseleave = () => (item.style.background = 'transparent');
          item.onclick = async () => {
            slideMenu.style.display = 'none';
            slideBtn.textContent = 'Adding...';
            await addSlideOfType(type);
            slideBtn.textContent = '+ Slide ▾';
          };
          slideMenu.appendChild(item);
        });

        slideBtn.onclick = (e) => {
          e.stopPropagation();
          slideMenu.style.display = slideMenu.style.display === 'none' ? 'flex' : 'none';
        };
        document.addEventListener('click', () => (slideMenu.style.display = 'none'));

        slideWrapper.appendChild(slideMenu);
        slideWrapper.appendChild(slideBtn);
        dock.appendChild(slideWrapper);

        const actions = [
          { label: '+ Text', fn: () => insertIntoCurrentSlide('::: {.editable}\nNew text block\n:::') },
          { label: '+ Bullets', fn: () => insertIntoCurrentSlide('::: {.editable}\n- First item\n- Second item\n- Third item\n:::') },
          { label: '+ Callout', fn: () => insertIntoCurrentSlide('::: {.callout-note icon="false"}\n- **Key note:** Click here to edit callout text\n:::') },
          { label: '+ 2 Columns', fn: () => insertIntoCurrentSlide(':::: {.columns}\n::: {.column width="50%" .editable}\n- Left point 1\n- Left point 2\n:::\n::: {.column width="50%" .editable}\n- Right point 1\n- Right point 2\n:::\n::::') },
          { label: '+ Image', fn: () => fileInput.click() },
              { label: '+ R Chunk', fn: () => insertIntoCurrentSlide('```{r}\n#| echo: false\nplot(cars)\n```') },
          { label: 'Delete Item', danger: true, fn: deleteSelectedBlock },
          { label: 'Delete Slide', danger: true, fn: deleteCurrentSlide },
          { label: '</> Source', accent: true, fn: toggleSourceDrawer },
              ...(!inWebviewFrame ? [{ label: 'Stop Server', danger: true, fn: stopServer }] : [])
        ];

        actions.forEach(({ label, danger, accent, fn }) => {
          const btn = document.createElement('button');
          btn.textContent = label;
          const bg = danger ? '#5c2328' : accent ? '#1d4ed8' : '#2e2e38';
          btn.style.cssText = [
            `background:${bg}`, 'color:#fff', 'border:1px solid #444',
            'border-radius:6px', 'padding:5px 9px', 'cursor:pointer', 'font-weight:500'
          ].join(';');
          btn.onclick = async () => {
            const orig = btn.textContent;
            btn.textContent = '...';
            await fn();
            btn.textContent = orig;
          };
          dock.appendChild(btn);
        });

        document.body.appendChild(dock);
      };

      deck.on('ready', async () => {
        injectStyles();
        buildModeToggle();
        buildFormatBar();
        buildImageGizmo();
        await buildSourceDrawer();
        buildDock();
        setupDragAndDrop();
        bindSlideEditors();

        if (sessionStorage.getItem('studioJumpLast') === '1') {
          sessionStorage.removeItem('studioJumpLast');
          setTimeout(() => {
            const hSlides = document.querySelectorAll('.reveal .slides > section');
            if (hSlides.length > 0) deck.slide(hSlides.length - 1, 0);
          }, 250);
        } else {
          const jump = sessionStorage.getItem('studioJumpSlide');
          if (jump !== null) {
            sessionStorage.removeItem('studioJumpSlide');
            setTimeout(() => deck.slide(parseInt(jump, 10), 0), 250);
          }
        }
      });

      deck.on('slidechanged', () => {
        selectedItem = null;
        clearHighlights();
        bindSlideEditors();
      });
    }
  };
};
