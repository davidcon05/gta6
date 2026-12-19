'use strict';
// A small Markdown renderer for the files in content/: headings, paragraphs, lists,
// check boxes, tables, quotes, rules, links, bold and italics. All text is escaped.
const Markdown = (() => {
  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ENTITIES[c]);

  const LINK = /\[((?:[^\[\]]|\[[^\]]*\])+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;
  const TASK = /^\[[ xX]\](?!\()\s*(?:\^([a-z0-9]+))?\s*/;
  const LIST_ITEM = /^\s*(?:[-*+]|\d+\.)\s+/;

  const emphasis = (html) => html
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?![\s*])([^*]+?)\*(?![*\w])/g, '$1<em>$2</em>');

  // Backslash escapes are parked as \u0001<code>; and links as \u0002<index>;
  const unpark = (text) => text.replace(/\u0001(\d+);/g, (_, code) => String.fromCharCode(Number(code)));

  function inline(source) {
    const links = [];
    let text = source.replace(/\\([\\`*_{}\[\]()#+\-.!|~>])/g, (_, c) => `\u0001${c.charCodeAt(0)};`);
    text = text.replace(LINK, (_, label, url) => `\u0002${links.push({ label, url }) - 1};`);
    let html = emphasis(esc(text)).replace(/&lt;br&gt;/g, '<br>').replace(/\u0002(\d+);/g, (_, index) => {
      const { label, url } = links[index];
      const target = unpark(url);
      const external = /^https?:\/\//i.test(target);
      const href = external || target.startsWith('#') ? target : '#';
      const attributes = external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${esc(href)}"${attributes}>${emphasis(esc(label))}</a>`;
    });
    return html.replace(/\u0001(\d+);/g, (_, code) => esc(String.fromCharCode(Number(code))));
  }

  const plain = (text) => text.replace(/<br>.*$/, '').replace(LINK, '$1').replace(/\*\*/g, '').replace(/\\(.)/g, '$1');
  const box = (id, label) =>
    `<input type="checkbox" data-id="${esc(id || '')}"${label ? ` aria-label="${esc(label)}"` : ''}>`;

  const isTableRow = (line) => /^\s*\|/.test(line);
  const isBlockStart = (line) =>
    /^#{1,6}\s/.test(line) || /^:::/.test(line) || /^>/.test(line) || /^-{3,}\s*$/.test(line) || isTableRow(line) || LIST_ITEM.test(line);
  const cells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.trim());

  function table([head, , ...body]) {
    const labels = head.map(plain);
    const rows = body.map((row) => {
      const columns = row.map((cell, n) => {
        const task = cell.match(TASK);
        const inner = task
          ? box(task[1], `Done: ${plain(row[1] || '')}`) + inline(cell.slice(task[0].length))
          : inline(cell);
        return `<td data-label="${esc(labels[n] || '')}">${inner}</td>`;
      });
      return `<tr${TASK.test(row[0]) ? ' class="task"' : ''}>${columns.join('')}</tr>`;
    });
    const heading = head.map((cell) => `<th>${inline(cell)}</th>`).join('');
    return `<div class="table-wrap"><table><thead><tr>${heading}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }

  function list(items, ordered) {
    const tag = ordered ? 'ol' : 'ul';
    const html = items.map((item) => {
      const task = item.match(TASK);
      if (!task) return `<li>${inline(item)}</li>`;
      return `<li class="task"><label>${box(task[1])}<span>${inline(item.slice(task[0].length))}</span></label></li>`;
    });
    return `<${tag}>${html.join('')}</${tag}>`;
  }

  function render(source) {
    const lines = source.replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    const open = []; // heading levels of the sections still open
    const closeTo = (level) => {
      while (open.length && open[open.length - 1] >= level) {
        out.push('</section>');
        open.pop();
      }
    };

    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (!line.trim()) {
        i += 1;
      } else if (heading) {
        const level = heading[1].length;
        closeTo(level);
        const hate = /^Hate run/i.test(heading[2]) ? ' class="hate-only"' : '';
        out.push(`<section${hate}><h${level}>${inline(heading[2])}</h${level}>`);
        open.push(level);
        i += 1;
      } else if (line.startsWith(':::')) {
        // "::: Title" starts a collapsible block; a bare ":::" ends it.
        const title = line.slice(3).trim();
        closeTo(3);
        out.push(title ? `<details><summary>${inline(title)}</summary>` : '</details>');
        i += 1;
      } else if (/^-{3,}\s*$/.test(line)) {
        out.push('<hr>');
        i += 1;
      } else if (line.startsWith('>')) {
        const quote = [];
        while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''));
        out.push(`<blockquote>${inline(quote.join(' '))}</blockquote>`);
      } else if (isTableRow(line)) {
        const rows = [];
        while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
        out.push(table(rows));
      } else if (LIST_ITEM.test(line)) {
        const ordered = /^\s*\d+\./.test(line);
        const items = [];
        while (i < lines.length && lines[i].trim()) {
          if (LIST_ITEM.test(lines[i])) items.push(lines[i].replace(LIST_ITEM, ''));
          else if (/^\s/.test(lines[i])) items[items.length - 1] += ` ${lines[i].trim()}`;
          else break;
          i += 1;
        }
        out.push(list(items, ordered));
      } else {
        const paragraph = [];
        while (i < lines.length && lines[i].trim() && !(paragraph.length && isBlockStart(lines[i]))) {
          paragraph.push(lines[i++]);
        }
        out.push(`<p>${inline(paragraph.join(' '))}</p>`);
      }
    }
    closeTo(1);
    return out.join('');
  }

  return { render };
})();
