export interface PrintRow {
  heading: string;
  sub?: string;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Open a new window with a minimal print-ready document listing `rows`,
 * then trigger the browser's native print dialog.
 */
export function printList(title: string, rows: PrintRow[]): void {
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) {
    alert("Please allow pop-ups for this site so the list can be printed.");
    return;
  }

  const items = rows
    .map((r) => {
      const sub = r.sub ? `<div class="sub">${escapeHtml(r.sub)}</div>` : "";
      return `<div class="row"><div class="heading">${escapeHtml(r.heading)}</div>${sub}</div>`;
    })
    .join("\n");

  win.document.open();
  win.document.write(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: "Segoe UI", Arial, Helvetica, sans-serif; color: #000; background: #fff; margin: 40px 48px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .meta { color: #555; font-size: 13px; margin: 0 0 24px; }
  .row { padding: 10px 0; border-bottom: 1px solid #ddd; page-break-inside: avoid; break-inside: avoid; }
  .heading { font-weight: bold; font-size: 16px; line-height: 1.35; }
  .sub { font-size: 13.5px; color: #333; margin-top: 2px; white-space: pre-line; line-height: 1.45; }
  @media print {
    body { margin: 0.5in; background: #fff; }
    .row { border-bottom-color: #ccc; }
    h1 { color: #000; }
    .meta, .sub { color: #333; }
  }
</style>
<script>window.addEventListener("load", function () { setTimeout(function () { window.print(); }, 150); });<\/script>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p class="meta">${rows.length} ${rows.length === 1 ? "entry" : "entries"} · Family Tree</p>
${items}
</body>
</html>`);
  win.document.close();
  win.focus();
}
