// Reads .txt / .docx / .pdf in the browser and returns plain text lines.
export async function fileToText(file) {
  const name = file.name.toLowerCase();
  if (file.size > 15 * 1024 * 1024) throw new Error("File limit is 15 MB");
  if (name.endsWith(".txt") || name.endsWith(".md") || file.type.startsWith("text/")) return file.text();
  if (name.endsWith(".docx")) {
    const mammoth = (await import("mammoth/mammoth.browser")).default;
    const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return r.value;
  }
  if (name.endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
    pdfjs.GlobalWorkerOptions.workerSrc = worker;
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    let text = "";
    for (let n = 1; n <= pdf.numPages; n++) {
      const items = (await (await pdf.getPage(n)).getTextContent()).items;
      // Rebuild lines from text positions (a new line whenever y changes).
      let y = null;
      for (const it of items) {
        const ny = Math.round(it.transform[5]);
        if (y !== null && Math.abs(ny - y) > 2) text += "\n";
        else if (y !== null) text += " ";
        text += it.str;
        y = ny;
      }
      text += "\n";
    }
    if (!text.trim()) throw new Error("Is PDF me text nahi mila (shayad scanned image hai). Text wali PDF/Word file use karein.");
    return text;
  }
  throw new Error("Supported files: .txt, .docx, .pdf (purani .doc ko Word me Save As .docx karein)");
}
